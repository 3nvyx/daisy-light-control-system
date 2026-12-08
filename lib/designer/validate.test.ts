// Run: npm test   (node --test via tsx)
import assert from "node:assert/strict";
import { test } from "node:test";
import { lightKey, LIMITS, type SceneDraft } from "./types";
import { copyName, isId, MAX_GROUPS, MAX_IDS, MAX_LOADS, normalizeColor, parseIds, validateDraft } from "./validate";

// Two bridges: A has lights 1 to 5, B has lights 1 and 2 (same HueDeviceIDs, different lights).
const A = "10.0.0.2";
const B = "10.0.0.3";
const LIGHTS = new Set([...["1", "2", "3", "4", "5"].map((id) => lightKey(A, id)), lightKey(B, "1"), lightKey(B, "2")]);

const draft = (p: Record<string, unknown> = {}) => ({
  name: "Evening",
  description: "Warm",
  groups: [{ key: "g1", name: "Pendants", color: "#F59E0B", brightness: 60 }],
  loads: [
    { bridgeAddress: A, hueDeviceId: "1", groupKey: "g1", isOn: true, color: null, brightness: null },
    { bridgeAddress: A, hueDeviceId: "5", groupKey: null, isOn: false, color: "#FFFFFF", brightness: 70 },
  ],
  ...p,
});

function ok(input: unknown): SceneDraft {
  const r = validateDraft(input, LIGHTS);
  assert.ok(r.ok, r.ok ? "" : r.error);
  return r.value;
}

function err(input: unknown, match: RegExp) {
  const r = validateDraft(input, LIGHTS);
  assert.equal(r.ok, false);
  if (!r.ok) assert.match(r.error, match);
}

test("valid draft passes through unchanged", () => {
  assert.deepEqual(ok(draft()), draft());
});

test("trims strings, upper-cases colours, drops unknown fields", () => {
  const v = ok(
    draft({
      name: "  Evening  ",
      description: "  Warm ",
      extra: "x",
      groups: [{ key: "g1", name: " Pendants ", color: " #f59e0b ", brightness: 60, junk: 1 }],
      loads: [{ bridgeAddress: A, hueDeviceId: " 1 ", groupKey: "g1", isOn: true, color: "#abcdef", brightness: 0 }],
    }),
  );
  assert.deepEqual(v, {
    name: "Evening",
    description: "Warm",
    groups: [{ key: "g1", name: "Pendants", color: "#F59E0B", brightness: 60 }],
    loads: [{ bridgeAddress: A, hueDeviceId: "1", groupKey: "g1", isOn: true, color: "#ABCDEF", brightness: 0 }],
  });
});

test("missing description becomes empty; missing load colour/brightness become null", () => {
  const v = ok(draft({ description: undefined, loads: [{ bridgeAddress: B, hueDeviceId: "2", isOn: true }] }));
  assert.equal(v.description, "");
  assert.deepEqual(v.loads, [{ bridgeAddress: B, hueDeviceId: "2", groupKey: null, isOn: true, color: null, brightness: null }]);
});

test("name is required and limited", () => {
  err(draft({ name: "   " }), /name/);
  err(draft({ name: undefined }), /name/);
  err(draft({ name: 5 }), /name/);
  err(draft({ name: "x".repeat(LIMITS.sceneName + 1) }), /at most 100/);
  assert.equal(ok(draft({ name: "x".repeat(LIMITS.sceneName) })).name.length, LIMITS.sceneName);
});

test("description is limited", () => {
  err(draft({ description: "x".repeat(LIMITS.description + 1) }), /at most 500/);
  err(draft({ description: 3 }), /description/i);
});

test("malformed top level", () => {
  err(null, /malformed/);
  err([], /malformed/);
  err("scene", /malformed/);
  err(draft({ groups: "nope" }), /groups/);
  err(draft({ loads: undefined }), /lights/);
});

test("colours must be #RRGGBB", () => {
  for (const bad of ["F59E0B", "#F59E0", "#F59E0BB", "#GGGGGG", "red", 0xffffff]) {
    err(draft({ groups: [{ key: "g1", name: "A", color: bad, brightness: 50 }] }), /colour/);
    err(draft({ loads: [{ bridgeAddress: A, hueDeviceId: "1", groupKey: null, isOn: true, color: bad, brightness: null }] }), /colour/);
  }
  assert.equal(normalizeColor("#ffb46b"), "#FFB46B");
  assert.equal(normalizeColor(null), null);
});

test("brightness must be an integer 0 to 100", () => {
  for (const bad of [-1, 101, 50.5, "50", NaN, Infinity]) {
    err(draft({ groups: [{ key: "g1", name: "A", color: "#FFFFFF", brightness: bad }] }), /brightness/);
    err(draft({ loads: [{ bridgeAddress: A, hueDeviceId: "1", groupKey: null, isOn: true, color: null, brightness: bad }] }), /brightness/);
  }
  err(draft({ groups: [{ key: "g1", name: "A", color: "#FFFFFF" }] }), /brightness/);
});

test("group names: required, limited, unique (case-insensitive, trimmed)", () => {
  const g = (key: string, name: string) => ({ key, name, color: "#FFFFFF", brightness: 50 });
  err(draft({ groups: [g("a", "  ")] }), /needs a name/);
  err(draft({ groups: [g("a", "x".repeat(LIMITS.groupName + 1))] }), /at most 100/);
  err(draft({ groups: [g("a", "Coves"), g("b", " coves ")] }), /Two groups/);
  err(draft({ groups: [g("a", "One"), g("a", "Two")] }), /same key/);
  err(draft({ groups: [{ key: "", name: "A", color: "#FFFFFF", brightness: 1 }] }), /malformed/);
});

test("a load's groupKey must name a group in the draft, else null", () => {
  const v = ok(draft({ loads: [{ bridgeAddress: A, hueDeviceId: "1", groupKey: "g999", isOn: true, color: null, brightness: null }] }));
  assert.equal(v.loads[0].groupKey, null);
  const w = ok(draft({ loads: [{ bridgeAddress: A, hueDeviceId: "1", groupKey: 7, isOn: true }] }));
  assert.equal(w.loads[0].groupKey, null);
});

test("lights (bridge address + hueDeviceId) must be known and unique", () => {
  const l = (id: unknown, bridgeAddress: unknown = A) => ({ bridgeAddress, hueDeviceId: id, groupKey: null, isOn: true, color: null, brightness: null });
  err(draft({ loads: [l("9")] }), /doesn't exist/);
  err(draft({ loads: [l("1"), l(" 1")] }), /same light twice/);
  err(draft({ loads: [l(1)] }), /malformed/);
  err(draft({ loads: [{ bridgeAddress: A, hueDeviceId: "1", isOn: "yes" }] }), /malformed/);
});

test("the same hueDeviceId on two bridges is two different lights", () => {
  const l = (bridgeAddress: string, id: string) => ({ bridgeAddress, hueDeviceId: id, groupKey: null, isOn: true, color: null, brightness: null });
  const v = ok(draft({ loads: [l(A, "1"), l(B, "1")] }));
  assert.deepEqual(
    v.loads.map((x) => lightKey(x.bridgeAddress, x.hueDeviceId)),
    [lightKey(A, "1"), lightKey(B, "1")],
  );
  // Light 5 exists on A but not on B.
  err(draft({ loads: [l(B, "5")] }), /doesn't exist/);
  err(draft({ loads: [l(B, "2"), l(B, "2")] }), /same light twice/);
});

test("a light needs a known bridge address", () => {
  const l = (bridgeAddress: unknown) => ({ bridgeAddress, hueDeviceId: "1", groupKey: null, isOn: true, color: null, brightness: null });
  err(draft({ loads: [l("10.0.0.99")] }), /doesn't exist/);
  err(draft({ loads: [l(` ${A}`)] }), /doesn't exist/);
  err(draft({ loads: [l(undefined)] }), /malformed/);
  err(draft({ loads: [l(42)] }), /malformed/);
  err(draft({ loads: [{ hueDeviceId: "1", isOn: true }] }), /malformed/);
});

test("list lengths are capped", () => {
  const groups = Array.from({ length: MAX_GROUPS + 1 }, (_, i) => ({ key: `k${i}`, name: `G${i}`, color: "#FFFFFF", brightness: 1 }));
  err(draft({ groups }), /at most 50 groups/);
  const loads = Array.from({ length: MAX_LOADS + 1 }, () => ({ bridgeAddress: A, hueDeviceId: "1", isOn: true }));
  err(draft({ loads }), new RegExp(`at most ${MAX_LOADS} lights`));
});

test("ids and id lists", () => {
  assert.ok(isId(1));
  for (const bad of [0, -1, 1.5, "1", null, undefined, NaN, 2 ** 31]) assert.equal(isId(bad), false);
  assert.deepEqual(parseIds([3, 1, 3]), [3, 1]);
  assert.deepEqual(parseIds([]), []);
  assert.equal(parseIds([1, "2"]), null);
  assert.equal(parseIds("1,2"), null);
  assert.equal(parseIds(Array.from({ length: MAX_IDS + 1 }, (_, i) => i + 1)), null);
});

test("copy names", () => {
  assert.equal(copyName("Dinner", ["Dinner"]), "Dinner copy");
  assert.equal(copyName("Dinner", ["Dinner", "dinner COPY"]), "Dinner copy 2");
  assert.equal(copyName("Dinner", ["Dinner copy", "Dinner copy 2"]), "Dinner copy 3");
  const long = "x".repeat(LIMITS.sceneName);
  const c = copyName(long, [long]);
  assert.equal(c.length, LIMITS.sceneName);
  assert.ok(c.endsWith(" copy"));
});
