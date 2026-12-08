// Run: npm test   (node --test via tsx)
import assert from "node:assert/strict";
import { test } from "node:test";
import { blinkSteps, draftLightOp, draftOpsByBridge, resolveDraft, restoreOp, sceneOffOpsByBridge } from "./preview";
import { lightKey, type DesignerLight, type DraftLoad, type SceneDraft } from "./types";

const A = "10.0.0.2";
const B = "10.0.0.3";
const light = (bridgeAddress: string, hueDeviceId: string, name: string, supportsColor: boolean): DesignerLight => ({
  key: lightKey(bridgeAddress, hueDeviceId), bridgeAddress, bridgeName: `Bridge ${bridgeAddress}`, hueDeviceId, name, supportsColor,
});

const LIGHTS: DesignerLight[] = [
  light(A, "1", "Pendant L", true),
  light(A, "2", "Pendant R", true),
  light(A, "3", "Cove 1", false),
  light(A, "4", "Cove 2", false),
  light(A, "5", "Desk", false),
];

const load = (id: string, p: Partial<DraftLoad> = {}): DraftLoad => ({
  bridgeAddress: A, hueDeviceId: id, groupKey: null, isOn: true, color: null, brightness: null, ...p,
});

/** One-bridge helper: the ops for bridge A. */
const draftOps = (d: SceneDraft, lights: DesignerLight[]) => draftOpsByBridge(d, lights).get(A) ?? [];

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
  assert.deepEqual(draftLightOp(d, LIGHTS, lightKey(A, "1")).body, { on: true, bri: 203, transitiontime: 0, hue: 0, sat: 254 });
  assert.deepEqual(draftLightOp(d, LIGHTS, lightKey(A, "5")).body, { on: false, transitiontime: 0 });
});

test("draftOpsByBridge: two bridges sharing HueDeviceID 1 get their own ops", () => {
  const lights = [...LIGHTS.slice(0, 2), light(B, "1", "Wall wash", true), light(B, "2", "Floor", false)];
  const d = draft([
    load("1", { groupKey: "g1" }), // bridge A light 1: the group's red at 80 %
    load("1", { bridgeAddress: B, color: "#0000FF", brightness: 50 }), // bridge B light 1: blue at 50 %
  ]);
  const ops = draftOpsByBridge(d, lights);
  assert.deepEqual([...ops.keys()], [A, B]);
  assert.deepEqual(ops.get(A), [
    { path: "/lights/1/state", body: { on: true, bri: 203, transitiontime: 0, hue: 0, sat: 254 } },
    { path: "/lights/2/state", body: { on: false, transitiontime: 0 } },
  ]);
  assert.deepEqual(ops.get(B), [
    { path: "/lights/1/state", body: { on: true, bri: 127, transitiontime: 0, hue: 43690, sat: 254 } },
    { path: "/lights/2/state", body: { on: false, transitiontime: 0 } },
  ]);
  assert.deepEqual(draftLightOp(d, lights, lightKey(B, "1")), ops.get(B)?.[0]);
  assert.deepEqual(draftLightOp(d, lights, lightKey(A, "1")), ops.get(A)?.[0]);
});

test("draftOpsByBridge: colour support is per bridge, not per id", () => {
  // Light 1 is a colour light on A and white-only on B.
  const lights = [light(A, "1", "Pendant", true), light(B, "1", "Cove", false)];
  const d = draft([load("1", { color: "#FF0000" }), load("1", { bridgeAddress: B, color: "#FF0000" })]);
  const ops = draftOpsByBridge(d, lights);
  assert.deepEqual(ops.get(A)?.[0].body, { on: true, bri: 254, transitiontime: 0, hue: 0, sat: 254 });
  assert.deepEqual(ops.get(B)?.[0].body, { on: true, bri: 254, transitiontime: 0 });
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

test("blinkSteps: a light that is off flashes on, ending off", () => {
  const off = restoreOp("3", undefined);
  const on = { path: "/lights/3/state", body: { on: true, bri: 254, transitiontime: 0 } };
  assert.deepEqual(blinkSteps("3", off), [[on], [off], [on], [off]]);
});

test("sceneOffOpsByBridge: only the scene's own lights, off, per chosen bridge", () => {
  const loads = [load("3"), load("1", { isOn: false }), load("1"), load("2", { bridgeAddress: B })];
  const byBridge = sceneOffOpsByBridge(loads, [A]); // B isn't chosen: left out
  assert.deepEqual([...byBridge.keys()], [A]);
  assert.deepEqual(byBridge.get(A), [
    { path: "/lights/1/state", body: { on: false, transitiontime: 0 } },
    { path: "/lights/3/state", body: { on: false, transitiontime: 0 } },
  ]);
  assert.deepEqual(sceneOffOpsByBridge(loads, [A, B]).get(B), [{ path: "/lights/2/state", body: { on: false, transitiontime: 0 } }]);
});
