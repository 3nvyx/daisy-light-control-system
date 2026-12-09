# Wiring and flashing the Daisy demo bridge

This guide builds the ESP32 "Hue bridge" that the demo website controls. You don't need electronics experience: follow the steps in order, and check each one against the diagram.

![Wiring diagram](wiring.png)

A sharper copy for zooming or printing: [wiring.svg](wiring.svg)

## 1. Parts (all from the ELEGOO ESP-32 Super Starter Kit)

| Qty | Part | Used for |
|---|---|---|
| 1 | ESP32 dev board (USB-C) | the bridge |
| 2 | RGB LED (4 legs) | Light 1 "Green LED" and Light 2 "Blue LED" |
| 3 | white LED (2 legs) | Light 3 "Red LED", Light 4 "Yellow LED", Light 5 "White LED" |
| 4 | 220 Ω resistor (bands: red, red, brown, gold) | the red and green legs of both RGB LEDs |
| 5 | 100 Ω resistor (bands: brown, black, brown, gold) | the 3 white LEDs and the blue leg of both RGB LEDs. No 100 Ω in the kit? Two 220 Ω side by side (both ends in the same rows) make 110 Ω, which works |
| 1 | 0.96" I2C OLED display (4 pins: GND, VCC, SCL, SDA) | status screen |
| 1 | push button | the Hue "link button" for pairing |
| 2 | breadboards | the ESP32 is wide, so it sits across two of them |
| ~25 | jumper wires (male to male) | connections |
| 1 | USB-C **data** cable | power and flashing (some cables only charge) |

## 2. Pin table

| What | ESP32 pin | Goes to |
|---|---|---|
| Light 1 Green LED, red | GPIO16 | 220 Ω → RGB LED #1 R leg |
| Light 1 Green LED, green | GPIO17 | 220 Ω → RGB LED #1 G leg |
| Light 1 Green LED, blue | GPIO18 | 100 Ω → RGB LED #1 B leg |
| Light 2 Blue LED, red | GPIO25 | 220 Ω → RGB LED #2 R leg |
| Light 2 Blue LED, green | GPIO26 | 220 Ω → RGB LED #2 G leg |
| Light 2 Blue LED, blue | GPIO27 | 100 Ω → RGB LED #2 B leg |
| Light 3 Red LED | GPIO23 | 100 Ω → white LED long leg (+) |
| Light 4 Yellow LED | GPIO19 | 100 Ω → white LED long leg (+) |
| Light 5 White LED | GPIO32 | 100 Ω → white LED long leg (+) |
| Link button | GPIO33 | button, other side to GND |
| OLED SDA | GPIO21 | OLED pin labelled SDA |
| OLED SCL | GPIO22 | OLED pin labelled SCL |
| OLED VCC | 3V3 (via red rail) | OLED pin labelled VCC (**3.3 V, not 5 V**) |
| Everything's ground | GND (via blue rail) | white LED short legs, RGB common legs, button, OLED GND |

Every LED colour leg connected to a GPIO pin gets **its own** resistor. White and blue LEDs need about 3 V to light, which leaves little headroom on a 3.3 V pin, so they get **100 Ω**; red and green get **220 Ω**. Without one, the LED and the ESP32 pin can be damaged.

Both 30-pin and 38-pin ESP32 boards work. The GPIO numbers are the same, but some boards print them as `D16`, `D17` and so on, or `RX2`/`TX2` for 16/17. On 38-pin boards, 3V3 is the top-left pin. On 30-pin boards it's the bottom-right pin, next to a GND.

## 3. Before you start: four things to know

**Breadboards.** The long lines along the edges are the *rails*. Every hole along the red line is connected together, and so is every hole along the blue line. In the middle, each short column of 5 holes is connected, and the centre gap separates the two halves. We use the red rail for 3.3 V and the blue rail for GND.

**LED polarity.** A white LED only lights one way round. The **long leg is + (anode)** and goes towards the GPIO pin through the resistor. The **short leg is − (cathode)** and goes to GND. The rim of the LED also has a flat edge on the − side.

**Resistors** have no direction. Either way round is fine.

**RGB LEDs: common cathode or common anode?** An RGB LED is three LEDs (red, green, blue) in one bulb, sharing one **longest leg** (the "common"). The usual leg order is R, common, G, B, but check yours. Your kit's RGB LEDs are most likely *common cathode*. Test one before building, with the ESP32 plugged into USB and rails wired as in step 2 of section 4:
1. Put the RGB LED in the breadboard. Connect its **longest leg** to the **blue GND rail**.
2. Connect one of its other legs through a 220 Ω resistor to the **red 3.3 V rail**. Start with the leg on the far side of the longest leg from the other two (usually red): blue can stay dark through 220 Ω on 3.3 V.
3. **It lights up:** it's **common cathode**. That's the default; build as shown.
4. **It stays dark:** first try the other two short legs. Only if **none** of them lights, move the longest leg to the **red 3.3 V rail**, and the resistor end to the **blue GND rail**. If it lights now, it's **common anode** (see section 6).
5. While it's lit, move the resistor to each of the three short legs to find which one is R, G and B.

## 4. Build it, step by step

Unplug USB while you wire. Tick each step off against the diagram.

1. **Place the ESP32.** Put two breadboards side by side. Push the ESP32 in so its left pin row is in one breadboard and its right pin row in the other, with the USB-C port facing you. On a single breadboard the board covers almost every hole, which leaves no room for wires.
2. **Power rails.**
   - Red jumper from the ESP32 **3V3** pin to the **red rail**.
   - Black jumper from an ESP32 **GND** pin to the **blue rail**.
   - If you use the rails of both breadboards, link red to red and blue to blue between them.
3. **Light 5, White LED (white LED).** GPIO32 → 100 Ω resistor → LED **long leg**. LED short leg → blue GND rail.
4. **Link button.** GPIO33 → one leg of the button. The opposite leg → blue GND rail. With a 4-leg button, use two **diagonally opposite** legs; that pair always switches, whichever way the button sits.
5. **Light 2, Blue LED (RGB LED #2).**
   - GPIO25 → 220 Ω → R leg
   - GPIO26 → 220 Ω → G leg
   - GPIO27 → 100 Ω → B leg
   - Longest (common) leg → blue GND rail (red rail if common anode)
6. **Light 3, Red LED (white LED).** GPIO23 → 100 Ω → long leg. Short leg → GND rail.
7. **Light 4, Yellow LED (white LED).** GPIO19 → 100 Ω → long leg. Short leg → GND rail.
8. **Light 1, Green LED (RGB LED #1).**
   - GPIO16 → 220 Ω → R leg
   - GPIO17 → 220 Ω → G leg
   - GPIO18 → 100 Ω → B leg
   - Longest (common) leg → GND rail (red rail if common anode)
9. **OLED.** Read the labels printed on the OLED's pins; the order differs between modules.
   - **GND** → blue rail
   - **VCC** → red 3.3 V rail
   - **SCL** → GPIO22
   - **SDA** → GPIO21
10. **Final check before USB goes in:**
    - [ ] 9 resistors, one in series with every LED colour leg
    - [ ] every white LED: long leg towards the resistor, short leg to GND
    - [ ] both RGB common legs to GND (or both to 3.3 V if common anode)
    - [ ] nothing connects the red rail directly to the blue rail
    - [ ] OLED VCC goes to 3.3 V

When you plug in USB, the board runs a **self-test**: light 1 goes red, light 2 blue and lights 3 to 5 white for about a second, then everything fades off. The OLED shows "WiFi connecting...".

## 5. Flash the firmware

1. **Install PlatformIO.**
   - Easiest: install [VS Code](https://code.visualstudio.com/), then the **PlatformIO IDE** extension.
   - Command line: `pipx install platformio` (or `brew install platformio` on macOS).
2. **USB driver.** The board uses a CP2102 USB chip.
   - Windows usually needs the **Silicon Labs CP210x VCP driver** (from silabs.com).
   - Recent macOS includes it. If no port shows up, install the same driver.
   - Linux needs nothing.
3. **Settings file.** In `firmware/daisy-bridge/include/`, copy `secrets.example.h` to `secrets.h`. Then edit `secrets.h`:
   - `WIFI_SSID` / `WIFI_PASSWORD`: your phone hotspot.
     - The ESP32 only does **2.4 GHz**.
     - iPhone: turn on *Maximise Compatibility*.
     - Android: choose the 2.4 GHz band.
   - `MQTT_HOST`, `MQTT_USERNAME`, `MQTT_PASSWORD`: the EMQX broker address and the **device** user (`daisy-device`). Get them from whoever set up the broker; see [emqx-setup.md](emqx-setup.md).
   - The CA certificate is already built in (`MQTT_CA_DIGICERT_G2`, the same certificate as EMQX's `emqxsl-ca.crt`).
     - Only if your EMQX Overview page offers a *different* CA file: paste it into `MQTT_CA_PEM` and set `MQTT_CA` to `MQTT_CA_CUSTOM`.
   - Leave `MQTT_HOST` as `""` to run without the cloud (local REST API only).
   - `secrets.h` is gitignored. Never commit it.
4. **Upload and watch the log.**
   ```bash
   cd firmware/daisy-bridge
   pio run -t upload        # builds and flashes (the first build downloads tools, a few minutes)
   pio device monitor       # serial log at 115200 baud; Ctrl+C to quit
   ```
   In VS Code, the PlatformIO toolbar has the same **Upload** (→) and **Monitor** (plug) buttons.
5. **What success looks like.** The serial log shows `[wifi] connected, IP ...`, `[mdns] http://daisy-bridge.local` and `[mqtt] connected`. The OLED shows:
   - line 1: `WiFi <ip>`
   - line 2: `MQTT ok`
   - line 3: the last command
   - bottom: one brightness bar per light (1 to 5)

## 6. Quick tests

Your laptop must be on the same Wi-Fi (hotspot) as the board. If `daisy-bridge.local` doesn't resolve, use the IP shown on the OLED (Windows may need Apple's Bonjour for `.local` names).

```bash
# list all lights
curl http://daisy-bridge.local/api/daisy-demo/lights

# light 1 to full red, fading over 5 s
curl -X PUT -d '{"on":true,"bri":254,"hue":0,"sat":254,"transitiontime":50}' http://daisy-bridge.local/api/daisy-demo/lights/1/state

# blink light 2 once
curl -X PUT -d '{"alert":"select"}' http://daisy-bridge.local/api/daisy-demo/lights/2/state

# all lights off
curl -X PUT -d '{"on":false}' http://daisy-bridge.local/api/daisy-demo/groups/0/action
```

**Pairing (link button) test.**
1. Press the button. The OLED shows `PAIRING open 30s`.
2. Within 30 s, run:
   ```bash
   curl -X POST -d '{"devicetype":"test#laptop"}' http://daisy-bridge.local/api
   ```
3. You get back `[{"success":{"username":"..."}}]`, and that username now works in the URLs above. Without the button press, you get error 101 "link button not pressed".

**Cloud relay test:** see "Check it works" in [emqx-setup.md](emqx-setup.md). A `state` message arrives every 2 seconds.

## 7. Troubleshooting

| Problem | Fix |
|---|---|
| An RGB LED is **on when it should be off** (or the colours look inverted) | It's a **common-anode** LED. Move its longest leg to the red 3.3 V rail, then in `platformio.ini` uncomment `-DRGB_COMMON_ANODE=1` and upload again. Both RGB LEDs must be the same type. |
| One white LED never lights | It's in backwards (long leg must face the resistor/GPIO), or its short leg isn't on the GND rail. |
| One colour of an RGB LED is missing | Check that colour's resistor and jumper. Use the leg test in section 3 to confirm which leg is R, G and B. |
| OLED stays black | Check VCC is on **3.3 V**, GND on the blue rail, and SDA/SCL aren't swapped (SDA = GPIO21, SCL = GPIO22). The serial log says `[oled] no display found` if it can't see it. The bridge works without the OLED. |
| `WiFi connecting...` forever | The hotspot must be **2.4 GHz** (see section 5, step 3). Check the SSID and password spelling in `secrets.h` (case matters). |
| `MQTT offline, retry` | Check the broker address, `daisy-device` password and port 8883 in `secrets.h`. The serial log prints the reason. For a TLS/certificate error, see the CA notes in section 5, step 3. For debugging only, you can uncomment `MQTT_INSECURE` in `secrets.h` to skip the certificate check. |
| Upload fails, or no serial port appears | Install the **CP2102 (CP210x) driver** (Windows/macOS), use a data USB-C cable, and close any other serial monitor. If it says "Failed to connect", hold the board's **BOOT** button while the upload starts. |
| `curl: Could not resolve host daisy-bridge.local` | Use the IP address from the OLED instead. Some hotspots block devices from seeing each other; try another phone or a home 2.4 GHz network. |
| Button does nothing | Use two **diagonally opposite** legs of the button. One goes to GPIO33, the other to GND. Two legs on the same side may already be connected inside the button. |
