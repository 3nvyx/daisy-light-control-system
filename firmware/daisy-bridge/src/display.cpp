// display.cpp - draws the status screen on the SSD1306 OLED.
#include "display.h"

#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include <WiFi.h>
#include <Wire.h>
#include <stdarg.h>

#include "config.h"
#include "hue_rest.h"
#include "lights.h"
#include "relay_mqtt.h"

static Adafruit_SSD1306 oled(128, 64, &Wire, -1);
static bool present = false;
static uint32_t lastDrawMs = 0;

// Line 3 text. Written by the web/MQTT code, read here, so guard it with a spinlock.
static char lastCommand[22] = "Ready";
static portMUX_TYPE textLock = portMUX_INITIALIZER_UNLOCKED;

bool display_begin() {
  Wire.begin(PIN_OLED_SDA, PIN_OLED_SCL);
  Wire.setClock(400000);
  // oled.begin() reports success even when nothing is wired, and every redraw
  // then floods the serial port with I2C errors. Ask the bus first.
  Wire.beginTransmission(OLED_I2C_ADDRESS);
  present = Wire.endTransmission() == 0 && oled.begin(SSD1306_SWITCHCAPVCC, OLED_I2C_ADDRESS);
  if (!present) {
    Serial.printf("[oled] no display found at 0x%02X (check VCC/GND/SDA 21/SCL 22)\n", OLED_I2C_ADDRESS);
    return false;
  }
  oled.clearDisplay();
  oled.setTextColor(SSD1306_WHITE);
  oled.setTextSize(1);
  oled.setCursor(0, 0);
  oled.println("Daisy bridge");
  oled.println("starting...");
  oled.display();
  Serial.println("[oled] display ready");
  return true;
}

void display_setLastCommand(const char *fmt, ...) {
  char buf[sizeof(lastCommand)];
  va_list args;
  va_start(args, fmt);
  vsnprintf(buf, sizeof(buf), fmt, args);
  va_end(args);
  portENTER_CRITICAL(&textLock);
  memcpy(lastCommand, buf, sizeof(lastCommand));
  portEXIT_CRITICAL(&textLock);
}

void display_loop() {
  if (!present) return;
  uint32_t now = millis();
  if (now - lastDrawMs < DISPLAY_REFRESH_MS) return;
  lastDrawMs = now;

  oled.clearDisplay();
  oled.setTextSize(1);
  oled.setTextColor(SSD1306_WHITE);

  // Line 1: Wi-Fi + IP
  oled.setCursor(0, 0);
  if (!wifiConfigured()) oled.print("USB only (no WiFi)");
  else if (WiFi.status() == WL_CONNECTED) oled.printf("WiFi %s", WiFi.localIP().toString().c_str());
  else oled.print("WiFi connecting...");

  // Line 2: MQTT
  oled.setCursor(0, 10);
  oled.printf("MQTT %s", relay_statusText());

  // Line 3: pairing countdown (inverted, so it stands out) or the last command
  oled.setCursor(0, 20);
  uint32_t pairLeft = hue_pairingRemainingMs();
  if (pairLeft > 0) {
    oled.fillRect(0, 19, 128, 10, SSD1306_WHITE);
    oled.setTextColor(SSD1306_BLACK);
    oled.printf(" PAIRING open %2lus ", (unsigned long)((pairLeft + 999) / 1000));
    oled.setTextColor(SSD1306_WHITE);
  } else {
    char text[sizeof(lastCommand)];
    portENTER_CRITICAL(&textLock);
    memcpy(text, lastCommand, sizeof(text));
    portEXIT_CRITICAL(&textLock);
    oled.print(text);
  }

  // Bars: one per light, filled from the bottom by actual brightness.
  LightSnapshot snaps[LIGHT_COUNT];
  lights_snapshot(snaps);
  const int top = 32, height = 23, width = 17, pitch = 25;
  for (int i = 0; i < LIGHT_COUNT; i++) {
    int x = 4 + i * pitch;
    oled.drawRect(x, top, width, height, SSD1306_WHITE);
    int fill = (int)(snaps[i].outputLevel * (height - 2) + 0.5f);
    if (snaps[i].outputLevel > 0 && fill < 1) fill = 1;
    if (fill > 0) oled.fillRect(x + 1, top + height - 1 - fill, width - 2, fill, SSD1306_WHITE);
    oled.setCursor(x + 6, top + height + 2);
    oled.print(i + 1);
  }
  oled.display();
}
