// config.h - every setting in one place: pins, timings and your secrets.
#pragma once

#include <Arduino.h>

// Values for MQTT_CA in secrets.h (the certificates themselves live in certs.h).
#define MQTT_CA_DIGICERT_G2 1
#define MQTT_CA_ISRG_X1     2
#define MQTT_CA_CUSTOM      3

// Load secrets.h if you made one, otherwise fall back to the example values
// so the project always compiles.
#if __has_include("secrets.h")
#include "secrets.h"
#else
#warning "include/secrets.h not found - using placeholder values from secrets.example.h. Copy it to secrets.h and fill it in."
#include "secrets.example.h"
#endif

// Defaults for anything an older secrets.h might not define.
#ifndef BRIDGE_ID
#define BRIDGE_ID "daisy-demo-01"
#endif
#ifndef DEMO_USERNAME
#define DEMO_USERNAME "daisy-demo"
#endif
#ifndef MQTT_PORT
#define MQTT_PORT 8883
#endif
#ifndef MQTT_CA
#define MQTT_CA MQTT_CA_DIGICERT_G2
#endif

// Wi-Fi is optional: with no real SSID in secrets.h the bridge runs in USB-only
// mode (Hue API over the USB cable, see src/serial_api.h) and skips Wi-Fi entirely.
inline bool wifiConfigured() {
  return WIFI_SSID[0] != '\0' && strcmp(WIFI_SSID, "your-hotspot-name") != 0;
}

// RGB LED wiring: common cathode (default, common leg to GND) or
// common anode (common leg to 3.3 V). Set with -DRGB_COMMON_ANODE=1 in platformio.ini.
#ifndef RGB_COMMON_ANODE
#define RGB_COMMON_ANODE 0
#endif

// Set to 1 in secrets.h if lights 1 and 2 are ordinary one-colour LEDs instead of RGB LEDs.
// They then go on their R pins (16 and 25) and follow brightness only; colour is ignored.
#ifndef SINGLE_COLOR_LEDS
#define SINGLE_COLOR_LEDS 0
#endif

// ---- Pins (ESP32-WROOM-32 DevKit, 30- or 38-pin) ----------------------------
// Avoided on purpose: 0/2/12/15 (boot strapping), 6-11 (flash), 34-39 (input only).
// Each RGB LED uses three neighbouring pins on ONE side of the board, so no wire
// has to cross over the ESP32 (see docs/demo/wiring.svg).
#define PIN_RGB1_R 16    // light 1: Green LED (right-hand header)
#define PIN_RGB1_G 17
#define PIN_RGB1_B 18
#define PIN_RGB2_R 25    // light 2: Blue LED (left-hand header)
#define PIN_RGB2_G 26
#define PIN_RGB2_B 27
#define PIN_WHITE_3 23   // light 3: Red LED
#define PIN_WHITE_4 19   // light 4: Yellow LED
#define PIN_WHITE_5 32   // light 5: White LED
#define PIN_LINK_BUTTON 33  // to GND, uses the internal pull-up
#define PIN_OLED_SDA 21
#define PIN_OLED_SCL 22
#define OLED_I2C_ADDRESS 0x3C

// ---- PWM -------------------------------------------------------------------
#define PWM_FREQ_HZ 5000
#define PWM_BITS    12                       // duty 0..4095
#define PWM_MAX     ((1 << PWM_BITS) - 1)
#define GAMMA       2.2f

// ---- Timing ----------------------------------------------------------------
#define LIGHT_TICK_MS            10      // light engine update period
#define DEFAULT_TRANSITION_DS    4       // Hue default: 4 deciseconds = 400 ms
#define MAX_TRANSITION_DS        6000    // 10 minutes
#define ALERT_SELECT_MS          400     // "select": one blink
#define ALERT_LSELECT_MS         15000   // "lselect": blink for 15 s
#define ALERT_LSELECT_PERIOD_MS  1000    // one on/off cycle during lselect
#define PAIRING_WINDOW_MS        30000   // link button opens pairing for 30 s
#define STATE_HEARTBEAT_MS       2000    // MQTT state publish interval
#define DISPLAY_REFRESH_MS       150     // ~7 Hz
#define MQTT_BUFFER_SIZE         4096
#define WIFI_RETRY_MS            20000   // restart a stuck Wi-Fi connection
#define MQTT_BACKOFF_MIN_MS      1000
#define MQTT_BACKOFF_MAX_MS      30000

#define MDNS_HOSTNAME "daisy-bridge"     // -> http://daisy-bridge.local
#define SERIAL_RX_BUFFER_SIZE    8192    // USB API requests arrive here
