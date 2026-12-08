// hue_rest.cpp - Hue v1 API: routing, pairing and JSON responses.
//
// hue_handleApi() is the transport-independent core. The HTTP server below and
// the USB serial API (serial_api.cpp) both call it, so they behave identically.
#include "hue_rest.h"

#include <ESPAsyncWebServer.h>
#include <Preferences.h>
#include <WiFi.h>
#include <esp_mac.h>
#include <vector>

#include "config.h"
#include "display.h"
#include "relay_mqtt.h"

static AsyncWebServer server(80);

// One request at a time: the HTTP server (async_tcp task) and the USB API (loop
// task) can both call hue_handleApi(), and they share the paired-user list.
static SemaphoreHandle_t apiLock = nullptr;

// ---- Paired usernames (stored in NVS flash so they survive a reboot) ----------

static const int MAX_USERS = 8;
static std::vector<String> users;  // guarded by apiLock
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

// ---- Bridge identity ---------------------------------------------------------------

static void readMac(uint8_t mac[6]) {
  if (esp_read_mac(mac, ESP_MAC_WIFI_STA) != ESP_OK) memset(mac, 0, 6);
}

String hue_bridgeId() {
  uint8_t m[6];
  readMac(m);
  char id[17];
  snprintf(id, sizeof(id), "%02X%02X%02XFFFE%02X%02X%02X", m[0], m[1], m[2], m[3], m[4], m[5]);
  return String(id);
}

// GET /api/config (short = true, no username) or /api/<user>/config.
static void configToJson(JsonObject out, bool full) {
  uint8_t m[6];
  readMac(m);
  char mac[18];
  snprintf(mac, sizeof(mac), "%02x:%02x:%02x:%02x:%02x:%02x", m[0], m[1], m[2], m[3], m[4], m[5]);

  out["name"] = "Daisy demo bridge";
  out["datastoreversion"] = "1";
  out["swversion"] = "1.0.0-daisy";
  out["apiversion"] = "1.16.0";
  out["mac"] = mac;
  out["bridgeid"] = hue_bridgeId();
  out["factorynew"] = false;
  out["replacesbridgeid"] = nullptr;
  out["modelid"] = "BSB002";
  out["starterkitid"] = "";
  if (!full) return;
  out["ipaddress"] = WiFi.status() == WL_CONNECTED ? WiFi.localIP().toString() : String("0.0.0.0");
  out["linkbutton"] = hue_pairingRemainingMs() > 0;
  out["daisybridgeid"] = BRIDGE_ID;  // the MQTT topic id, not part of real Hue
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

// ---- Contract shapes shared with the MQTT relay -------------------------------------

void hue_stateJson(JsonObject doc, uint32_t seq) {
  LightSnapshot snaps[LIGHT_COUNT];
  lights_snapshot(snaps);
  doc["bridgeId"] = BRIDGE_ID;
  doc["uptimeMs"] = millis();
  doc["seq"] = seq;
  JsonObject lightsObj = doc["lights"].to<JsonObject>();
  for (const LightSnapshot &s : snaps) {
    JsonObject o = lightsObj[String(s.id)].to<JsonObject>();
    o["name"] = s.name;
    o["type"] = s.type;
    JsonObject st = o["state"].to<JsonObject>();
    st["on"] = s.state.on;
    st["bri"] = s.state.bri;
    if (s.isColor) {
      st["hue"] = s.state.hue;
      st["sat"] = s.state.sat;
    }
    st["reachable"] = true;
    JsonObject tg = o["target"].to<JsonObject>();
    tg["on"] = s.target.on;
    tg["bri"] = s.target.bri;
    if (s.isColor) {
      tg["hue"] = s.target.hue;
      tg["sat"] = s.target.sat;
    }
    o["fadeRemainingMs"] = s.fadeRemainingMs;
  }
}

// "/lights/3/state" -> 3, "/groups/0/action" -> 0, anything else -> -1.
static int lightIdFromOpPath(const String &path) {
  if (path == "/groups/0/action") return 0;
  if (path.startsWith("/lights/") && path.endsWith("/state")) {
    String middle = path.substring(8, path.length() - 6);
    if (middle.length() == 0 || middle.length() > 3) return -1;
    for (char c : middle) {
      if (!isdigit((unsigned char)c)) return -1;
    }
    int id = middle.toInt();
    return lights_isValidId(id) ? id : -1;
  }
  return -1;
}

static void addOpError(JsonArray errors, const String &path, const String &description) {
  JsonObject e = errors.add<JsonObject>();
  e["path"] = path;
  e["description"] = description;
}

size_t hue_applyOps(JsonVariantConst opsVar, JsonArray errors) {
  if (!opsVar.is<JsonArrayConst>()) {
    addOpError(errors, "", "missing ops array");
    return 0;
  }
  JsonArrayConst opsArr = opsVar.as<JsonArrayConst>();
  if (opsArr.size() > HUE_MAX_OPS) {
    // Reject the whole batch rather than apply part of a scene.
    addOpError(errors, "", "too many ops in one batch (max 16)");
    return 0;
  }
  LightOp ops[HUE_MAX_OPS];
  size_t count = 0;
  for (JsonVariantConst op : opsArr) {
    String path = op["path"] | "";
    int id = lightIdFromOpPath(path);
    if (id < 0) {
      addOpError(errors, path, "unsupported path (use /lights/<1-5>/state or /groups/0/action)");
      continue;
    }
    JsonDocument resultsDoc;
    JsonArray results = resultsDoc.to<JsonArray>();
    LightCommand lc;
    bool ok = hue_parseStateBody(op["body"], path, lc, results);
    for (JsonObject r : results) {
      if (r["error"].is<JsonObject>()) addOpError(errors, path, r["error"]["description"].as<String>());
    }
    if (ok) ops[count++] = {(uint8_t)id, lc};
  }
  lights_applyBatch(ops, count);  // every fade in the batch starts together
  return count;
}

// ---- Request handlers (all called with apiLock held) -------------------------------

static void setError(JsonDocument &out, int type, const String &address, const String &description) {
  hue_addError(out.to<JsonArray>(), type, address, description);
}

static void handlePair(const String &rawBody, JsonDocument &out, const char *source) {
  JsonDocument body;
  if (deserializeJson(body, rawBody) || !body.is<JsonObject>()) {
    setError(out, 2, "", "body contains invalid JSON");
    return;
  }
  if (!body["devicetype"].is<const char *>()) {
    setError(out, 5, "", "invalid/missing parameters in body");
    return;
  }
  if (hue_pairingRemainingMs() == 0) {
    setError(out, 101, "", "link button not pressed");
    Serial.printf("[%s] pairing refused: press the link button first\n", source);
    return;
  }
  String username = newUsername();
  if (users.size() >= (size_t)MAX_USERS) users.erase(users.begin());  // forget the oldest
  users.push_back(username);
  saveUsers();
  Serial.printf("[%s] paired \"%s\" -> username %s\n", source,
                body["devicetype"].as<const char *>(), username.c_str());
  display_setLastCommand("Paired new app");

  out.add<JsonObject>()["success"]["username"] = username;
}

static void handleLightsGet(JsonDocument &out, int onlyId) {
  LightSnapshot snaps[LIGHT_COUNT];
  lights_snapshot(snaps);
  if (onlyId > 0) {
    lightToJson(snaps[onlyId - 1], out.to<JsonObject>());
  } else {
    JsonObject all = out.to<JsonObject>();
    for (const LightSnapshot &s : snaps) lightToJson(s, all[String(s.id)].to<JsonObject>());
  }
}

// PUT /lights/<id>/state (lightId 1..5) or /groups/0/action (lightId 0).
static void handleStatePut(const String &rawBody, uint8_t lightId, const String &address,
                           JsonDocument &out, const char *source) {
  JsonDocument body;
  DeserializationError err = deserializeJson(body, rawBody);
  JsonArray results = out.to<JsonArray>();
  if (err) {
    hue_addError(results, 2, "", "body contains invalid JSON");
  } else {
    LightCommand cmd;
    if (hue_parseStateBody(body.as<JsonVariantConst>(), address, cmd, results)) {
      lights_apply(lightId, cmd);
      relay_requestStatePublish();  // API changes also go out on MQTT
      if (lightId == 0) display_setLastCommand("%s all lights", source);
      else display_setLastCommand("%s light %d", source, lightId);
    }
  }
  Serial.printf("[%s] PUT %s -> %u result(s)\n", source, address.c_str(), (unsigned)results.size());
}

// PUT /config: only "linkbutton" can be changed (a virtual link-button press).
// Only over USB: on Wi-Fi anyone on the network knows DEMO_USERNAME, and pairing
// there must still need someone to press the real button.
static void handleConfigPut(const String &rawBody, JsonDocument &out, const char *source) {
  bool viaUsb = strcmp(source, "USB") == 0;
  JsonDocument body;
  if (deserializeJson(body, rawBody) || !body.is<JsonObject>()) {
    setError(out, 2, "", "body contains invalid JSON");
    return;
  }
  JsonArray results = out.to<JsonArray>();
  if (body.as<JsonObject>().size() == 0) {
    hue_addError(results, 5, "/config", "invalid/missing parameters in body");
    return;
  }
  for (JsonPair kv : body.as<JsonObject>()) {
    String key = kv.key().c_str();
    String fieldAddress = "/config/" + key;
    if (key != "linkbutton" || !viaUsb) {
      String why = key == "linkbutton" ? ", is only modifiable over USB (press the link button)"
                                       : ", is not modifiable";
      hue_addError(results, 8, fieldAddress, "parameter, " + key + why);
      continue;
    }
    if (!kv.value().is<bool>()) {
      addInvalidValue(results, fieldAddress, key.c_str(), kv.value());
      continue;
    }
    bool press = kv.value().as<bool>();
    if (press) {
      hue_openPairingWindow();
      Serial.printf("[%s] virtual link button: pairing open for 30 s (POST /api now)\n", source);
    } else {
      pairingOpen = false;
    }
    results.add<JsonObject>()["success"][fieldAddress] = press;
  }
}

// PUT /daisy/batch: {"ops":[...]} -> {"ok":bool,"applied":n,"errors":[...]}
static void handleBatchPut(const String &rawBody, JsonDocument &out, const char *source) {
  JsonDocument body;
  JsonObject reply = out.to<JsonObject>();
  JsonArray errors = reply["errors"].to<JsonArray>();
  size_t applied = 0;
  DeserializationError err = deserializeJson(body, rawBody);
  if (err) addOpError(errors, "", String("invalid JSON: ") + err.c_str());
  else applied = hue_applyOps(body["ops"], errors);
  reply["ok"] = errors.size() == 0;
  reply["applied"] = applied;
  if (applied) relay_requestStatePublish();
  display_setLastCommand("%s %u op%s%s", source, (unsigned)applied, applied == 1 ? "" : "s",
                         errors.size() ? " (err)" : "");
  Serial.printf("[%s] batch: applied %u op(s), %u error(s)\n", source, (unsigned)applied,
                (unsigned)errors.size());
}

// Splits "/api/user/lights/1/state" into {"api","user","lights","1","state"}.
// A query string ("?x=1") is ignored.
static std::vector<String> splitPath(const String &url) {
  String path = url;
  int q = path.indexOf('?');
  if (q >= 0) path = path.substring(0, q);
  std::vector<String> parts;
  int start = 0;
  while (start <= (int)path.length()) {
    int slash = path.indexOf('/', start);
    if (slash < 0) slash = path.length();
    if (slash > start) parts.push_back(path.substring(start, slash));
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

static void route(const String &method, const String &url, const String &body, JsonDocument &out,
                  const char *source) {
  std::vector<String> p = splitPath(url);
  if (p.empty() || p[0] != "api") {
    setError(out, 3, url, "resource, " + url + ", not available");
    return;
  }

  // POST /api (pairing)
  if (p.size() == 1) {
    if (method == "POST") handlePair(body, out, source);
    else setError(out, 4, "/", "method, " + method + ", not available for resource, /");
    return;
  }

  // GET /api/config: short config, no username needed (used for discovery).
  if (p.size() == 2 && p[1] == "config") {
    if (method == "GET") configToJson(out.to<JsonObject>(), false);
    else setError(out, 4, "/config", "method, " + method + ", not available for resource, /config");
    return;
  }

  // Everything else is /api/<username>/...
  String resource;
  for (size_t i = 2; i < p.size(); i++) resource += "/" + p[i];
  if (resource.isEmpty()) resource = "/";
  if (!isAuthorized(p[1])) {
    setError(out, 1, resource, "unauthorized user");
    return;
  }

  String wrongMethod = "method, " + method + ", not available for resource, " + resource;

  if (p.size() == 3 && p[2] == "config") {
    if (method == "GET") configToJson(out.to<JsonObject>(), true);
    else if (method == "PUT") handleConfigPut(body, out, source);
    else setError(out, 4, resource, wrongMethod);
    return;
  }

  // Daisy extensions: the MQTT contract's shapes over HTTP/USB (not part of real Hue).
  if (p.size() == 4 && p[2] == "daisy" && p[3] == "state") {
    if (method == "GET") hue_stateJson(out.to<JsonObject>(), lights_batchCount());
    else setError(out, 4, resource, wrongMethod);
    return;
  }
  if (p.size() == 4 && p[2] == "daisy" && p[3] == "batch") {
    if (method == "PUT" || method == "POST") handleBatchPut(body, out, source);
    else setError(out, 4, resource, wrongMethod);
    return;
  }

  if (p.size() >= 3 && p[2] == "lights") {
    if (p.size() == 3) {  // /lights
      if (method == "GET") handleLightsGet(out, 0);
      else setError(out, 4, resource, wrongMethod);
      return;
    }
    int id = parseLightId(p[3]);
    if (!lights_isValidId(id)) {
      setError(out, 3, "/lights/" + p[3], "resource, /lights/" + p[3] + ", not available");
      return;
    }
    if (p.size() == 4) {  // /lights/<id>
      if (method == "GET") handleLightsGet(out, id);
      else setError(out, 4, resource, wrongMethod);
      return;
    }
    if (p.size() == 5 && p[4] == "state") {  // /lights/<id>/state
      if (method == "PUT") handleStatePut(body, id, resource, out, source);
      else setError(out, 4, resource, wrongMethod);
      return;
    }
  }

  if (p.size() == 5 && p[2] == "groups" && p[3] == "0" && p[4] == "action") {
    if (method == "PUT") handleStatePut(body, 0, resource, out, source);
    else setError(out, 4, resource, wrongMethod);
    return;
  }

  setError(out, 3, resource, "resource, " + resource + ", not available");
}

void hue_handleApi(const String &method, const String &url, const String &body, JsonDocument &out,
                   const char *source) {
  String m = method;
  m.toUpperCase();
  if (apiLock) xSemaphoreTake(apiLock, portMAX_DELAY);
  route(m, url, body, out, source);
  if (apiLock) xSemaphoreGive(apiLock);
}

// ---- HTTP transport -----------------------------------------------------------

static const size_t MAX_BODY = 4096;

static void sendJson(AsyncWebServerRequest *req, JsonDocument &doc) {
  String out;
  serializeJson(doc, out);
  req->send(200, "application/json", out);  // Hue always answers 200, errors included
}

// The raw request body. curl -d sends it as a form post, which the library
// stores as a parameter called "body" instead of passing it to handleBody().
static String requestBody(AsyncWebServerRequest *req) {
  if (req->_tempObject) return String((const char *)req->_tempObject);
  if (req->hasParam("body", true)) return req->getParam("body", true)->value();
  return String();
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

static void httpRoute(AsyncWebServerRequest *req) {
  if (req->method() == HTTP_OPTIONS) {  // CORS preflight: the default headers do the work
    req->send(204);
    return;
  }
  String url = req->url();
  if (url == "/" || url.isEmpty()) {
    handleRoot(req);
    return;
  }
  if (!url.startsWith("/api")) {
    req->send(404, "text/plain", "Not found. The Hue API lives under /api\n");
    return;
  }
  JsonDocument out;
  hue_handleApi(req->methodToString(), url, requestBody(req), out, "REST");
  sendJson(req, out);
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

  void handleRequest(AsyncWebServerRequest *req) override { httpRoute(req); }
};

void hue_rest_begin() {
  apiLock = xSemaphoreCreateMutex();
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
  Serial.printf("[rest] Hue API on port 80, demo user \"%s\", %d paired user(s), bridge id %s\n",
                DEMO_USERNAME, (int)userCount, hue_bridgeId().c_str());
}
