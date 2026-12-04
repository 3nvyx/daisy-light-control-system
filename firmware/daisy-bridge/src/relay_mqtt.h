// relay_mqtt.h - the cloud relay: MQTT over TLS (port 8883).
//
// Topics (bridgeId = BRIDGE_ID from secrets.h):
//   daisy/<bridgeId>/cmd     browser -> bridge   command batches
//   daisy/<bridgeId>/state   bridge -> all       retained, on change, at fade end, every 2 s
//   daisy/<bridgeId>/status  bridge -> all       retained "online" / "offline" (Last Will)
//   daisy/<bridgeId>/ack     bridge -> all       result of each command batch
#pragma once

#include <Arduino.h>

void relay_begin();

// Call from loop(). Connects/reconnects with backoff and publishes state.
// Reconnecting can block loop() for a few seconds, but fades keep running in
// their own task (see lights.cpp).
void relay_loop();

// Ask for a `state` publish soon. Safe to call from any task (e.g. the REST server).
void relay_requestStatePublish();

bool relay_isConnected();

// Short status for the OLED, e.g. "ok", "offline", "connecting", "not configured".
const char *relay_statusText();
