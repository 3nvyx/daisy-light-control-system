import assert from "node:assert/strict";
import { test } from "node:test";
import { buildLightOps, checkApiKey, parseLightCommand } from "./light-api";

const KEY = "k".repeat(32);

test("API key: off until a long key is set, and only an exact match passes", () => {
  assert.equal(checkApiKey(`Bearer ${KEY}`, undefined), "off");
  assert.equal(checkApiKey("Bearer short", "short"), "off");
  assert.equal(checkApiKey(null, KEY), "denied");
  assert.equal(checkApiKey("Bearer ", KEY), "denied");
  assert.equal(checkApiKey(`Bearer ${KEY}x`, KEY), "denied");
  assert.equal(checkApiKey(`Bearer ${KEY}`, KEY), "ok");
});

test("commands: scenes and lights", () => {
  assert.deepEqual(parseLightCommand({ scene: "dinner" }), { ok: true, command: { kind: "scene", scene: "dinner", on: true, seconds: undefined } });
  const red = parseLightCommand({ light: 1, color: "#FF0000", seconds: 2 });
  assert.ok(red.ok && red.command.kind === "light");
  assert.deepEqual(buildLightOps(red.command.light, red.command.change), [
    { path: "/lights/1/state", body: { on: true, hue: 0, sat: 254, transitiontime: 20 } },
  ]);
  assert.deepEqual(buildLightOps("all", { brightness: 0 }), [{ path: "/groups/0/action", body: { on: false } }]);
  assert.deepEqual(buildLightOps("3", { on: false }), [{ path: "/lights/3/state", body: { on: false } }]);
});

test("commands: bad input is refused", () => {
  for (const bad of [
    null, [], "on", {}, { scene: "a", light: 1 }, { scene: "" }, { scene: 4 }, { scene: "a", brightness: 5 },
    { light: 6, on: true }, { light: "1/state", on: true }, { light: 1 }, { light: 1, on: "yes" }, { light: 1, brightness: 101 },
    { light: 1, color: "red" }, { light: 3, color: "#FF0000" }, { light: 1, on: true, seconds: 601 }, { light: 1, on: true, seconds: "2" },
  ])
    assert.equal(parseLightCommand(bad).ok, false, JSON.stringify(bad));
});
