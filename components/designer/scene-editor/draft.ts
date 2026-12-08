// Pure helpers for the scene editor's draft: comparing, validating, naming.
import { NEAR_WHITE } from "@/lib/bridge/lights";
import { LIMITS, lightKey, type DraftGroup, type DraftLoad, type SceneDraft, type SceneForEditor } from "@/lib/designer/types";

export const toDraft = (s: SceneForEditor | SceneDraft): SceneDraft => ({
  name: s.name,
  description: s.description ?? "",
  groups: s.groups.map((g) => ({ ...g })),
  loads: s.loads.map((l) => ({ ...l })),
});

/** A load's light key (bridge address + HueDeviceID): how the editor identifies a light everywhere. */
export const loadKey = (l: Pick<DraftLoad, "bridgeAddress" | "hueDeviceId">) => lightKey(l.bridgeAddress, l.hueDeviceId);

const byKey = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });

/** What saving would write: trimmed text, loads in light-key order. Used to decide "unsaved changes". */
function canonical(d: SceneDraft) {
  return JSON.stringify({
    name: d.name.trim(),
    description: d.description.trim(),
    groups: d.groups.map((g) => [g.key, g.name.trim(), g.color.toUpperCase(), g.brightness]),
    loads: d.loads
      .map((l) => ({ k: loadKey(l), l }))
      .sort((a, b) => byKey(a.k, b.k))
      .map(({ k, l }) => [k, l.groupKey, l.isOn, l.color?.toUpperCase() ?? null, l.brightness]),
  });
}

export const sameDraft = (a: SceneDraft, b: SceneDraft) => canonical(a) === canonical(b);

const fold = (s: string) => s.trim().toLowerCase();

/** "New scene", or "New scene 2", "New scene 3", ... when that's taken (case-insensitive, like the server). */
export function uniqueName(base: string, taken: string[]): string {
  const used = new Set(taken.map(fold));
  if (!used.has(fold(base))) return base;
  for (let i = 2; ; i++) if (!used.has(fold(`${base} ${i}`))) return `${base} ${i}`;
}

export type DraftErrors = { name: string | null; description: string | null; groups: Record<string, string> };

/** Field errors, or nulls. `otherNames` are the designer's other scenes (this one excluded). */
export function validateDraft(d: SceneDraft, otherNames: string[]): DraftErrors {
  const name = d.name.trim();
  const groups: Record<string, string> = {};
  const seen = new Set<string>();
  for (const g of d.groups) {
    const n = fold(g.name);
    if (!n) groups[g.key] = "Give this group a name.";
    else if (g.name.trim().length > LIMITS.groupName) groups[g.key] = `Use ${LIMITS.groupName} characters or fewer.`;
    else if (seen.has(n)) groups[g.key] = "Another group in this scene has this name.";
    seen.add(n);
  }
  return {
    name: !name
      ? "Give the scene a name."
      : name.length > LIMITS.sceneName
        ? `Use ${LIMITS.sceneName} characters or fewer.`
        : otherNames.some((o) => fold(o) === fold(name))
          ? "Another scene already has this name."
          : null,
    description: d.description.trim().length > LIMITS.description ? `Use ${LIMITS.description} characters or fewer.` : null,
    groups,
  };
}

export const hasErrors = (e: DraftErrors) => !!e.name || !!e.description || Object.keys(e.groups).length > 0;

let seq = 0;
/** A key for a group that hasn't been saved yet (saved groups use "g<GroupID>"). */
export const newGroupKey = () => `new-${Date.now().toString(36)}-${++seq}`;

/** Colours offered for a new group: warm whites and a few accents. */
export const GROUP_PRESETS = ["#FFF7E8", "#FFD08A", "#F59E0B", "#FB7185", "#A78BFA", "#38BDF8"] as const;

export function newGroup(name: string, color: string, brightness: number): DraftGroup {
  return { key: newGroupKey(), name, color: color.toUpperCase(), brightness };
}

export const newLoad = (bridgeAddress: string, hueDeviceId: string, groupKey: string | null = null): DraftLoad => ({
  bridgeAddress,
  hueDeviceId,
  groupKey,
  isOn: true,
  color: null,
  brightness: null,
});

/** A light's look in the draft after group inheritance (same rules as lib/scene.ts resolveSceneLoads). */
export function effective(load: DraftLoad, group: DraftGroup | undefined) {
  return {
    color: (load.color ?? group?.color ?? NEAR_WHITE).toUpperCase(),
    brightness: load.brightness ?? group?.brightness ?? 100,
  };
}

/** On-screen colour for a light: its colour, or a warm white for white-only lights. */
export const displayColor = (supportsColor: boolean, color: string) => (supportsColor ? color : "#FFE7C2");
