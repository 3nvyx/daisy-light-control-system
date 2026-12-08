// serial_api.cpp - Hue v1 API requests over USB serial (protocol: serial_api.h).
#include "serial_api.h"

#include <ArduinoJson.h>

#include "config.h"
#include "hue_rest.h"

// A 4 KB Hue body sent as a JSON string can roughly double through escaping
// (" and \ become \" and \\), plus the envelope. tools/hue_usb.py refuses to
// send anything longer, so an overflow here means a hand-typed request.
static const size_t MAX_LINE = 8704;

static String line;
static bool overflow = false;
static uint32_t lastHintMs = 0;

// Writes one reply line. Built as one string and written in one call, so log
// lines printed by other tasks can't land in the middle of it.
static void writeReply(JsonDocument &reply) {
  String json;
  serializeJson(reply, json);  // note: this replaces the String's content, it doesn't append
  String out;
  out.reserve(json.length() + 8);
  out += SERIAL_API_PREFIX;
  out += json;
  out += '\n';
  Serial.print(out);
}

static void replyError(JsonVariantConst id, const char *message) {
  JsonDocument reply;
  reply["id"] = id;
  reply["error"] = message;
  writeReply(reply);
}

static void handleRequest(const char *json, size_t len) {
  JsonDocument req;
  if (deserializeJson(req, json, len) || !req.is<JsonObject>()) {
    replyError(JsonVariantConst(), "request is not a JSON object");
    return;
  }
  JsonVariantConst id = req["id"];
  if (!req["path"].is<const char *>()) {
    replyError(id, "missing \"path\"");
    return;
  }
  String method = req["method"] | "GET";
  String path = req["path"].as<const char *>();

  String body;
  JsonVariantConst b = req["body"];
  if (b.is<const char *>()) body = b.as<const char *>();  // raw body, sent as is
  else if (!b.isNull()) serializeJson(b, body);

  JsonDocument result;
  hue_handleApi(method, path, body, result, "USB");

  JsonDocument reply;
  reply["id"] = id;
  reply["body"] = result;
  writeReply(reply);
}

static void handleLine() {
  line.trim();
  if (line.isEmpty()) return;
  if (line.startsWith(SERIAL_API_PREFIX)) {
    size_t skip = strlen(SERIAL_API_PREFIX);
    handleRequest(line.c_str() + skip, line.length() - skip);
    return;
  }
  // Someone typing in a serial monitor: point them at the protocol (rate-limited).
  if (millis() - lastHintMs > 2000) {
    lastHintMs = millis();
    Serial.println("[usb] send Hue requests as: @hue {\"id\":1,\"method\":\"GET\",\"path\":\"/api/" DEMO_USERNAME "/lights\"}");
  }
}

static void readAvailable();

// Own task, so a blocking MQTT/TLS reconnect in loop() (5-10 s when the broker is
// down) can't hold up USB requests. Only this task reads Serial.
static void serialTask(void *) {
  for (;;) {
    readAvailable();
    vTaskDelay(pdMS_TO_TICKS(2));
  }
}

void serial_api_begin() {
  line.reserve(512);
  JsonDocument ready;
  ready["event"] = "ready";
  ready["bridgeid"] = hue_bridgeId();
  ready["user"] = DEMO_USERNAME;
  writeReply(ready);
  Serial.println("[usb] Hue API on USB serial. On the computer: python3 tools/hue_usb.py serve");
  // 8 KB stack: ArduinoJson documents live on the heap, but routing builds Strings.
  xTaskCreatePinnedToCore(serialTask, "hue_usb", 8192, nullptr, 1, nullptr, ARDUINO_RUNNING_CORE);
}

static void readAvailable() {
  // Bounded per pass so a flood of input can't starve other tasks.
  for (int n = 0; n < 2048 && Serial.available() > 0; n++) {
    int c = Serial.read();
    if (c < 0) break;
    if (c == '\r') continue;
    if (c == '\n') {
      if (overflow) replyError(JsonVariantConst(), "request line too long");
      else handleLine();
      line = "";
      overflow = false;
      continue;
    }
    if (line.length() < MAX_LINE) line += (char)c;
    else overflow = true;
  }
}
