// lights.h - the light engine shared by the local REST API and the MQTT relay.
//
// Each of the 5 lights has:
//   * a target state (what the last command asked for), and
//   * a fade that moves the actual output from where it was to that target
//     over `transitiontime`.
// A FreeRTOS task updates every fade and the PWM outputs every 10 ms, so fades
// keep running smoothly even while Wi-Fi or MQTT is busy reconnecting.
// All functions here are thread-safe (one mutex protects the engine).
#pragma once

#include <Arduino.h>

#define LIGHT_COUNT 5

// Hue v1 state values. Ranges: bri 1..254, hue 0..65535, sat 0..254.
struct HueState {
  bool on;
  uint8_t bri;
  uint16_t hue;
  uint8_t sat;
};

enum AlertMode : uint8_t {
  ALERT_UNCHANGED,  // the command has no "alert" field
  ALERT_NONE,       // stop any blinking
  ALERT_SELECT,     // blink once
  ALERT_LSELECT,    // blink for 15 s
};

// One Hue command body after parsing. Only the fields with has* = true change.
struct LightCommand {
  bool hasOn = false;
  bool on = false;
  bool hasBri = false;
  uint8_t bri = 0;
  bool hasHue = false;
  uint16_t hue = 0;
  bool hasSat = false;
  uint8_t sat = 0;
  uint16_t transitionDs = 4;  // deciseconds; Hue default is 4 (400 ms)
  AlertMode alert = ALERT_UNCHANGED;
};

// One entry of a batch: which light (1..5) or 0 for "all lights" (group 0).
struct LightOp {
  uint8_t lightId;
  LightCommand cmd;
};

// A copy of one light's data, safe to read without holding the lock.
struct LightSnapshot {
  uint8_t id;
  const char *name;
  const char *type;      // Hue v1 type string
  bool isColor;          // false = white light (bri only)
  HueState state;        // value right now (mid-fade)
  HueState target;       // where the current fade ends
  uint32_t fadeRemainingMs;
  float outputLevel;     // 0..1 actual brightness (including blinks), for the OLED
};

// Sets up the PWM pins and starts the 10 ms update task.
void lights_begin();

// Applies a batch of commands. Every fade in the batch starts at the same instant.
void lights_applyBatch(const LightOp *ops, size_t count);

// Convenience: one command for one light (or 0 = all).
void lights_apply(uint8_t lightId, const LightCommand &cmd);

// Copies the current state of all 5 lights (index 0 = light 1).
void lights_snapshot(LightSnapshot out[LIGHT_COUNT]);

// True for a valid light ID (1..5).
bool lights_isValidId(int id);

// How many batches have been applied since boot (any source).
uint32_t lights_batchCount();

// Returns true once each time the last running fade has finished.
bool lights_takeFadesFinished();
