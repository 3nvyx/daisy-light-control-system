// serial_api.h - the Hue v1 API over the USB cable (no Wi-Fi needed).
//
// Line protocol on the USB serial port (115200 baud, one JSON object per line):
//
//   host -> bridge   @hue {"id":7,"method":"PUT","path":"/api/daisy-demo/lights/1/state","body":{"on":true}}
//   bridge -> host   @hue {"id":7,"body":[{"success":{"/lights/1/state/on":true}}]}
//
//   * "body" in a request is the Hue body as JSON. A JSON *string* is sent as
//     the raw body unchanged (handy for testing invalid JSON). Leave it out for GET.
//   * "body" in a reply is exactly what the HTTP API would return.
//   * "id" is echoed back so the host can match replies; any JSON value works.
//     A line that can't be parsed (or is over 8704 bytes) gets a reply with
//     "id":null and an "error" string instead of "body".
//   * On boot the bridge prints  @hue {"event":"ready","bridgeid":"..."}
//   * Every other line on the port is ordinary log output: hosts skip it.
//
// tools/hue_usb.py on the computer turns this into a normal Hue REST API on
// http://localhost:8080, so curl, scripts and Hue libraries work unchanged.
#pragma once

#include <Arduino.h>

#define SERIAL_API_PREFIX "@hue "

// Prints the "ready" event and starts the task that reads and answers request
// lines (its own task, so a slow MQTT reconnect in loop() can't block it).
// Call once from setup(), after hue_rest_begin().
void serial_api_begin();
