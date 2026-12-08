// Run: npm test   (node --test via tsx)
import assert from "node:assert/strict";
import { test } from "node:test";
import { lightAt } from "./bridge/fade";
import { hexToHueSat, pctToBri, secondsToTransitionTime } from "./hue";
import { buildAllOffOps, buildAllOnOps, buildSceneOps, resolveSceneLoads, type SceneLoadRow } from "./scene";
import { formatTransition, stepDown, stepUp } from "./transition";

test("hex → hue/sat", () => {
  assert.deepEqual(hexToHueSat("#FF0000"), { hue: 0, sat: 254 });
  assert.deepEqual(hexToHueSat("#00FF00"), { hue: 21845, sat: 254 });
  assert.deepEqual(hexToHueSat("#0000ff"), { hue: 43690, sat: 254 });
  assert.deepEqual(hexToHueSat("#FFFFFF"), { hue: 0, sat: 0 });
  assert.deepEqual(hexToHueSat("#F59E0B"), { hue: 6862, sat: 243 });
});

test("brightness % → bri, seconds → transitiontime", () => {
  assert.equal(pctToBri(100), 254);
  assert.equal(pctToBri(60), 152);
  assert.equal(pctToBri(1), 3);
  assert.equal(pctToBri(0), 1);
  assert.equal(secondsToTransitionTime(2), 20);
  assert.equal(secondsToTransitionTime(600), 6000);
  assert.equal(secondsToTransitionTime(9999), 6000);
});

const row = (id: string, p: Partial<SceneLoadRow> = {}): SceneLoadRow => ({
  hueDeviceId: id, isOn: true, color: null, brightness: null, groupColor: null, groupBrightness: null, ...p,
});

test("scene resolution: own value, group inheritance, defaults, off", () => {
  const r = resolveSceneLoads([
    row("1", { groupColor: "#FFB46B", groupBrightness: 80 }), // inherits both
    row("3", { groupColor: "#FFB46B", groupBrightness: 80, brightness: 40 }), // overrides brightness only
    row("2", { color: "#3B5BDB", brightness: 20 }), // no group, own values
    row("5"), // no group, no values → near-white 100 %
    row("4", { isOn: false, groupBrightness: 50 }),
    row("6", { brightness: 0 }), // 0 % is off
  ]);
  assert.deepEqual(r.map((l) => [l.hueDeviceId, l.on, l.color, l.brightness]), [
    ["1", true, "#FFB46B", 80],
    ["3", true, "#FFB46B", 40],
    ["2", true, "#3B5BDB", 20],
    ["5", true, "#FFF7E8", 100],
    ["4", false, "#FFF7E8", 50],
    ["6", false, "#FFF7E8", 0],
  ]);
});

test("scene ops: colour lights get hue/sat, white lights bri only, missing lights off", () => {
  const resolved = resolveSceneLoads([row("1", { color: "#FF0000", brightness: 100 }), row("3", { brightness: 50 })]);
  const ops = buildSceneOps(resolved, ["1", "2", "3"], 2);
  assert.deepEqual(ops, [
    { path: "/lights/1/state", body: { on: true, bri: 254, transitiontime: 20, hue: 0, sat: 254 } },
    { path: "/lights/2/state", body: { on: false, transitiontime: 20 } },
    { path: "/lights/3/state", body: { on: true, bri: 127, transitiontime: 20 } },
  ]);
});

test("All On / All Off use group 0", () => {
  assert.deepEqual(buildAllOffOps(0), [{ path: "/groups/0/action", body: { on: false, transitiontime: 0 } }]);
  const [on] = buildAllOnOps(2);
  assert.equal(on.path, "/groups/0/action");
  assert.equal(on.body.bri, 254);
  assert.equal(on.body.transitiontime, 20);
  assert.ok((on.body.sat ?? 99) < 40, "near-white has low saturation");
});

test("transition steps", () => {
  assert.equal(stepUp(0), 1);
  assert.equal(stepUp(119), 120);
  assert.equal(stepUp(120), 135);
  assert.equal(stepUp(131), 135);
  assert.equal(stepUp(600), 600);
  assert.equal(stepDown(0), 0);
  assert.equal(stepDown(120), 119);
  assert.equal(stepDown(135), 120);
  assert.equal(stepDown(131), 120);
  assert.equal(stepDown(600), 585);
  assert.equal(formatTransition(90), "1 min 30 s");
  assert.equal(formatTransition(300), "5 min");
});

test("fade interpolation", () => {
  const light = {
    id: "3", name: "Cove 1", type: "Dimmable light", at: 1000, fadeRemainingMs: 1000,
    state: { on: false, bri: 1 }, target: { on: true, bri: 254 },
  };
  assert.equal(lightAt(light, 1000).level, 0);
  assert.ok(Math.abs(lightAt(light, 1500).level - 0.5) < 0.01);
  assert.equal(lightAt(light, 5000).level, 1);
  assert.equal(lightAt(light, 5000).fading, false);
});
