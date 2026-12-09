# Daisy demo bridge: API contract

The demo web app (on Vercel) and the ESP32 bridge firmware both follow this file. When anything here changes, update both sides in the same commit.

## Lights

| ID | Name | Hue v1 `type` | Hardware | Colour? |
|---|---|---|---|---|
| 1 | Green LED | Extended color light | RGB LED #1 | yes |
| 2 | Blue LED | Extended color light | RGB LED #2 | yes |
| 3 | Red LED | Dimmable light | white LED | no (bri only) |
| 4 | Yellow LED | Dimmable light | white LED | no (bri only) |
| 5 | White LED | Dimmable light | white LED | no (bri only) |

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
      "name": "Green LED", "type": "Extended color light",
      "state":  { "on": true, "bri": 80,  "hue": 6007, "sat": 230, "reachable": true },
      "target": { "on": true, "bri": 152, "hue": 6007, "sat": 230 },
      "fadeRemainingMs": 1500
    },
    "3": {
      "name": "Red LED", "type": "Dimmable light",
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
  - show the "Emulator (ESP32)" badge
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

This path is for curl, scripts and local pages. The web app's calls for it (and for Path 3) are listed in [frontend-calls.md](frontend-calls.md). Browsers block the HTTPS Vercel site from calling a plain-HTTP device (mixed content), which is why the deployed demo uses Path 1.

| Method | Path | Behaviour |
|---|---|---|
| GET | `/api/config` | Short bridge info, no username needed: `name`, `bridgeid` (16 hex chars from the MAC), `mac`, `modelid`, `apiversion`, `swversion` |
| POST | `/api` | Body `{"devicetype":"app#device"}`. Within 30 s of a link-button press, it returns `[{"success":{"username":"<random>"}}]`. Otherwise it returns `[{"error":{"type":101,"address":"","description":"link button not pressed"}}]` |
| GET | `/api/<u>/config` | The short info plus `ipaddress` (`"0.0.0.0"` without Wi-Fi), `linkbutton` (pairing window open?) and `daisybridgeid` (the MQTT `<bridgeId>`) |
| PUT | `/api/<u>/config` | **USB (Path 3) only.** `{"linkbutton":true}` is a virtual link-button press: it opens the 30 s pairing window, like real Hue. `false` closes it. Over Wi-Fi, and for any other field, it returns error 8 (not modifiable), because everyone on the network knows `daisy-demo` |
| GET | `/api/<u>/lights` | `{ "1": {"name":…, "type":…, "state":{…}}, … }` |
| GET | `/api/<u>/lights/<id>` | One light, in the same shape |
| PUT | `/api/<u>/lights/<id>/state` | Hue v1 body. It returns `[{"success":{"/lights/1/state/on":true}}, …]`, one entry per field |
| PUT | `/api/<u>/groups/0/action` | The same body, applied to all lights |
| GET | `/api/<u>/daisy/state` | *Daisy extension.* The `state` payload from Path 1 (`bridgeId`, `uptimeMs`, `seq`, lights with `state`, `target`, `fadeRemainingMs`). `seq` counts command batches since boot |
| PUT | `/api/<u>/daisy/batch` | *Daisy extension.* Body `{"ops":[…]}`, the same ops and rules as a Path 1 `cmd` (max 16, applied at one instant). Returns `{"ok":bool,"applied":n,"errors":[{"path","description"}]}` |

- An unknown username returns `[{"error":{"type":1,"address":"/…","description":"unauthorized user"}}]`.
- The compile-time username `DEMO_USERNAME` (default `daisy-demo`) is always accepted, so testing doesn't need the button.
- All paths share one light engine, so a REST or USB change also publishes `state` to the relay.
- Responses carry `Access-Control-Allow-Origin: *`.

## Path 3: the same Hue v1 API over the USB cable (no Wi-Fi)

For development with the board plugged into the computer. Without a real `WIFI_SSID` in `secrets.h` the firmware runs in **USB-only mode**: it skips Wi-Fi entirely and the OLED's first line reads `USB only (no WiFi)`. Path 3 works in both modes.

Line protocol on the USB serial port (115200 baud, one JSON object per line, prefix `@hue `):

```text
host -> bridge   @hue {"id":7,"method":"PUT","path":"/api/daisy-demo/lights/1/state","body":{"on":true}}
bridge -> host   @hue {"id":7,"body":[{"success":{"/lights/1/state/on":true}}]}
```

- `path` is the full HTTP path including `/api/<u>`. Every Path 2 endpoint is available, with identical replies.
- A request `body` that is a JSON *string* is used as the raw body unchanged (to test invalid JSON). Leave `body` out for GET.
- `id` is echoed so the host can match replies. A request without a `path` gets `{"id":…,"error":"…"}` with no `body`. A line that isn't a JSON object, or is longer than 8704 bytes, gets `"id":null`. `hue_usb.py` never sends such a line: it rejects bodies over 4096 bytes itself.
- On boot the bridge prints `@hue {"event":"ready","bridgeid":"…","user":"daisy-demo"}`.
- Every line without the `@hue ` prefix is log output; hosts skip it.
- A command that arrives during the 1.2 s boot self-test cancels the self-test's final "all off".

`firmware/daisy-bridge/tools/hue_usb.py` is the host side (Python, pyserial; it falls back to PlatformIO's Python if `python3` lacks pyserial):

```bash
cd firmware/daisy-bridge
python3 tools/hue_usb.py serve      # Hue v1 REST on http://127.0.0.1:8080, forwarded over USB
python3 tools/hue_usb.py call PUT /lights/1/state '{"on":true,"hue":0,"sat":254}'
python3 tools/hue_usb.py demo       # scripted tour that checks every reply (exit 1 on failure)
```

- `serve` answers exactly like Path 2 (status 200, CORS headers). If the board doesn't answer it returns HTTP 502 with a Hue error of type 901.
- On macOS, opening the serial port reboots the ESP32 and resets the lights. `call` and `demo` therefore go through a running `serve` when one answers on port 8080, and open the port themselves only otherwise (`--direct` forces that).
- Only one program can hold the port: stop `serve` before `pio run -t upload` or `pio device monitor`.
- If you changed `DEMO_USERNAME` in `secrets.h`, pass the same value with `--user` so short paths and `demo` use it.
- `serve` listens on 127.0.0.1 only, but like the firmware it sends CORS `*`, so any web page open in your browser could call it. Because it reaches the bridge over USB, that includes the virtual link button. Stop `serve` when you're done.

## Quick tests
```bash
curl http://daisy-bridge.local/api/daisy-demo/lights
curl -X PUT -d '{"on":true,"bri":254,"hue":0,"sat":254,"transitiontime":50}' http://daisy-bridge.local/api/daisy-demo/lights/1/state
curl -X PUT -d '{"alert":"select"}' http://daisy-bridge.local/api/daisy-demo/lights/2/state

# over USB, with `python3 tools/hue_usb.py serve` running:
curl http://127.0.0.1:8080/api/daisy-demo/lights
curl -X PUT -d '{"linkbutton":true}' http://127.0.0.1:8080/api/daisy-demo/config
curl -X POST -d '{"devicetype":"my_app#mac"}' http://127.0.0.1:8080/api
```
