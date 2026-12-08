// hue_rest.h - the Philips Hue v1 API: routing, pairing and JSON responses.
//
// The same API is reachable two ways (see docs/demo/bridge-api.md):
//   * HTTP on port 80:  http://daisy-bridge.local/api/...   (needs Wi-Fi)
//   * USB serial:       "@hue {...}" lines, see serial_api.h  (no Wi-Fi needed)
//
// Endpoints:
//   GET  /api/config                   short bridge info, no username needed
//   POST /api                          pair (within 30 s of a link-button press)
//   GET  /api/<user>/config            full bridge info
//   PUT  /api/<user>/config            {"linkbutton":true} = virtual link-button press (USB only)
//   GET  /api/<user>/lights            all lights
//   GET  /api/<user>/lights/<id>       one light
//   PUT  /api/<user>/lights/<id>/state change one light
//   PUT  /api/<user>/groups/0/action   change all lights
//   GET  /api/<user>/daisy/state       (Daisy extension) the MQTT `state` payload
//   PUT  /api/<user>/daisy/batch       (Daisy extension) {"ops":[...]} applied at one instant
#pragma once

#include <Arduino.h>
#include <ArduinoJson.h>

#include "lights.h"

// Loads paired usernames from flash (NVS) and starts the web server on port 80.
// Call after WiFi.mode() so the network stack exists.
void hue_rest_begin();

// Handles one Hue API request, whatever transport it arrived on. Thread-safe.
//   method  "GET", "PUT", "POST", ...
//   url     path starting with /api, e.g. "/api/daisy-demo/lights/1/state"
//   body    raw request body (may be empty)
//   out     receives the Hue-shaped JSON response (errors included, like real Hue)
//   source  label for logs and the OLED, e.g. "REST" or "USB"
void hue_handleApi(const String &method, const String &url, const String &body, JsonDocument &out,
                   const char *source);

// Link button: opens the 30 s pairing window.
void hue_openPairingWindow();

// Milliseconds left in the pairing window (0 = closed).
uint32_t hue_pairingRemainingMs();

// How many usernames have been paired with the link button.
int hue_pairedUserCount();

// Hue-style bridge id from the Wi-Fi MAC, e.g. "246F28FFFE8A1B2C".
String hue_bridgeId();

// Parses one Hue v1 state body (used by the API *and* by the MQTT relay).
//   body     the JSON body, e.g. {"on":true,"bri":200,"transitiontime":20}
//   address  Hue address prefix, e.g. "/lights/1/state" or "/groups/0/action"
//   cmd      receives the parsed fields
//   results  receives one Hue-style {"success":{...}} or {"error":{...}} per field
// Returns true if the command has at least one valid field to apply.
bool hue_parseStateBody(JsonVariantConst body, const String &address, LightCommand &cmd,
                        JsonArray results);

// Fills `out` with the contract's `state` payload (bridgeId, uptimeMs, seq, lights
// with state/target/fadeRemainingMs). Used by the MQTT relay and GET /daisy/state.
void hue_stateJson(JsonObject out, uint32_t seq);

// Validates and applies a command batch ([{"path":"/lights/1/state","body":{...}}, ...])
// in one go, so every fade starts together. More than HUE_MAX_OPS rejects the whole
// batch. Problems go into `errors` as {"path":..,"description":..}. Thread-safe.
// Returns how many ops were applied.
#define HUE_MAX_OPS 16
size_t hue_applyOps(JsonVariantConst ops, JsonArray errors);

// Adds a Hue-style error entry: {"error":{"type":..,"address":..,"description":..}}
void hue_addError(JsonArray results, int type, const String &address, const String &description);
