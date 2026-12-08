# Presentation day: power bank + hotspot

The goal: plug the ESP32 into a power bank, and control its lights from the website. No laptop connected to the board.

```
website on Vercel  →  EMQX (cloud)  →  phone hotspot  →  ESP32 on a power bank
```

The board goes out through the hotspot to EMQX, so the school Wi-Fi is never involved.

## Set up once

You need the USB cable and a computer only for step 3.

### 1. Phone hotspot
- The ESP32 only joins **2.4 GHz**. iPhone: Settings → Personal Hotspot → **Maximize Compatibility** on. Android: set the hotspot band to 2.4 GHz.
- Use a hotspot name with only plain letters and numbers, like `DaisyDemo`. Names like "Sam’s iPhone" contain a curly apostrophe that is easy to get wrong. iPhone: Settings → General → About → Name.

### 2. EMQX account and logins
Follow [emqx-setup.md](emqx-setup.md), steps 1 to 3. You end up with an address and two logins: `daisy-device` (for the board) and `daisy-web` (for the website).

### 3. Load the settings onto the board
1. Open `firmware/daisy-bridge/include/secrets.h` (if it's missing, copy `secrets.example.h`) and fill in `WIFI_SSID`, `WIFI_PASSWORD`, `MQTT_HOST`, and `MQTT_PASSWORD` (for `daisy-device`). `MQTT_HOST` is just the address, with no `https://`. Git ignores this file; keep it that way.
2. Plug the board into the computer, turn on the hotspot, and run:
   ```bash
   cd firmware/daisy-bridge && pio run -t upload && pio device monitor
   ```
3. Wait for `[wifi] connected` and `[mqtt] connected`. Then unplug. The board keeps these settings without power.

### 4. Website on Vercel
Import the GitHub repo at vercel.com (the repo's owner may have to do this), then add these under Settings → Environment Variables:

| Name | Value |
|---|---|
| `DATABASE_URL`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | same as in `.env` |
| `AUTH_SECRET` | a new random value: `openssl rand -base64 32` |
| `NEXT_PUBLIC_MQTT_URL` | `wss://<EMQX address>:8084/mqtt` |
| `NEXT_PUBLIC_MQTT_USERNAME` | `daisy-web` |
| `NEXT_PUBLIC_MQTT_PASSWORD` | the `daisy-web` password |
| `NEXT_PUBLIC_BRIDGE_ID` | `daisy-demo-01` |

- Do **not** set `NEXT_PUBLIC_LOCAL_BRIDGE_URL`. It would make the site look for a USB board.
- **Redeploy** after changing any of these. `NEXT_PUBLIC_` values only take effect in a new build.
- Google sign-in: in the Google Cloud console, add `https://<your site>/api/auth/callback/google` as an authorized redirect URI, and everyone who will sign in as a test user.
- Before sharing the link: `/choose-account` signs anyone in without a password. Turn it off first.

## On the day

1. Turn on the hotspot. On an iPhone, **stay on the Personal Hotspot screen** until the board connects.
2. Plug the board into the power bank. All lights flash for a second (the self-test).
3. Wait up to a minute. The screen on the board should say `WiFi <address>` and `MQTT ok`. If the hotspot wasn't ready, the board keeps trying; no reset needed.
4. Open the website and turn on a scene.

**Check the real lights, not the website.** If the board is offline, the website switches still move because it falls back to a simulator.

## Rehearse first

- **Power bank:** many turn off when a device uses little power, and this board uses little. Leave it running for 30 minutes with the lights off. If it dies, use the bank's low-current mode, another bank, or a wall charger.
- **EMQX:** the free deployment stops after 30 days with no connections. Connect once the week before.
- **School Wi-Fi:** it may block the website's connection to EMQX (port 8084). If the site loads but the lights don't react, put the presenting device on the hotspot too.

## If something's wrong

| Board's screen | Fix |
|---|---|
| `WiFi connecting...` | Hotspot on? 2.4 GHz? Name and password exactly right in `secrets.h`? |
| `USB only (no WiFi)` | `secrets.h` wasn't filled in when the firmware was loaded |
| `MQTT not configured` | `MQTT_HOST` is missing from `secrets.h` |
| `MQTT offline, retry` | Wrong EMQX address or `daisy-device` password, or the deployment stopped |
| `MQTT ok`, but lights ignore the site | Vercel's `NEXT_PUBLIC_MQTT_*` values, or it wasn't redeployed |
