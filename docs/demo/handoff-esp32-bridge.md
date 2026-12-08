# Handoff: ESP32 Hue bridge (`feat/esp32-hue-usb`)

What this branch adds, what works today, and what still needs doing before a teammate can control the lights without the board plugged into a laptop.

## What this PR adds

- **Hue API over USB.** The ESP32 answers the same Philips Hue v1 API it serves on Wi-Fi, but over the USB cable, so it works with no Wi-Fi at all. Code: `firmware/daisy-bridge/src/serial_api.*`.
- **`hue_usb.py`.** A laptop tool that turns the USB link into a normal Hue REST API on `http://127.0.0.1:8080`. Code: `firmware/daisy-bridge/tools/hue_usb.py`.
- **Two Daisy endpoints on the board.** `GET /api/<user>/daisy/state` returns every light with its fade target. `PUT /api/<user>/daisy/batch` applies up to 16 changes at the same instant, so a scene fades in together.
- **A typed client for the web app.** `lib/bridge/local.ts` has `HueLocalClient` for direct calls and `LocalHueBridge`, which plugs into the existing `BridgeController`. Set `NEXT_PUBLIC_LOCAL_BRIDGE_URL` and every `useBridge().run(...)` drives the real board.
- **Docs.** `docs/demo/frontend-calls.md` lists every call. `docs/demo/bridge-api.md` covers the wire format.

Nothing in the UI changed. `useBridge()` only gained a `transport` field (`"local"`, `"mqtt"` or `null`).

## What's been tested

- On the real board: all 22 checks in `hue_usb.py demo`, every client call, CORS, and requests sent at the same time.
- In the web app: All On, All Off, and turning scenes on and off from the new home screen all changed the real lights. `feat/ui-overhaul` was trial-merged first: no conflicts, `tsc` and `eslint` clean.
- `npm test`: 22 tests pass.

## Not ready yet: control without a laptop

Right now the board only works while it's plugged into a laptop running `hue_usb.py`. Three things are missing:

1. **The board isn't on a network.** There's no `firmware/daisy-bridge/include/secrets.h` (it's gitignored), so the firmware builds with placeholder Wi-Fi and broker settings. The board reports `ipaddress: 0.0.0.0`.
2. **The web app has no broker settings.** The `NEXT_PUBLIC_MQTT_*` values aren't set locally. Check Vercel too.
3. **No server API exists.** The Next.js server never talks to the board. `activateScene` / `deactivateScene` in `app/(client)/actions.ts` only work out the commands. The browser then sends them to the board through the cloud broker (EMQX, over MQTT). Calling the server with `curl` can't turn a light on.

### How a teammate could control the lights

| Way | Where you can be | Status |
|---|---|---|
| A. Use the website | Anywhere | Built. Needs gaps 1 and 2 fixed |
| B. Call the board directly | Same Wi-Fi as the board | Built. Needs only Wi-Fi in `secrets.h` |
| C. Call an API on our server | Anywhere | Not built. Needs a server endpoint that sends commands to the broker, plus auth |

### Getting the board off the laptop (fixes gaps 1 and 2)

1. Copy `firmware/daisy-bridge/include/secrets.example.h` to `secrets.h` in the same folder and fill in:
   - Wi-Fi name and password. The ESP32 only joins **2.4 GHz** networks; on an iPhone hotspot, turn on "Maximise compatibility".
   - The EMQX **device** login (`daisy-device`), not the public web one. See `docs/demo/emqx-setup.md`.
2. Flash the board. Stop `hue_usb.py` first, because only one program can hold the port:
   ```bash
   cd firmware/daisy-bridge && pio run -t upload
   ```
3. Power the board from any USB charger.
4. Set the web app's broker settings in `.env.local` and in Vercel:
   ```bash
   NEXT_PUBLIC_MQTT_URL=wss://<deployment>.<region>.emqxsl.com:8084/mqtt
   NEXT_PUBLIC_MQTT_USERNAME=...
   NEXT_PUBLIC_MQTT_PASSWORD=...
   NEXT_PUBLIC_BRIDGE_ID=daisy-demo-01
   ```
   Leave `NEXT_PUBLIC_LOCAL_BRIDGE_URL` unset, or it takes priority over MQTT.

## Try it

### With the board on USB (works today)

```bash
cd firmware/daisy-bridge
python3 tools/hue_usb.py serve      # Hue API on http://127.0.0.1:8080
```

Then, in a second terminal:

```bash
curl -X PUT http://127.0.0.1:8080/api/daisy-demo/lights/1/state -d '{"on":true,"bri":254}'
curl -X PUT http://127.0.0.1:8080/api/daisy-demo/groups/0/action -d '{"on":false}'
python3 firmware/daisy-bridge/tools/hue_usb.py demo   # scripted test of everything
```

To drive it from the web app, add `NEXT_PUBLIC_LOCAL_BRIDGE_URL=http://127.0.0.1:8080` to `.env.local` and run `npm run dev`.

### With the board on Wi-Fi (after the steps above)

Swap `127.0.0.1:8080` for `daisy-bridge.local`:

```bash
curl -X PUT http://daisy-bridge.local/api/daisy-demo/lights/1/state -d '{"on":true}'
```

Lights `1` and `2` are colour lights (Pendant L and R); `3` to `5` are white. Hue body fields: `on`, `bri` 1–254, `hue` 0–65535, `sat` 0–254, `transitiontime` in tenths of a second.

## Things to know

- **The local API has no real auth.** The board always accepts the username `daisy-demo`, so anyone on the same Wi-Fi can control it. That's fine for a demo network; it's not fine on shared Wi-Fi.
- **macOS reboots the board when the serial port opens.** That also resets the lights. `call` and `demo` reuse a running `serve` to avoid this.
- **The deployed HTTPS site can't use the USB path.** Safari blocks calls to `127.0.0.1`, and newer Chrome asks first. The deployed site should use MQTT (way A).
- **The new UI has no live/offline indicator.** `BridgeStatus` and `LightPanel` aren't rendered any more, so nothing shows when the app has fallen back to the simulator. `useBridge().mode` gives `"live"` or `"simulated"` if we want it back.
- **Old copy.** `components/light-panel.tsx` still says "No MQTT relay is configured".

## Open decisions

- Do we build way C, a server endpoint teammates can call from anywhere? It needs a server-side MQTT client, a broker login for the server, and auth (session or API key).
- Do we add a live/offline indicator to the new UI?
