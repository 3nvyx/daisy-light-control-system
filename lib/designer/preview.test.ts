// Run: npm test   (node --test via tsx)
import assert from "node:assert/strict";
import { test } from "node:test";
import { blinkSteps, draftLightOp, draftOps, resolveDraft, restoreOp } from "./preview";
import type { DesignerLight, DraftLoad, SceneDraft } from "./types";

const LIGHTS: DesignerLight[] = [
  { hueDeviceId: "1", name: "Pendant L", supportsColor: true },
  { hueDeviceId: "2", name: "Pendant R", supportsColor: true },
  { hueDeviceId: "3", name: "Cove 1", supportsColor: false },
  { hueDeviceId: "4", name: "Cove 2", supportsColor: false },
  { hueDeviceId: "5", name: "Desk", supportsColor: false },
];

const load = (id: string, p: Partial<DraftLoad> = {}): DraftLoad => ({
  hueDeviceId: id, groupKey: null, isOn: true, color: null, brightness: null, ...p,
});

const draft = (loads: DraftLoad[]): SceneDraft => ({
  name: "Test",
  description: "",
  groups: [{ key: "g1", name: "Pendants", color: "#FF0000", brightness: 80 }],
  loads,
});

test("draftOps: group inheritance, overrides, and every unlit light off", () => {
  const ops = draftOps(
    draft([
      load("3", { groupKey: "g1", brightness: 60 }), // white-only light: brightness override, no hue/sat
      load("1", { groupKey: "g1" }), // inherits the group's red at 80 %
      load("2", { groupKey: "g1", color: "#0000FF" }), // overrides the colour, keeps the group's brightness
      load("4", { isOn: false, groupKey: "g1" }), // in the scene but left off
      // light 5 is not in the scene
    ]),
    LIGHTS,
  );
  assert.deepEqual(ops, [
    { path: "/lights/1/state", body: { on: true, bri: 203, transitiontime: 0, hue: 0, sat: 254 } },
    { path: "/lights/2/state", body: { on: true, bri: 203, transitiontime: 0, hue: 43690, sat: 254 } },
    { path: "/lights/3/state", body: { on: true, bri: 152, transitiontime: 0 } },
    { path: "/lights/4/state", body: { on: false, transitiontime: 0 } },
    { path: "/lights/5/state", body: { on: false, transitiontime: 0 } },
  ]);
});

test("draftOps: no group means near-white at 100 %, 0 % means off", () => {
  const ops = draftOps(draft([load("1"), load("2", { brightness: 0 })]), LIGHTS);
  assert.deepEqual(ops[0], { path: "/lights/1/state", body: { on: true, bri: 254, transitiontime: 0, hue: 7123, sat: 23 } });
  assert.deepEqual(ops.slice(1).map((op) => [op.path, op.body.on]), [
    ["/lights/2/state", false],
    ["/lights/3/state", false],
    ["/lights/4/state", false],
    ["/lights/5/state", false],
  ]);
});

test("draftOps: an empty draft turns every light off, one op each", () => {
  const ops = draftOps(draft([]), LIGHTS);
  assert.equal(ops.length, LIGHTS.length);
  assert.ok(ops.every((op) => op.body.on === false && op.body.transitiontime === 0));
});

test("draftOps: colour comes from the light list, not the id", () => {
  const whiteOnly = LIGHTS.map((l) => ({ ...l, supportsColor: false }));
  const [op] = draftOps(draft([load("1", { color: "#FF0000" })]), whiteOnly);
  assert.deepEqual(op.body, { on: true, bri: 254, transitiontime: 0 });
});

test("resolveDraft: a group key that no longer exists inherits nothing", () => {
  const [l] = resolveDraft(draft([load("1", { groupKey: "gone" })]));
  assert.deepEqual(l, { hueDeviceId: "1", on: true, color: "#FFF7E8", brightness: 100 });
});

test("draftLightOp: one light's preview op", () => {
  const d = draft([load("1", { groupKey: "g1" })]);
  assert.deepEqual(draftLightOp(d, LIGHTS, "1").body, { on: true, bri: 203, transitiontime: 0, hue: 0, sat: 254 });
  assert.deepEqual(draftLightOp(d, LIGHTS, "5").body, { on: false, transitiontime: 0 });
});

test("restoreOp: back to the bridge's state", () => {
  assert.deepEqual(restoreOp("2", { on: true, bri: 100, hue: 5, sat: 6 }), {
    path: "/lights/2/state",
    body: { on: true, bri: 100, transitiontime: 0, hue: 5, sat: 6 },
  });
  assert.deepEqual(restoreOp("3", { on: true, bri: 40 }).body, { on: true, bri: 40, transitiontime: 0 });
  assert.deepEqual(restoreOp("3", { on: false, bri: 40 }).body, { on: false, transitiontime: 0 });
  assert.deepEqual(restoreOp("3", undefined).body, { on: false, transitiontime: 0 });
});

test("blinkSteps: off and back twice, ending on the restore op", () => {
  const restore = { path: "/lights/1/state", body: { on: true, bri: 203, transitiontime: 0 } };
  const steps = blinkSteps("1", restore);
  assert.equal(steps.length, 4);
  assert.deepEqual(steps[0], [{ path: "/lights/1/state", body: { on: false, transitiontime: 0 } }]);
  assert.deepEqual(steps.at(-1), [restore]);
});
