# Frontend calls for the Daisy bridge

Every call the web app can make to the ESP32 Hue bridge when it runs on this computer (USB) or on the local network (Wi-Fi). The code is `lib/bridge/local.ts`. The wire format is in [bridge-api.md](bridge-api.md).

## 1. Start the bridge

```bash
cd firmware/daisy-bridge
python3 tools/hue_usb.py serve        # board on USB → Hue API on http://127.0.0.1:8080
```

On Wi-Fi, skip this and use the board's own address, `http://daisy-bridge.local`.

## 2. Pick a way in

### A. The existing app, unchanged: set one variable

```bash
# .env.local
NEXT_PUBLIC_LOCAL_BRIDGE_URL=http://127.0.0.1:8080
```

- `components/bridge-provider.tsx` then gives `BridgeController` a `LocalHueBridge` in place of the MQTT relay.
- Every screen that already calls `useBridge().run(...)` drives the real board.
- `useBridge()` now also exposes `transport`: `"local"`, `"mqtt"`, or `null` when nothing is configured.
- `mode` follows the usual rules:
  - `"live"` while the bridge answers.
  - `"simulated"` after 6 s without an answer.
  - Back to `"live"` by itself when the bridge answers again.

### B. Direct calls: `HueLocalClient`

```ts
import { HueLocalClient } from "@/lib/bridge/local";

const hue = new HueLocalClient({ baseUrl: "http://127.0.0.1:8080" }); // username defaults to "daisy-demo"

await hue.setLight(1, { color: "#FF8800", brightness: 60, seconds: 2 });
const lights = await hue.getLights();
```

Use it in client components, server code, scripts, or tests. It needs only `fetch`.

## 3. The calls

App units: colour `"#RRGGBB"`, brightness `0`–`100` %, fade time in seconds (`0`–`600`). Light ids are `1`–`5` (string or number).

### Bridge

| Call | Does | Returns |
|---|---|---|
| `getConfig()` | Bridge identity; needs no username | `{ name, bridgeid, mac, modelid, apiversion, swversion }` |
| `getBridgeInfo()` | The same, plus live details | adds `ipaddress`, `linkbutton`, `daisybridgeid` |
| `isReachable(timeoutMs = 1500)` | Is anything answering? Never throws | `boolean` |

### Reading lights

| Call | Does | Returns |
|---|---|---|
| `getLights()` | All five lights | `{ "1": HueLight, …, "5": HueLight }` |
| `getLight(id)` | One light | `HueLight`: `{ name, type, state: { on, bri, hue?, sat?, … } }` |
| `getSnapshot()` | Every light with its fade target and time left | `BridgeSnapshot`, the shape `light-panel.tsx` and `lightAt()` already use |

### Changing lights (app units)

| Call | Does |
|---|---|
| `setLight(id, { on?, color?, brightness?, seconds? })` | Changes one light. Brightness above 0 also turns the light on; brightness 0 turns it off. Leave a field out to keep it. White lights ignore `color` |
| `setAllLights({ … })` | The same change for every light (group 0) |
| `turnOn(id, seconds?)` | Turns one light on, with its last colour and brightness |
| `turnOff(id, seconds?)` | Turns one light off |
| `allOn(seconds = 0)` | Default Scene "All On" (full brightness, near-white) |
| `allOff(seconds = 0)` | Default Scene "All Off" |
| `blink(id, long = false)` | "Blink this bulb": once, or for 15 s with `long` |

### Changing lights (raw Hue)

| Call | Does |
|---|---|
| `setLightState(id, hueBody)` | `PUT /lights/<id>/state` with `{ on, bri 1–254, hue 0–65535, sat 0–254, transitiontime (deciseconds), alert }` |
| `setGroupAction(hueBody)` | `PUT /groups/0/action`: the same body, applied to every light |
| `sendBatch(ops)` | Applies up to 16 `HueOp`s at one instant, so a scene fades in together. Takes exactly what `buildSceneOps`, `buildSceneOffOps`, `buildAllOnOps` and `buildAllOffOps` (in `lib/scene.ts`) and the server actions return. Returns `{ ok, applied, errors }` |

The `setLight*` and `setGroup*` calls resolve to the bridge's success entries as one map, e.g. `{ "/lights/1/state/on": true }`.

### Pairing (a new username)

| Call | Does |
|---|---|
| `pressLinkButton()` | Virtual link-button press: opens the 30 s pairing window. **Over USB only**; on Wi-Fi someone has to press the real button |
| `pair(appName?, deviceName?)` | Returns a new 40-character username. Throws `HueApiError` with type `101` if the window is closed |
| `withUsername(username)` | The same client, acting as that user |

## 4. Errors

Every call returns a promise that rejects with one of these:

| Error | When | Useful fields |
|---|---|---|
| `BridgeUnreachableError` | Nothing answered, the request timed out (4 s by default), or `serve` is running but the board doesn't answer | `message`, `cause` |
| `HueApiError` | The bridge answered with Hue errors. A PUT where only some fields failed still throws | `type` (first error), `errors[]` as `{ type, address, description }` |
| `BatchFailedError` | `sendBatch` / `allOn` / `allOff` had rejected ops | `result: { ok, applied, errors[] }`. `applied` says how many valid ops still ran. It is 0 when the whole batch was refused (over 16 ops, or no `ops` array) |

Hue error types you will see: `1` unauthorized user · `2` invalid JSON · `3` no such light · `4` wrong method · `6` unknown field · `7` invalid value · `8` not modifiable · `101` link button not pressed.

`LocalHueBridge.send()`, the method the controller uses, throws `BridgeUnreachableError`, or `HueApiError` when the bridge refuses the whole request (e.g. type 1 for a wrong `NEXT_PUBLIC_LOCAL_BRIDGE_USER`). Either one makes the controller fall back to the simulator. Ops rejected one by one are logged and skipped, the same as the MQTT path ignores `ack` errors. A wrong username also logs a console error once, naming the fix.

## 5. Examples

A button that blinks a bulb (client component):

```tsx
"use client";
import { HueLocalClient } from "@/lib/bridge/local";

const hue = new HueLocalClient({ baseUrl: process.env.NEXT_PUBLIC_LOCAL_BRIDGE_URL ?? "http://127.0.0.1:8080" });

export function BlinkButton({ lightId }: { lightId: string }) {
  return <button onClick={() => hue.blink(lightId).catch((e) => alert(e.message))}>Blink</button>;
}
```

Activate a scene the server resolved (what `run()` does under the hood):

```ts
const result = await activateScene(sceneId, transitionSec); // server action → { ok, ops }
if (result.ok) await hue.sendBatch(result.ops);
```

Show live state without the controller:

```ts
const snap = await hue.getSnapshot();
for (const light of Object.values(snap.lights)) {
  console.log(light.name, light.state.on, light.target.bri, light.fadeRemainingMs);
}
```

## 6. Limits

- **Browsers.** A page on `http://localhost:3000` (`npm run dev`) can call `http://127.0.0.1:8080` in every browser. Tested in Chromium, CORS preflight included. From the HTTPS Vercel site, Chrome and Firefox usually allow loopback, but newer Chrome may first ask the user's permission for local network access, and Safari blocks it. So the deployed site keeps using MQTT.
- **Fades.** `getSnapshot()` and `LocalHueBridge` poll once a second. `lightAt()` animates between polls from `target` and `fadeRemainingMs`, so fades stay smooth.
- **Request size.** Bodies over 4096 bytes are rejected with Hue error 2. A batch holds at most 16 ops. `LocalHueBridge.send()` splits longer lists into batches that don't start at the same instant; `sendBatch()` doesn't split. Scenes need at most 5.
- **Stopping `serve`.** The controller drops to `"simulated"` once no state has arrived for 6 s (one slow poll doesn't count) and goes back to `"live"` as soon as polls succeed again.
- **Empty-state text.** `light-panel.tsx` still says "No MQTT relay is configured" when no bridge is configured at all. That's UI copy, left for the UI branch.
