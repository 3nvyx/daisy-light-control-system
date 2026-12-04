// hue_rest.h - the local Philips Hue v1 REST API (http://daisy-bridge.local/api/...).
//
// Endpoints (see docs/demo/bridge-api.md):
//   POST /api                          pair (within 30 s of a link-button press)
//   GET  /api/<user>/lights            all lights
//   GET  /api/<user>/lights/<id>       one light
//   PUT  /api/<user>/lights/<id>/state change one light
//   PUT  /api/<user>/groups/0/action   change all lights
#pragma once

#include <Arduino.h>
#include <ArduinoJson.h>

#include "lights.h"

// Starts the web server on port 80 and loads paired usernames from flash (NVS).
void hue_rest_begin();

// Link button: opens the 30 s pairing window.
void hue_openPairingWindow();

// Milliseconds left in the pairing window (0 = closed).
uint32_t hue_pairingRemainingMs();

// How many usernames have been paired with the link button.
int hue_pairedUserCount();

// Parses one Hue v1 state body (used by REST *and* by the MQTT relay).
//   body     the JSON body, e.g. {"on":true,"bri":200,"transitiontime":20}
//   address  Hue address prefix, e.g. "/lights/1/state" or "/groups/0/action"
//   cmd      receives the parsed fields
//   results  receives one Hue-style {"success":{...}} or {"error":{...}} per field
// Returns true if the command has at least one valid field to apply.
bool hue_parseStateBody(JsonVariantConst body, const String &address, LightCommand &cmd,
                        JsonArray results);

// Adds a Hue-style error entry: {"error":{"type":..,"address":..,"description":..}}
void hue_addError(JsonArray results, int type, const String &address, const String &description);
