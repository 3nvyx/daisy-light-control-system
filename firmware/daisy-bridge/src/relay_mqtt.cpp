// relay_mqtt.cpp - MQTT over TLS to the cloud broker.
#include "relay_mqtt.h"

#include <ArduinoJson.h>
#include <PubSubClient.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <atomic>
#include <time.h>

#include "certs.h"
#include "config.h"
#include "display.h"
#include "hue_rest.h"
#include "lights.h"

static WiFiClientSecure tlsClient;
static PubSubClient mqtt(tlsClient);

static String topicCmd, topicState, topicStatus, topicAck;
static String clientId;
static bool configured = false;

static std::atomic<bool> publishRequested{false};
static String pendingAck;  // filled in the message callback, sent right after
static uint32_t seq = 0;
static uint32_t lastStatePublishMs = 0;
static uint32_t lastAttemptMs = 0;
static uint32_t backoffMs = MQTT_BACKOFF_MIN_MS;
static bool attemptedOnce = false;

// ---- state payload ----------------------------------------------------------------

static void publishState() {
  JsonDocument doc;
  hue_stateJson(doc.to<JsonObject>(), ++seq);

  static char buf[MQTT_BUFFER_SIZE - 128];
  size_t len = serializeJson(doc, buf, sizeof(buf));
  if (!mqtt.publish(topicState.c_str(), (const uint8_t *)buf, len, MQTT_QOS1, true)) {
    Serial.println("[mqtt] state publish failed");
  }
  lastStatePublishMs = millis();
}

// ---- cmd handling -------------------------------------------------------------------

static void handleCommand(const uint8_t *payload, size_t len) {
  JsonDocument cmd;
  // Passing a const pointer makes ArduinoJson copy the strings, so the MQTT
  // buffer can be reused for the ack/state publish afterwards.
  DeserializationError err = deserializeJson(cmd, (const char *)payload, len);

  JsonDocument ack;
  ack["id"] = cmd["id"];
  JsonArray errors = ack["errors"].to<JsonArray>();

  size_t opCount = 0;
  if (err) {
    JsonObject e = errors.add<JsonObject>();
    e["path"] = "";
    e["description"] = String("invalid JSON: ") + err.c_str();
  } else {
    opCount = hue_applyOps(cmd["ops"], errors);  // every fade in the batch starts together
  }
  ack["ok"] = errors.size() == 0;

  pendingAck = "";
  serializeJson(ack, pendingAck);
  publishRequested = true;
  display_setLastCommand("MQTT %u op%s%s", (unsigned)opCount, opCount == 1 ? "" : "s",
                         errors.size() ? " (err)" : "");
  Serial.printf("[mqtt] cmd %s: applied %u op(s), %u error(s)\n", cmd["id"] | "(no id)",
                (unsigned)opCount, (unsigned)errors.size());
}

static void onMessage(char *topic, uint8_t *payload, size_t len) {
  if (topicCmd == topic) handleCommand(payload, len);
}

// ---- connection -----------------------------------------------------------------

static bool connectNow() {
  Serial.printf("[mqtt] connecting to %s:%d as %s ...\n", MQTT_HOST, MQTT_PORT, clientId.c_str());
  uint32_t t0 = millis();

  // Last Will: if we drop off, the broker publishes retained "offline" for us.
  bool ok = mqtt.connect(clientId.c_str(), MQTT_USERNAME, MQTT_PASSWORD, topicStatus.c_str(),
                         MQTT_QOS1, true, "offline", true);
  if (!ok) {
    char tlsErr[100] = "";
    tlsClient.lastError(tlsErr, sizeof(tlsErr));
    Serial.printf("[mqtt] connect failed (state %d) after %lu ms. TLS: %s\n", mqtt.state(),
                  (unsigned long)(millis() - t0), tlsErr[0] ? tlsErr : "-");
    if (mqtt.state() == MQTT_CONNECT_BAD_CREDENTIALS || mqtt.state() == MQTT_CONNECT_UNAUTHORIZED)
      Serial.println("[mqtt] hint: check MQTT_USERNAME / MQTT_PASSWORD (the device credential)");
    return false;
  }

  Serial.printf("[mqtt] connected in %lu ms\n", (unsigned long)(millis() - t0));
  mqtt.publish(topicStatus.c_str(), (const uint8_t *)"online", 6, MQTT_QOS1, true);
  mqtt.subscribe(topicCmd.c_str(), MQTT_QOS1);
  publishState();
  return true;
}

void relay_begin() {
  String base = String("daisy/") + BRIDGE_ID + "/";
  topicCmd = base + "cmd";
  topicState = base + "state";
  topicStatus = base + "status";
  topicAck = base + "ack";
  clientId = String("daisy-bridge-") + BRIDGE_ID;

  String host = MQTT_HOST;
  configured = host.length() > 0 && host.indexOf('<') < 0;
  if (!configured) {
    Serial.println("[mqtt] MQTT_HOST not set in secrets.h: cloud relay disabled (local REST still works)");
    return;
  }

#if defined(MQTT_INSECURE) && MQTT_INSECURE
  Serial.println("[mqtt] WARNING: MQTT_INSECURE is on - the broker certificate is NOT checked");
  tlsClient.setInsecure();
#elif MQTT_CA == MQTT_CA_CUSTOM
  tlsClient.setCACert(MQTT_CA_PEM);
  Serial.println("[mqtt] TLS CA: custom MQTT_CA_PEM from secrets.h");
#elif MQTT_CA == MQTT_CA_ISRG_X1
  tlsClient.setCACert(ISRG_ROOT_X1);
  Serial.println("[mqtt] TLS CA: ISRG Root X1");
#else
  tlsClient.setCACert(DIGICERT_GLOBAL_ROOT_G2);
  Serial.println("[mqtt] TLS CA: DigiCert Global Root G2");
#endif
  tlsClient.setHandshakeTimeout(10);  // seconds

  // setServer() takes the host NAME, so TLS sends SNI (EMQX requires it).
  mqtt.setServer(MQTT_HOST, MQTT_PORT);
  mqtt.setCallback(onMessage);
  mqtt.setBufferSize(MQTT_BUFFER_SIZE);
  mqtt.setKeepAlive(15);
  mqtt.setSocketTimeout(5);
  Serial.printf("[mqtt] topics daisy/%s/{cmd,state,status,ack}\n", BRIDGE_ID);
}

// TLS checks certificate dates, so give NTP (started in main.cpp) a few seconds
// to set the clock before the first attempt.
static bool clockReady(uint32_t wifiUpForMs) {
  return time(nullptr) > 1700000000 || wifiUpForMs > 5000;
}

void relay_loop() {
  static uint32_t wifiUpSinceMs = 0;
  if (!configured) return;
  if (WiFi.status() != WL_CONNECTED) {
    wifiUpSinceMs = 0;
    attemptedOnce = false;  // Wi-Fi is back: try the broker at once, not after the old backoff
    backoffMs = MQTT_BACKOFF_MIN_MS;
    return;
  }
  uint32_t now = millis();
  if (wifiUpSinceMs == 0) wifiUpSinceMs = now;

  if (!mqtt.connected()) {
    if (!clockReady(now - wifiUpSinceMs)) return;
    if (attemptedOnce && now - lastAttemptMs < backoffMs) return;
    attemptedOnce = true;
    lastAttemptMs = now;
    if (connectNow()) {
      backoffMs = MQTT_BACKOFF_MIN_MS;
    } else {
      backoffMs = min<uint32_t>(backoffMs * 2, MQTT_BACKOFF_MAX_MS);
      Serial.printf("[mqtt] retrying in %lu s\n", (unsigned long)(backoffMs / 1000));
    }
    lastAttemptMs = millis();
    return;
  }

  mqtt.loop();  // receives cmd messages -> handleCommand()

  if (pendingAck.length()) {
    mqtt.publish(topicAck.c_str(), (const uint8_t *)pendingAck.c_str(), pendingAck.length(),
                 MQTT_QOS0, false);
    pendingAck = "";
  }
  if (lights_takeFadesFinished()) publishRequested = true;
  if (publishRequested.exchange(false) || now - lastStatePublishMs >= STATE_HEARTBEAT_MS) {
    publishState();
  }
}

void relay_requestStatePublish() {
  publishRequested = true;
}

bool relay_isConnected() {
  return configured && WiFi.status() == WL_CONNECTED && mqtt.connected();
}

const char *relay_statusText() {
  if (!configured) return "not configured";
  if (WiFi.status() != WL_CONNECTED) return "no WiFi";
  if (mqtt.connected()) return "ok";
  return attemptedOnce ? "offline, retry" : "connecting";
}
