# EMQX setup (the cloud relay for the live demo)

The Vercel site and the ESP32 bridge never talk directly. Both connect to an EMQX Cloud Serverless MQTT broker and exchange messages on the topics in [bridge-api.md](bridge-api.md). One teammate sets this up once, in about 15 minutes.

## 1. Create the deployment
1. Sign up at the EMQX Platform (cloud.emqx.com) and create a **Serverless** deployment in a US region.
2. Keep the **spend limit at 0**. At 0 the deployment stays inside the free monthly quota (1M session minutes, 1 GB traffic) and simply stops if the quota runs out, instead of billing.
3. Open the deployment's **Overview** page and note:
   - **Address** (the hostname)
   - **MQTT over TLS port**, 8883 (used by the ESP32)
   - **WebSocket over TLS port**, 8084, and its **path**, probably `/mqtt` (used by the browser)
   - **CA certificate**: download `emqxsl-ca.crt` here

Serverless only accepts encrypted connections. Ports 1883 and 8083 don't work, and devices must send the hostname (SNI). Our code handles that.

The deployment **stops after 30 days with no connections**. Connect once in the week before presenting.

## 2. Create two users (Access Control → Authentication)
| Username | Used by | Where the password goes |
|---|---|---|
| `daisy-device` | ESP32 bridge | `firmware/daisy-bridge/include/secrets.h` (gitignored) |
| `daisy-web` | Browsers on the Vercel site | Vercel env vars `NEXT_PUBLIC_MQTT_USERNAME` / `NEXT_PUBLIC_MQTT_PASSWORD` |

The `daisy-web` password ends up in the website's JavaScript, which anyone can read. That's acceptable only because the step 3 rules limit it to sending light commands.

## 3. Restrict what each user can do (Access Control → Authorization)
1. Add these **username-level** rules:

   | Username | Topic | Action | Permission |
   |---|---|---|---|
   | daisy-device | `daisy/+/cmd` | subscribe | allow |
   | daisy-device | `daisy/+/state` | publish | allow |
   | daisy-device | `daisy/+/status` | publish | allow |
   | daisy-device | `daisy/+/ack` | publish | allow |
   | daisy-web | `daisy/+/cmd` | publish | allow |
   | daisy-web | `daisy/+/state` | subscribe | allow |
   | daisy-web | `daisy/+/status` | subscribe | allow |
   | daisy-web | `daisy/+/ack` | subscribe | allow |

2. Turn on **whitelist mode** (deny everything not listed). By default EMQX allows everything, so without this the rules above restrict nothing.

## 4. Fill in the settings
**Vercel** (Project → Settings → Environment Variables), plus `.env.local` for local runs:
```
NEXT_PUBLIC_MQTT_URL=wss://<address>:8084/mqtt     # use the path shown on the Overview page
NEXT_PUBLIC_MQTT_USERNAME=daisy-web
NEXT_PUBLIC_MQTT_PASSWORD=<daisy-web password>
NEXT_PUBLIC_BRIDGE_ID=daisy-demo-01
```

**ESP32** (`firmware/daisy-bridge/include/secrets.h`, copied from `secrets.example.h`):
- the broker address, port 8883, `daisy-device` and its password
- nothing for the certificate: the firmware already has EMQX's root (DigiCert Global Root G2, the same file as `emqxsl-ca.crt`). Paste a CA into `MQTT_CA_PEM` only if you switch brokers
- the phone hotspot's Wi-Fi name and password (2.4 GHz)

## 5. Check it works
1. In the EMQX console, open the **Online Test** (or any MQTT client) as `daisy-web` and subscribe to `daisy/daisy-demo-01/state`.
2. Power the ESP32. A state message should arrive about every 2 seconds.
3. Publish this to `daisy/daisy-demo-01/cmd`:
   ```json
   {"id":"t1","ops":[{"path":"/lights/1/state","body":{"on":true,"bri":254,"hue":0,"sat":254,"transitiontime":30}}]}
   ```
   Green LED should fade to red over 3 seconds.
4. Open the website. The "Emulator (ESP32)" badge should change to "Connected" once the bridge is heard.

## Not yet confirmed on Serverless
- Retained messages and Last Will.
- The exact WebSocket path.

The demo doesn't depend on any of these: the website treats the 2-second heartbeat as the source of truth.
