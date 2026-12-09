// lights.cpp - fades, colour maths and PWM output for the 5 demo lights.
#include "lights.h"

#include <math.h>
#include <atomic>

#include "config.h"

// ---- Static description of the hardware -------------------------------------

struct LightDef {
  const char *name;
  const char *type;
  bool isColor;
  uint8_t pins[3];  // R, G, B for colour lights; only pins[0] for white lights
};

static const LightDef DEFS[LIGHT_COUNT] = {
  {"Green LED", "Extended color light", true, {PIN_RGB1_R, PIN_RGB1_G, PIN_RGB1_B}},
  {"Blue LED", "Extended color light", true, {PIN_RGB2_R, PIN_RGB2_G, PIN_RGB2_B}},
  {"Red LED", "Dimmable light", false, {PIN_WHITE_3, 0, 0}},
  {"Yellow LED", "Dimmable light", false, {PIN_WHITE_4, 0, 0}},
  {"White LED", "Dimmable light", false, {PIN_WHITE_5, 0, 0}},
};

// ---- Runtime state ------------------------------------------------------------

// A point the fade moves between. `level` is the visible brightness on the
// Hue scale (0 = dark, 254 = full); it is 0 whenever the light is off.
struct FadePoint {
  float level;
  float hue;  // 0..65535
  float sat;  // 0..254
};

struct Light {
  HueState target;      // what the last command asked for
  FadePoint from, to;   // the fade runs from -> to
  uint32_t fadeStartMs;
  uint32_t fadeDurationMs;
  AlertMode alert;      // ALERT_NONE, ALERT_SELECT or ALERT_LSELECT
  uint32_t alertStartMs;
  float lastOutput;     // 0..1, what the LED actually shows (for the OLED)
};

static Light lights[LIGHT_COUNT];
static SemaphoreHandle_t lock;
static bool wasFading = false;
static std::atomic<bool> fadesFinishedFlag{false};  // set by the fade task, taken by the loop
static std::atomic<uint32_t> batchCount{0};          // batches applied since boot

// ---- Small helpers -----------------------------------------------------------

static float clampf(float v, float lo, float hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

// Fade progress 0..1 at time `now`.
static float fadeProgress(const Light &L, uint32_t now) {
  if (L.fadeDurationMs == 0) return 1.0f;
  uint32_t elapsed = now - L.fadeStartMs;  // unsigned maths survives millis() wrap
  if (elapsed >= L.fadeDurationMs) return 1.0f;
  return (float)elapsed / (float)L.fadeDurationMs;
}

static uint32_t fadeRemaining(const Light &L, uint32_t now) {
  uint32_t elapsed = now - L.fadeStartMs;
  return elapsed >= L.fadeDurationMs ? 0 : L.fadeDurationMs - elapsed;
}

// Where the fade is right now (linear interpolation).
static FadePoint currentPoint(const Light &L, uint32_t now) {
  float t = fadeProgress(L, now);
  FadePoint p;
  p.level = L.from.level + (L.to.level - L.from.level) * t;
  p.sat = L.from.sat + (L.to.sat - L.from.sat) * t;
  // Hue is a colour wheel: go the short way round (e.g. red 65000 -> red 500).
  float dh = L.to.hue - L.from.hue;
  if (dh > 32768.0f) dh -= 65536.0f;
  if (dh < -32768.0f) dh += 65536.0f;
  p.hue = L.from.hue + dh * t;
  if (p.hue < 0) p.hue += 65536.0f;
  if (p.hue >= 65536.0f) p.hue -= 65536.0f;
  return p;
}

// HSV -> RGB, all values 0..1. h is 0..1 around the colour wheel.
static void hsvToRgb(float h, float s, float v, float &r, float &g, float &b) {
  float h6 = h * 6.0f;
  int sector = (int)h6 % 6;
  float f = h6 - floorf(h6);
  float p = v * (1 - s);
  float q = v * (1 - s * f);
  float t = v * (1 - s * (1 - f));
  switch (sector) {
    case 0: r = v; g = t; b = p; break;
    case 1: r = q; g = v; b = p; break;
    case 2: r = p; g = v; b = t; break;
    case 3: r = p; g = q; b = v; break;
    case 4: r = t; g = p; b = v; break;
    default: r = v; g = p; b = q; break;
  }
}

// 0..1 brightness -> PWM duty with gamma correction, so dim levels look dim.
// Any non-zero value gets at least duty 1, so bri 1 is still visibly "on".
static uint32_t toDuty(float c) {
  if (c <= 0.0f) return 0;
  uint32_t duty = (uint32_t)lroundf(powf(clampf(c, 0, 1), GAMMA) * PWM_MAX);
  return duty < 1 ? 1 : duty;
}

static void writeRgbPin(uint8_t pin, float c) {
  uint32_t duty = toDuty(c);
#if RGB_COMMON_ANODE
  duty = PWM_MAX - duty;  // common anode: LOW = on, so invert
#endif
  ledcWrite(pin, duty);
}

// ---- Applying commands (caller holds the lock) --------------------------------

static void applyToLight(int index, const LightCommand &cmd, uint32_t now) {
  Light &L = lights[index];
  const LightDef &D = DEFS[index];

  // Alerts sit on top of the normal state and do not change it.
  if (cmd.alert == ALERT_NONE) {
    L.alert = ALERT_NONE;
  } else if (cmd.alert == ALERT_SELECT || cmd.alert == ALERT_LSELECT) {
    L.alert = cmd.alert;
    L.alertStartMs = now;
  }

  bool changesState = cmd.hasOn || cmd.hasBri || (D.isColor && (cmd.hasHue || cmd.hasSat));
  if (!changesState) return;

  // Start the new fade from wherever the old one is right now.
  FadePoint start = currentPoint(L, now);

  if (cmd.hasOn) L.target.on = cmd.on;
  if (cmd.hasBri) L.target.bri = cmd.bri;
  if (D.isColor) {  // white lights ignore hue and sat
    if (cmd.hasHue) L.target.hue = cmd.hue;
    if (cmd.hasSat) L.target.sat = cmd.sat;
  }

  FadePoint end;
  end.level = L.target.on ? L.target.bri : 0;
  end.hue = L.target.hue;
  end.sat = L.target.sat;

  // If the light is dark, jump straight to the new colour (no rainbow sweep).
  if (start.level < 0.5f) {
    start.hue = end.hue;
    start.sat = end.sat;
  }

  L.from = start;
  L.to = end;
  L.fadeStartMs = now;
  L.fadeDurationMs = (uint32_t)cmd.transitionDs * 100;
  if (L.fadeDurationMs == 0) L.from = end;  // instant change
}

// ---- The 10 ms update -------------------------------------------------------

static void tick() {
  uint32_t now = millis();
  bool anyFading = false;

  xSemaphoreTake(lock, portMAX_DELAY);
  for (int i = 0; i < LIGHT_COUNT; i++) {
    Light &L = lights[i];
    const LightDef &D = DEFS[i];
    if (fadeRemaining(L, now) > 0) anyFading = true;

    FadePoint p = currentPoint(L, now);
    float level = p.level;

    // Blink overlay: flip between dark and full brightness.
    if (L.alert == ALERT_SELECT || L.alert == ALERT_LSELECT) {
      uint32_t elapsed = now - L.alertStartMs;
      uint32_t duration = L.alert == ALERT_SELECT ? ALERT_SELECT_MS : ALERT_LSELECT_MS;
      if (elapsed >= duration) {
        L.alert = ALERT_NONE;  // done: back to the normal state
      } else {
        bool blinkOn = L.alert == ALERT_SELECT ||
                       (elapsed % ALERT_LSELECT_PERIOD_MS) < ALERT_LSELECT_PERIOD_MS / 2;
        if (blinkOn) level = p.level > 127 ? 0 : 254;
      }
    }

    float v = level / 254.0f;
    L.lastOutput = v;
    if (D.isColor) {
      float r, g, b;
#if SINGLE_COLOR_LEDS
      r = v;
      g = b = 0;
#else
      hsvToRgb(p.hue / 65536.0f, p.sat / 254.0f, v, r, g, b);
#endif
      writeRgbPin(D.pins[0], r);
      writeRgbPin(D.pins[1], g);
      writeRgbPin(D.pins[2], b);
    } else {
      ledcWrite(D.pins[0], toDuty(v));
    }
  }
  if (wasFading && !anyFading) fadesFinishedFlag = true;
  wasFading = anyFading;
  xSemaphoreGive(lock);
}

static void lightTask(void *) {
  TickType_t lastWake = xTaskGetTickCount();
  for (;;) {
    tick();
    vTaskDelayUntil(&lastWake, pdMS_TO_TICKS(LIGHT_TICK_MS));
  }
}

// ---- Public API ---------------------------------------------------------------

void lights_begin() {
  lock = xSemaphoreCreateMutex();

  for (int i = 0; i < LIGHT_COUNT; i++) {
    const LightDef &D = DEFS[i];
    int pinCount = D.isColor ? 3 : 1;
    for (int c = 0; c < pinCount; c++) {
      if (!ledcAttach(D.pins[c], PWM_FREQ_HZ, PWM_BITS)) {
        Serial.printf("[lights] ERROR: could not attach PWM to GPIO%d\n", D.pins[c]);
      }
    }
    // Start off, at full brightness and Hue's default warm white.
    Light &L = lights[i];
    L.target = {false, 254, 8418, 140};
    L.from = L.to = {0, 8418, 140};
    L.fadeStartMs = millis();
    L.fadeDurationMs = 0;
    L.alert = ALERT_NONE;
    L.lastOutput = 0;
  }

  // Priority 3 is above loop() (1), so fades never wait for network code.
  xTaskCreatePinnedToCore(lightTask, "lights", 4096, nullptr, 3, nullptr, 1);
  Serial.printf("[lights] %d lights ready, PWM %d Hz / %d bit, RGB %s\n", LIGHT_COUNT,
                PWM_FREQ_HZ, PWM_BITS, RGB_COMMON_ANODE ? "common ANODE" : "common cathode");
}

void lights_applyBatch(const LightOp *ops, size_t count) {
  xSemaphoreTake(lock, portMAX_DELAY);
  uint32_t now = millis();  // one timestamp, so the whole batch starts together
  for (size_t i = 0; i < count; i++) {
    if (ops[i].lightId == 0) {
      for (int j = 0; j < LIGHT_COUNT; j++) applyToLight(j, ops[i].cmd, now);
    } else if (lights_isValidId(ops[i].lightId)) {
      applyToLight(ops[i].lightId - 1, ops[i].cmd, now);
    }
  }
  batchCount++;
  xSemaphoreGive(lock);
}

uint32_t lights_batchCount() {
  return batchCount;
}

void lights_apply(uint8_t lightId, const LightCommand &cmd) {
  LightOp op{lightId, cmd};
  lights_applyBatch(&op, 1);
}

void lights_snapshot(LightSnapshot out[LIGHT_COUNT]) {
  xSemaphoreTake(lock, portMAX_DELAY);
  uint32_t now = millis();
  for (int i = 0; i < LIGHT_COUNT; i++) {
    const Light &L = lights[i];
    const LightDef &D = DEFS[i];
    LightSnapshot &s = out[i];
    FadePoint p = currentPoint(L, now);

    s.id = i + 1;
    s.name = D.name;
    s.type = D.type;
    s.isColor = D.isColor;
    s.target = L.target;
    s.fadeRemainingMs = fadeRemaining(L, now);
    s.outputLevel = L.lastOutput;

    // A light that is fading out still counts as on until it reaches 0.
    s.state.on = L.target.on || (s.fadeRemainingMs > 0 && p.level >= 0.5f);
    s.state.bri = s.state.on ? (uint8_t)clampf(lroundf(p.level), 1, 254) : L.target.bri;
    s.state.hue = (uint16_t)((uint32_t)lroundf(p.hue) % 65536);
    s.state.sat = (uint8_t)clampf(lroundf(p.sat), 0, 254);
  }
  xSemaphoreGive(lock);
}

bool lights_isValidId(int id) {
  return id >= 1 && id <= LIGHT_COUNT;
}

bool lights_takeFadesFinished() {
  return fadesFinishedFlag.exchange(false);
}
