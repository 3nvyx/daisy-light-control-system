// Daisy demo bridge - an ESP32 that pretends to be a Philips Hue bridge.
//
// Three ways to control the 5 lights (contract: docs/demo/bridge-api.md):
//   1. Cloud relay: MQTT over TLS (relay_mqtt.cpp), used by the Vercel web demo.
//   2. Local Hue v1 REST API on http://daisy-bridge.local (hue_rest.cpp).
//   3. The same Hue v1 API over the USB cable (serial_api.cpp), no Wi-Fi needed.
//      tools/hue_usb.py serves it as http://localhost:8080 on the computer.
// All of them feed the same light engine (lights.cpp), which fades the LEDs.
//
// Wiring and flashing: docs/demo/wiring.md
#include <Arduino.h>
#include <ESPmDNS.h>
#include <WiFi.h>

#include "config.h"
#include "display.h"
#include "hue_rest.h"
#include "lights.h"
#include "relay_mqtt.h"
#include "serial_api.h"

// ---- Wi-Fi ----------------------------------------------------------------------

static bool wifiWasConnected = false;
static uint32_t lastWifiHintMs = 0;
static uint32_t lastWifiAttemptMs = 0;

static void startWifi() {
  WiFi.mode(WIFI_STA);  // always: the web server needs the network stack to exist
  if (!wifiConfigured()) {
    Serial.println("[wifi] no Wi-Fi in secrets.h: USB-only mode (Hue API over the USB cable)");
    return;
  }
  WiFi.setHostname(MDNS_HOSTNAME);
  WiFi.setSleep(false);  // faster replies; the board is USB-powered anyway
  WiFi.setAutoReconnect(true);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  lastWifiAttemptMs = millis();
  Serial.printf("[wifi] connecting to \"%s\" ...\n", WIFI_SSID);
}

static void checkWifi() {
  if (!wifiConfigured()) return;
  bool connected = WiFi.status() == WL_CONNECTED;
  if (connected && !wifiWasConnected) {
    Serial.printf("[wifi] connected, IP %s, signal %d dBm\n", WiFi.localIP().toString().c_str(),
                  WiFi.RSSI());
    MDNS.end();
    if (MDNS.begin(MDNS_HOSTNAME)) {
      MDNS.addService("http", "tcp", 80);
      Serial.printf("[mdns] http://%s.local\n", MDNS_HOSTNAME);
    } else {
      Serial.println("[mdns] failed to start");
    }
    // Real time of day, so TLS certificate dates can be checked.
    configTime(0, 0, "pool.ntp.org", "time.google.com");
    Serial.printf("[help] try: curl http://%s/api/%s/lights\n", WiFi.localIP().toString().c_str(),
                  DEMO_USERNAME);
  } else if (!connected && wifiWasConnected) {
    Serial.println("[wifi] connection lost, reconnecting ...");
  } else if (!connected && millis() - lastWifiHintMs > 10000) {
    lastWifiHintMs = millis();
    Serial.printf("[wifi] still connecting to \"%s\" (2.4 GHz networks only!)\n", WIFI_SSID);
  }
  // Auto-reconnect can give up (e.g. the phone's hotspot was off at power-on), and on a
  // power bank nobody is there to press reset. So start over every WIFI_RETRY_MS.
  if (connected) {
    lastWifiAttemptMs = millis();
  } else if (millis() - lastWifiAttemptMs > WIFI_RETRY_MS) {
    lastWifiAttemptMs = millis();
    Serial.println("[wifi] retrying from scratch");
    WiFi.disconnect();
    WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  }
  wifiWasConnected = connected;
}

// ---- Link button (debounced) -------------------------------------------------------

static void checkButton() {
  static bool stablePressed = false;
  static bool lastReading = false;
  static uint32_t changedAtMs = 0;

  bool reading = digitalRead(PIN_LINK_BUTTON) == LOW;  // pressed = connected to GND
  if (reading != lastReading) {
    lastReading = reading;
    changedAtMs = millis();
  }
  if (millis() - changedAtMs > 30 && reading != stablePressed) {
    stablePressed = reading;
    if (stablePressed) {
      hue_openPairingWindow();
      Serial.println("[button] link button pressed: pairing open for 30 s (POST /api now)");
    }
  }
}

// ---- Boot self-test: briefly light every LED so you can check the wiring -------------

static uint32_t selfTestOffAtMs = 0;
static uint32_t selfTestBatch = 0;  // lights_batchCount() right after the self-test

static void startSelfTest() {
  LightCommand white;
  white.hasOn = true;
  white.on = true;
  white.hasBri = true;
  white.bri = 200;
  white.transitionDs = 3;
  LightCommand red = white;
  red.hasHue = true;
  red.hue = 0;
  red.hasSat = true;
  red.sat = 254;
  LightCommand blue = red;
  blue.hue = 43690;

  LightOp ops[] = {{1, red}, {2, blue}, {3, white}, {4, white}, {5, white}};
  lights_applyBatch(ops, 5);
  selfTestBatch = lights_batchCount();
  selfTestOffAtMs = millis() + 1200;
  Serial.println("[test] self-test: 1 red, 2 blue, 3-5 white, then all off");
}

static void checkSelfTest() {
  if (selfTestOffAtMs && (int32_t)(millis() - selfTestOffAtMs) >= 0) {
    selfTestOffAtMs = 0;
    // A command arrived during the self-test (e.g. right after the USB tool
    // opened the port, which reboots the board): keep it, skip the "all off".
    if (lights_batchCount() != selfTestBatch) return;
    LightCommand off;
    off.hasOn = true;
    off.on = false;
    off.transitionDs = 5;
    lights_apply(0, off);
  }
}

// ---- Arduino entry points ------------------------------------------------------------

void setup() {
  Serial.setRxBufferSize(SERIAL_RX_BUFFER_SIZE);  // must come before begin()
  Serial.begin(115200);
  delay(300);
  Serial.println();
  Serial.println("==============================================");
  Serial.printf(" Daisy demo bridge \"%s\"  (arduino-esp32 %s)\n", BRIDGE_ID, ESP_ARDUINO_VERSION_STR);
  Serial.println("==============================================");

  pinMode(PIN_LINK_BUTTON, INPUT_PULLUP);
  lights_begin();
  display_begin();
  startWifi();
  hue_rest_begin();
  relay_begin();
  serial_api_begin();
  startSelfTest();
}

void loop() {
  checkButton();
  checkWifi();
  checkSelfTest();
  relay_loop();
  display_loop();
  delay(5);  // let lower-priority tasks run
}
