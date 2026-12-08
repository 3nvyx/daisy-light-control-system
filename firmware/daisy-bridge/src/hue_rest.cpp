// hue_rest.cpp - local Hue v1 REST API: routing, pairing and JSON responses.
#include "hue_rest.h"

#include <ESPAsyncWebServer.h>
#include <Preferences.h>
#include <WiFi.h>
#include <vector>

#include "config.h"
#include "display.h"
#include "relay_mqtt.h"

static AsyncWebServer server(80);

// ---- Paired usernames (stored in NVS flash so they survive a reboot) ----------

static const int MAX_USERS = 8;
static std::vector<String> users;  // only touched from the web server task
static volatile int userCount = 0;
static volatile uint32_t pairingUntilMs = 0;
static volatile bool pairingOpen = false;

static void loadUsers() {
  Preferences prefs;
  prefs.begin("hue", true);
  String all = prefs.getString("users", "");
  prefs.end();
  users.clear();
  int start = 0;
  while (start < (int)all.length()) {
    int comma = all.indexOf(',', start);
    if (comma < 0) comma = all.length();
    if (comma > start) users.push_back(all.substring(start, comma));
    start = comma + 1;
  }
  userCount = users.size();
}

static void saveUsers() {
  String all;
  for (size_t i = 0; i < users.size(); i++) {
    if (i) all += ',';
    all += users[i];
  }
  Preferences prefs;
  prefs.begin("hue", false);
  prefs.putString("users", all);
  prefs.end();
  userCount = users.size();
}

static bool isAuthorized(const String &username) {
  if (username == DEMO_USERNAME) return true;
  for (const String &u : users) {
    if (u == username) return true;
  }
  return false;
}

static String newUsername() {
  // 40 random hex characters, like a real Hue bridge.
  char buf[41];
  for (int i = 0; i < 40; i += 8) snprintf(buf + i, 9, "%08lx", (unsigned long)esp_random());
  return String(buf);
}

void hue_openPairingWindow() {
  pairingUntilMs = millis() + PAIRING_WINDOW_MS;
  pairingOpen = true;
}

uint32_t hue_pairingRemainingMs() {
  if (!pairingOpen) return 0;
  int32_t left = (int32_t)(pairingUntilMs - millis());
  if (left <= 0) {
    pairingOpen = false;
    return 0;
  }
  return left;
}

int hue_pairedUserCount() {
  return userCount;
}

// ---- Hue body parsing (shared with the MQTT relay) ---------------------------

void hue_addError(JsonArray results, int type, const String &address, const String &description) {
  JsonObject err = results.add<JsonObject>()["error"].to<JsonObject>();
  err["type"] = type;
  err["address"] = address;
  err["description"] = description;
}

static bool isNumber(JsonVariantConst v) {
  return v.is<long>() || v.is<double>();
}

// Reads a number, rounds it and clamps it into [lo, hi].
static long readClamped(JsonVariantConst v, long lo, long hi) {
  long n = lround(v.as<double>());
  return n < lo ? lo : (n > hi ? hi : n);
}

static void addInvalidValue(JsonArray results, const String &fieldAddress, const char *key,
                            JsonVariantConst value) {
  String shown;
  serializeJson(value, shown);
  hue_addError(results, 7, fieldAddress,
               "invalid value, " + shown + ", for parameter, " + String(key));
}

bool hue_parseStateBody(JsonVariantConst body, const String &address, LightCommand &cmd,
                        JsonArray results) {
  if (!body.is<JsonObjectConst>()) {
    hue_addError(results, 2, "", "body contains invalid JSON");
    return false;
  }
  JsonObjectConst obj = body.as<JsonObjectConst>();
  if (obj.size() == 0) {
    hue_addError(results, 5, address, "invalid/missing parameters in body");
    return false;
  }

  cmd = LightCommand();
  cmd.transitionDs = DEFAULT_TRANSITION_DS;
  bool anyValid = false;

  for (JsonPairConst kv : obj) {
    const char *key = kv.key().c_str();
    JsonVariantConst v = kv.value();
    String fieldAddress = address + "/" + key;

    if (strcmp(key, "on") == 0) {
      if (!v.is<bool>()) { addInvalidValue(results, fieldAddress, key, v); continue; }
      cmd.hasOn = true;
      cmd.on = v.as<bool>();
      results.add<JsonObject>()["success"][fieldAddress] = cmd.on;
    } else if (strcmp(key, "bri") == 0) {
      if (!isNumber(v)) { addInvalidValue(results, fieldAddress, key, v); continue; }
      cmd.hasBri = true;
      cmd.bri = readClamped(v, 1, 254);
      results.add<JsonObject>()["success"][fieldAddress] = cmd.bri;
    } else if (strcmp(key, "hue") == 0) {
      if (!isNumber(v)) { addInvalidValue(results, fieldAddress, key, v); continue; }
      cmd.hasHue = true;
      cmd.hue = readClamped(v, 0, 65535);
      results.add<JsonObject>()["success"][fieldAddress] = cmd.hue;
    } else if (strcmp(key, "sat") == 0) {
      if (!isNumber(v)) { addInvalidValue(results, fieldAddress, key, v); continue; }
      cmd.hasSat = true;
      cmd.sat = readClamped(v, 0, 254);
      results.add<JsonObject>()["success"][fieldAddress] = cmd.sat;
    } else if (strcmp(key, "transitiontime") == 0) {
      if (!isNumber(v)) { addInvalidValue(results, fieldAddress, key, v); continue; }
      cmd.transitionDs = readClamped(v, 0, MAX_TRANSITION_DS);
      results.add<JsonObject>()["success"][fieldAddress] = cmd.transitionDs;
    } else if (strcmp(key, "alert") == 0) {
      const char *s = v.is<const char *>() ? v.as<const char *>() : "";
      if (strcmp(s, "none") == 0) cmd.alert = ALERT_NONE;
      else if (strcmp(s, "select") == 0) cmd.alert = ALERT_SELECT;
      else if (strcmp(s, "lselect") == 0) cmd.alert = ALERT_LSELECT;
      else { addInvalidValue(results, fieldAddress, key, v); continue; }
      results.add<JsonObject>()["success"][fieldAddress] = s;
    } else {
      hue_addError(results, 6, fieldAddress, "parameter, " + String(key) + ", not available");
      continue;
    }
    anyValid = true;
  }
  return anyValid;
}

// ---- JSON for GET ---------------------------------------------------------------

static void lightToJson(const LightSnapshot &s, JsonObject out) {
  JsonObject st = out["state"].to<JsonObject>();
  st["on"] = s.state.on;
  st["bri"] = s.state.bri;
  if (s.isColor) {
    st["hue"] = s.state.hue;
    st["sat"] = s.state.sat;
    st["colormode"] = "hs";
  }
  st["alert"] = "none";
  st["reachable"] = true;
  out["type"] = s.type;
  out["name"] = s.name;
  out["modelid"] = s.isColor ? "DAISY-RGB" : "DAISY-WHITE";
  out["manufacturername"] = "Daisy demo";
  char uid[32];
  snprintf(uid, sizeof(uid), "da:15:00:00:00:00:00:%02x-0b", s.id);
  out["uniqueid"] = uid;
}

// ---- HTTP plumbing --------------------------------------------------------------

static const size_t MAX_BODY = 4096;

static void sendJson(AsyncWebServerRequest *req, JsonDocument &doc) {
  String out;
  serializeJson(doc, out);
  req->send(200, "application/json", out);  // Hue always answers 200, errors included
}

static void sendError(AsyncWebServerRequest *req, int type, const String &address,
                      const String &description) {
  JsonDocument doc;
  hue_addError(doc.to<JsonArray>(), type, address, description);
  sendJson(req, doc);
}

// The raw request body. curl -d sends it as a form post, which the library
// stores as a parameter called "body" instead of passing it to handleBody().
static String requestBody(AsyncWebServerRequest *req) {
  if (req->_tempObject) return String((const char *)req->_tempObject);
  if (req->hasParam("body", true)) return req->getParam("body", true)->value();
  return String();
}

// Splits "/api/user/lights/1/state" into {"api","user","lights","1","state"}.
static std::vector<String> splitPath(const String &url) {
  std::vector<String> parts;
  int start = 0;
  while (start <= (int)url.length()) {
    int slash = url.indexOf('/', start);
    if (slash < 0) slash = url.length();
    if (slash > start) parts.push_back(url.substring(start, slash));
    start = slash + 1;
  }
  return parts;
}

static int parseLightId(const String &s) {
  if (s.length() == 0 || s.length() > 3) return -1;
  for (char c : s) {
    if (!isdigit((unsigned char)c)) return -1;
  }
  return s.toInt();
}

static void handlePair(AsyncWebServerRequest *req) {
  JsonDocument body;
  if (deserializeJson(body, requestBody(req)) || !body.is<JsonObject>()) {
    sendError(req, 2, "", "body contains invalid JSON");
    return;
  }
  if (!body["devicetype"].is<const char *>()) {
    sendError(req, 5, "", "invalid/missing parameters in body");
    return;
  }
  if (hue_pairingRemainingMs() == 0) {
    sendError(req, 101, "", "link button not pressed");
    Serial.println("[rest] pairing refused: press the link button first");
    return;
  }
  String username = newUsername();
  if (users.size() >= (size_t)MAX_USERS) users.erase(users.begin());  // forget the oldest
  users.push_back(username);
  saveUsers();
  Serial.printf("[rest] paired \"%s\" -> username %s\n", body["devicetype"].as<const char *>(),
                username.c_str());
  display_setLastCommand("Paired new app");

  JsonDocument doc;
  doc.add<JsonObject>()["success"]["username"] = username;
  sendJson(req, doc);
}

static void handleLightsGet(AsyncWebServerRequest *req, int onlyId) {
  LightSnapshot snaps[LIGHT_COUNT];
  lights_snapshot(snaps);
  JsonDocument doc;
  if (onlyId > 0) {
    lightToJson(snaps[onlyId - 1], doc.to<JsonObject>());
  } else {
    for (const LightSnapshot &s : snaps) lightToJson(s, doc[String(s.id)].to<JsonObject>());
  }
  sendJson(req, doc);
}

// PUT /lights/<id>/state (lightId 1..5) or /groups/0/action (lightId 0).
static void handleStatePut(AsyncWebServerRequest *req, uint8_t lightId, const String &address) {
  JsonDocument body;
  DeserializationError err = deserializeJson(body, requestBody(req));
  JsonDocument doc;
  JsonArray results = doc.to<JsonArray>();
  if (err) {
    hue_addError(results, 2, "", "body contains invalid JSON");
  } else {
    LightCommand cmd;
    if (hue_parseStateBody(body.as<JsonVariantConst>(), address, cmd, results)) {
      lights_apply(lightId, cmd);
      relay_requestStatePublish();  // REST changes also go out on MQTT
      if (lightId == 0) display_setLastCommand("REST all lights");
      else display_setLastCommand("REST light %d", lightId);
    }
  }
  Serial.printf("[rest] PUT %s -> %u result(s)\n", address.c_str(), (unsigned)results.size());
  sendJson(req, doc);
}

static void handleRoot(AsyncWebServerRequest *req) {
  String ip = WiFi.localIP().toString();
  String text = "Daisy demo bridge (" BRIDGE_ID ")\n\n"
                "Hue v1 API, try:\n"
                "  curl http://" + ip + "/api/" DEMO_USERNAME "/lights\n"
                "  curl -X PUT -d '{\"on\":true,\"bri\":254}' http://" + ip +
                "/api/" DEMO_USERNAME "/lights/1/state\n";
  req->send(200, "text/plain", text);
}

static void route(AsyncWebServerRequest *req) {
  WebRequestMethodComposite method = req->method();
  if (method == HTTP_OPTIONS) {  // CORS preflight: the default headers do the work
    req->send(204);
    return;
  }

  std::vector<String> p = splitPath(req->url());
  if (p.empty()) {
    handleRoot(req);
    return;
  }
  if (p[0] != "api") {
    req->send(404, "text/plain", "Not found. The Hue API lives under /api\n");
    return;
  }

  // POST /api  (pairing)
  if (p.size() == 1) {
    if (method == HTTP_POST) handlePair(req);
    else sendError(req, 4, "/", "method, " + String(req->methodToString()) + ", not available for resource, /");
    return;
  }

  // Everything else is /api/<username>/...
  String resource;
  for (size_t i = 2; i < p.size(); i++) resource += "/" + p[i];
  if (resource.isEmpty()) resource = "/";
  if (!isAuthorized(p[1])) {
    sendError(req, 1, resource, "unauthorized user");
    return;
  }

  String wrongMethod = "method, " + String(req->methodToString()) + ", not available for resource, " + resource;

  if (p.size() >= 3 && p[2] == "lights") {
    if (p.size() == 3) {  // /lights
      if (method == HTTP_GET) handleLightsGet(req, 0);
      else sendError(req, 4, resource, wrongMethod);
      return;
    }
    int id = parseLightId(p[3]);
    if (!lights_isValidId(id)) {
      sendError(req, 3, "/lights/" + p[3], "resource, /lights/" + p[3] + ", not available");
      return;
    }
    if (p.size() == 4) {  // /lights/<id>
      if (method == HTTP_GET) handleLightsGet(req, id);
      else sendError(req, 4, resource, wrongMethod);
      return;
    }
    if (p.size() == 5 && p[4] == "state") {  // /lights/<id>/state
      if (method == HTTP_PUT) handleStatePut(req, id, resource);
      else sendError(req, 4, resource, wrongMethod);
      return;
    }
  }

  if (p.size() == 5 && p[2] == "groups" && p[3] == "0" && p[4] == "action") {
    if (method == HTTP_PUT) handleStatePut(req, 0, resource);
    else sendError(req, 4, resource, wrongMethod);
    return;
  }

  sendError(req, 3, resource, "resource, " + resource + ", not available");
}

// One handler for every URL. It collects the body, then routes the request.
class HueApiHandler : public AsyncWebHandler {
 public:
  bool canHandle(AsyncWebServerRequest *) const override { return true; }
  bool isRequestHandlerTrivial() const override { return false; }

  void handleBody(AsyncWebServerRequest *req, uint8_t *data, size_t len, size_t index,
                  size_t total) override {
    if (total > MAX_BODY) return;  // too big: ignored, parsing will report invalid JSON
    if (index == 0) {
      req->_tempObject = malloc(total + 1);  // freed by the library with free()
      if (req->_tempObject) ((char *)req->_tempObject)[0] = '\0';
    }
    char *buf = (char *)req->_tempObject;
    if (!buf || index + len > total) return;
    memcpy(buf + index, data, len);
    buf[index + len] = '\0';
  }

  void handleRequest(AsyncWebServerRequest *req) override { route(req); }
};

void hue_rest_begin() {
  loadUsers();

  // CORS: let any web page call the bridge, including from a public site to this
  // private address (Chrome's Private Network Access preflight).
  DefaultHeaders::Instance().addHeader("Access-Control-Allow-Origin", "*");
  DefaultHeaders::Instance().addHeader("Access-Control-Allow-Methods", "GET, POST, PUT, OPTIONS");
  DefaultHeaders::Instance().addHeader("Access-Control-Allow-Headers", "Content-Type");
  DefaultHeaders::Instance().addHeader("Access-Control-Allow-Private-Network", "true");
  DefaultHeaders::Instance().addHeader("Access-Control-Max-Age", "600");

  server.addHandler(new HueApiHandler());
  server.begin();
  Serial.printf("[rest] Hue API on port 80, demo user \"%s\", %d paired user(s)\n", DEMO_USERNAME,
                (int)userCount);
}
