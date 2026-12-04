# Daisy demo bridge: API contract

The demo web app (on Vercel) and the ESP32 bridge firmware both follow this file. When anything here changes, update both sides in the same commit.

## Lights

| ID | Name | Hue v1 `type` | Hardware | Colour? |
|---|---|---|---|---|
| 1 | Pendant L | Extended color light | RGB LED #1 | yes |
| 2 | Pendant R | Extended color light | RGB LED #2 | yes |
| 3 | Cove 1 | Dimmable light | white LED | no (bri only) |
| 4 | Cove 2 | Dimmable light | white LED | no (bri only) |
| 5 | Desk | Dimmable light | white LED | no (bri only) |

- Group `0` means all lights, as on a real Hue bridge.
- The `LOAD.HueDeviceID` values seeded in Neon map to these IDs as the strings `"1"` to `"5"`.

## Light state (Hue API v1 shape)

| Field | Type | Range | Notes |
|---|---|---|---|
| `on` | bool | | |
| `bri` | int | 1 to 254 | 254 = 100 % |
| `hue` | int | 0 to 65535 | colour lights only; ignored for white lights |
| `sat` | int | 0 to 254 | colour lights only |
| `transitiontime` | int | 0 to 6000 | **deciseconds** (10 min = 6000). It only appears in commands. If it's left out, the bridge uses 4 (400 ms), like real Hue |
| `alert` | string | `"none"`, `"select"`, `"lselect"` | `select` = blink once (the "Blink this bulb" feature), `lselect` = blink for 15 s |

Converting from the app's data model (`#RRGGBB` + brightness 0 to 100):
- hex → HSV, then `hue = round(h/360 × 65535)` and `sat = round(s × 254)`.
- `bri = max(1, round(pct × 254 / 100))`.
- Brightness 0 % or `IsOn = false` → `{"on": false}`.

## Path 1: cloud relay (what the Vercel demo uses)

There's a managed MQTT broker; the provider isn't fixed, so nothing here may depend on it.
- The ESP32 connects over TLS: host, port (usually 8883) and root CA come from `secrets.h`.
- The browser connects over secure WebSocket: the full URL is in `NEXT_PUBLIC_MQTT_URL`, e.g. `wss://<host>:8084/mqtt`. The port and path vary by provider.

`<bridgeId>` = `daisy-demo-01` (it's also `HUE_BRIDGE.BridgeAddress` in the demo seed).

| Topic | Direction | Retained | QoS |
|---|---|---|---|
| `daisy/<bridgeId>/cmd` | browser → bridge | no | 1 |
| `daisy/<bridgeId>/state` | bridge → all | **yes** | 1 |
| `daisy/<bridgeId>/status` | bridge → all | **yes** | 1 |
| `daisy/<bridgeId>/ack` | bridge → all | no | 0 |

### `cmd` payload
```json
{
  "id": "c0a8f3e2-…",
  "ops": [
    { "path": "/lights/1/state", "body": { "on": true, "bri": 152, "hue": 6007, "sat": 230, "transitiontime": 20 } },
    { "path": "/lights/3/state", "body": { "on": false, "transitiontime": 20 } },
    { "path": "/groups/0/action", "body": { "on": false, "transitiontime": 0 } }
  ]
}
```
- `path` is the same string as the Hue REST path after `/api/<username>`.
- The bridge applies all `ops` in one go: every fade in a batch starts at the same instant, so a scene activation looks atomic.
- Allowed paths are `/lights/<id>/state` and `/groups/0/action`. Anything else is rejected in `ack`.
- A batch holds at most **16** ops. A larger batch is rejected whole in `ack`, and nothing is applied. (A scene needs at most 5.)

### `ack` payload
```json
{ "id": "c0a8f3e2-…", "ok": true, "errors": [] }
```
- `errors` holds `{ "path": "...", "description": "..." }` entries.
- The web app may ignore `ack`; it's used for debugging and the OLED.

### `state` payload
The bridge publishes it when a command is applied, when every fade has finished, and also every 2 s as a heartbeat.
```json
{
  "bridgeId": "daisy-demo-01",
  "uptimeMs": 123456,
  "seq": 42,
  "lights": {
    "1": {
      "name": "Pendant L", "type": "Extended color light",
      "state":  { "on": true, "bri": 80,  "hue": 6007, "sat": 230, "reachable": true },
      "target": { "on": true, "bri": 152, "hue": 6007, "sat": 230 },
      "fadeRemainingMs": 1500
    },
    "3": {
      "name": "Cove 1", "type": "Dimmable light",
      "state":  { "on": false, "bri": 1, "reachable": true },
      "target": { "on": false, "bri": 1 },
      "fadeRemainingMs": 0
    }
  }
}
```
- `state` is the value at publish time. `target` and `fadeRemainingMs` let the web panel animate the rest of the fade locally, so the bridge doesn't have to stream frames.
- `seq` increases by 1 on every publish.
- Any message on `state` counts as a heartbeat.

### `status` payload
- The retained string `"online"`, published on connect.
- The broker's **Last Will** is the retained string `"offline"`, published if the board drops off.

### Web app connection rules
- On load, subscribe to `state` and `status`.
- If no `state` message arrives within **3 s**, or `status` is `"offline"`, switch to **SimulatedBridge**:
  - show the "Simulated" badge
  - keep the on-screen panel working
- If messages arrive again later, switch back automatically.
- Mid-session, a gap of more than **6 s** between `state` messages also triggers the switch.

### Credentials (configured in the broker console)
| Credential | May publish | May subscribe |
|---|---|---|
| device (`DAISY_DEVICE_*`, on the ESP32 only) | `state`, `status`, `ack` | `cmd` |
| web (`NEXT_PUBLIC_MQTT_*`, visible to browsers) | `cmd` | `state`, `status`, `ack` |

The web credential is public by design: it's a demo toy, and it can only send light commands.

## Path 2: local Hue v1 REST API (on the ESP32's network)

Base URL: `http://daisy-bridge.local` (mDNS) or the board's IP address.

This path is for curl, scripts and local HTTP pages only. Browsers block the HTTPS Vercel site from calling a plain-HTTP device (mixed content), which is why the deployed demo uses Path 1.

| Method | Path | Behaviour |
|---|---|---|
| POST | `/api` | Body `{"devicetype":"app#device"}`. Within 30 s of a link-button press, it returns `[{"success":{"username":"<random>"}}]`. Otherwise it returns `[{"error":{"type":101,"address":"","description":"link button not pressed"}}]` |
| GET | `/api/<u>/lights` | `{ "1": {"name":…, "type":…, "state":{…}}, … }` |
| GET | `/api/<u>/lights/<id>` | One light, in the same shape |
| PUT | `/api/<u>/lights/<id>/state` | Hue v1 body. It returns `[{"success":{"/lights/1/state/on":true}}, …]`, one entry per field |
| PUT | `/api/<u>/groups/0/action` | The same body, applied to all lights |

- An unknown username returns `[{"error":{"type":1,"address":"/…","description":"unauthorized user"}}]`.
- The compile-time username `DEMO_USERNAME` (default `daisy-demo`) is always accepted, so testing doesn't need the button.
- Both paths share one light engine, so a REST change also publishes `state` to the relay.
- Responses carry `Access-Control-Allow-Origin: *`.

## Quick tests
```bash
curl http://daisy-bridge.local/api/daisy-demo/lights
curl -X PUT -d '{"on":true,"bri":254,"hue":0,"sat":254,"transitiontime":50}' http://daisy-bridge.local/api/daisy-demo/lights/1/state
curl -X PUT -d '{"alert":"select"}' http://daisy-bridge.local/api/daisy-demo/lights/2/state
```
