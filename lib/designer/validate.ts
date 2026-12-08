// Checks and normalises what the designer's Server Actions receive. Pure functions, no I/O:
// anything can arrive here (Server Actions are reachable by direct POST), so nothing is trusted.
import { lightKey, LIMITS, type ActionResult, type DraftGroup, type DraftLoad, type SceneDraft } from "./types";

/** Caps on list lengths, so a forged request can't send huge arrays. */
export const MAX_GROUPS = 50;
export const MAX_LOADS = 1000;
export const MAX_IDS = 1000;

const COLOR = /^#[0-9A-F]{6}$/;

export const isId = (v: unknown): v is number => Number.isInteger(v) && (v as number) > 0 && (v as number) <= 2147483647;

/** A list of positive integer ids, deduplicated. Null if it isn't an array, is too long or holds anything else. */
export function parseIds(v: unknown): number[] | null {
  if (!Array.isArray(v) || v.length > MAX_IDS || !v.every(isId)) return null;
  return [...new Set(v)];
}

/** "#rrggbb" in any case → "#RRGGBB", else null. */
export function normalizeColor(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const c = v.trim().toUpperCase();
  return COLOR.test(c) ? c : null;
}

const isBrightness = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 100;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

function validateGroups(input: unknown): ActionResult<DraftGroup[]> {
  if (!Array.isArray(input)) return fail("The scene's groups are missing.");
  if (input.length > MAX_GROUPS) return fail(`A scene can have at most ${MAX_GROUPS} groups.`);
  const groups: DraftGroup[] = [];
  const keys = new Set<string>();
  const names = new Set<string>();
  for (const g of input) {
    if (!isObject(g) || typeof g.key !== "string" || !g.key || typeof g.name !== "string") return fail("A group is malformed.");
    if (keys.has(g.key)) return fail("Two groups share the same key.");
    keys.add(g.key);
    const name = g.name.trim();
    if (!name) return fail("Every group needs a name.");
    if (name.length > LIMITS.groupName) return fail(`Group names can be at most ${LIMITS.groupName} characters.`);
    if (names.has(name.toLowerCase())) return fail(`Two groups are named "${name}".`);
    names.add(name.toLowerCase());
    const color = normalizeColor(g.color);
    if (!color) return fail(`Group "${name}" needs a colour like #FFB46B.`);
    if (!isBrightness(g.brightness)) return fail(`Group "${name}" needs a brightness from 0 to 100.`);
    groups.push({ key: g.key, name, color, brightness: g.brightness });
  }
  return { ok: true, value: groups };
}

function validateLoads(input: unknown, groupKeys: ReadonlySet<string>, knownLights: ReadonlySet<string>): ActionResult<DraftLoad[]> {
  if (!Array.isArray(input)) return fail("The scene's lights are missing.");
  if (input.length > MAX_LOADS) return fail(`A scene can have at most ${MAX_LOADS} lights.`);
  const loads: DraftLoad[] = [];
  const seen = new Set<string>();
  for (const l of input) {
    if (!isObject(l) || typeof l.bridgeAddress !== "string" || typeof l.hueDeviceId !== "string" || typeof l.isOn !== "boolean") {
      return fail("A light is malformed.");
    }
    // The address is an identifier the server handed out: matched exactly. The HueDeviceID is trimmed.
    const bridgeAddress = l.bridgeAddress;
    const hueDeviceId = l.hueDeviceId.trim();
    const key = lightKey(bridgeAddress, hueDeviceId);
    if (!knownLights.has(key)) return fail("The scene uses a light that doesn't exist.");
    if (seen.has(key)) return fail("The scene lists the same light twice.");
    seen.add(key);
    const color = l.color == null ? null : normalizeColor(l.color);
    if (l.color != null && !color) return fail("A light's colour must look like #FFB46B.");
    if (l.brightness != null && !isBrightness(l.brightness)) return fail("A light's brightness must be from 0 to 100.");
    const groupKey = typeof l.groupKey === "string" && groupKeys.has(l.groupKey) ? l.groupKey : null;
    loads.push({ bridgeAddress, hueDeviceId, groupKey, isOn: l.isOn, color, brightness: l.brightness ?? null });
  }
  return { ok: true, value: loads };
}

/**
 * Validates a scene draft: trims strings, upper-cases colours, drops unknown fields and group links to
 * groups that aren't in the draft. Returns the normalised draft or a message to show the designer.
 * `knownLights`: lightKey(bridgeAddress, hueDeviceId) of every light the designer may use.
 */
export function validateDraft(input: unknown, knownLights: ReadonlySet<string>): ActionResult<SceneDraft> {
  if (!isObject(input)) return fail("The scene is malformed.");
  if (typeof input.name !== "string") return fail("Give the scene a name.");
  const name = input.name.trim();
  if (!name) return fail("Give the scene a name.");
  if (name.length > LIMITS.sceneName) return fail(`Scene names can be at most ${LIMITS.sceneName} characters.`);
  if (input.description != null && typeof input.description !== "string") return fail("The description is malformed.");
  const description = (input.description ?? "").trim();
  if (description.length > LIMITS.description) return fail(`Descriptions can be at most ${LIMITS.description} characters.`);

  const groups = validateGroups(input.groups);
  if (!groups.ok) return groups;
  const loads = validateLoads(input.loads, new Set(groups.value.map((g) => g.key)), knownLights);
  if (!loads.ok) return loads;
  return { ok: true, value: { name, description, groups: groups.value, loads: loads.value } };
}

/** "<name> copy", then "<name> copy 2", ...: the first that isn't taken (case-insensitive), within the name limit. */
export function copyName(name: string, taken: Iterable<string>): string {
  const used = new Set([...taken].map((n) => n.trim().toLowerCase()));
  for (let n = 1; ; n++) {
    const suffix = n === 1 ? " copy" : ` copy ${n}`;
    const candidate = name.trim().slice(0, LIMITS.sceneName - suffix.length).trimEnd() + suffix;
    if (!used.has(candidate.toLowerCase())) return candidate;
  }
}
