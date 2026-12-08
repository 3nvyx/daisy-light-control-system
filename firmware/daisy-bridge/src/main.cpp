// Daisy demo bridge - an ESP32 that pretends to be a Philips Hue bridge.
//
// Two ways to control the 5 lights (contract: docs/demo/bridge-api.md):
//   1. Cloud relay: MQTT over TLS (relay_mqtt.cpp), used by the Vercel web demo.
//   2. Local Hue v1 REST API on http://daisy-bridge.local (hue_rest.cpp).
// Both feed the same light engine (lights.cpp), which fades the LEDs.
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

// ---- Wi-Fi ----------------------------------------------------------------------

static bool wifiWasConnected = false;
static uint32_t lastWifiHintMs = 0;

static void startWifi() {
  WiFi.mode(WIFI_STA);
  WiFi.setHostname(MDNS_HOSTNAME);
  WiFi.setSleep(false);  // faster replies; the board is USB-powered anyway
  WiFi.setAutoReconnect(true);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.printf("[wifi] connecting to \"%s\" ...\n", WIFI_SSID);
}

static void checkWifi() {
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
  selfTestOffAtMs = millis() + 1200;
  Serial.println("[test] self-test: 1 red, 2 blue, 3-5 white, then all off");
}

static void checkSelfTest() {
  if (selfTestOffAtMs && (int32_t)(millis() - selfTestOffAtMs) >= 0) {
    selfTestOffAtMs = 0;
    LightCommand off;
    off.hasOn = true;
    off.on = false;
    off.transitionDs = 5;
    lights_apply(0, off);
  }
}

// ---- Arduino entry points ------------------------------------------------------------

void setup() {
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
