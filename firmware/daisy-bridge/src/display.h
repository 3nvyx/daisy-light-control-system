// display.h - the 0.96" SSD1306 OLED (128x64, I2C on SDA 21 / SCL 22).
//
//   WiFi 192.168.43.17       <- Wi-Fi + IP
//   MQTT ok                  <- cloud relay status
//   MQTT 3 ops               <- pairing countdown or the last command
//   [#] [ ] [#] [#] [ ]      <- one brightness bar per light
//    1   2   3   4   5
#pragma once

#include <Arduino.h>

// Returns false if no OLED answered on I2C (the bridge still works without it).
bool display_begin();

// Redraws at most every DISPLAY_REFRESH_MS. Call from loop().
void display_loop();

// printf-style text for line 3. Safe to call from any task.
void display_setLastCommand(const char *fmt, ...);
