// The scene editor's "Preview on lights" and Blink: turns an unsaved SceneDraft into Hue ops. Pure, no I/O.
import type { HueOp, LightState } from "../bridge/types";
import { buildStackOps, resolveSceneLoads, type ResolvedLight, type SceneLoadRow } from "../scene";
import type { DesignerLight, SceneDraft } from "./types";

/** The draft's loads as the SCENE_LOAD rows saving would write, joined with their group. */
export function draftRows(draft: SceneDraft): SceneLoadRow[] {
  const groups = new Map(draft.groups.map((g) => [g.key, g]));
  return draft.loads.map((l) => {
    const g = l.groupKey ? groups.get(l.groupKey) : undefined;
    return {
      hueDeviceId: l.hueDeviceId,
      isOn: l.isOn,
      color: l.color,
      brightness: l.brightness,
      groupColor: g?.color ?? null,
      groupBrightness: g?.brightness ?? null,
    };
  });
}

/** Each light in the draft with its own values or its group's (lib/scene.ts inheritance rules). */
export function resolveDraft(draft: SceneDraft): ResolvedLight[] {
  return resolveSceneLoads(draftRows(draft));
}

const colorIds = (lights: DesignerLight[]) => new Set(lights.filter((l) => l.supportsColor).map((l) => l.hueDeviceId));
const offOp = (id: string): HueOp => ({ path: `/lights/${id}/state`, body: { on: false, transitiontime: 0 } });
const byLight = (a: HueOp, b: HueOp) => a.path.localeCompare(b.path, undefined, { numeric: true });

/**
 * The whole draft on the lights, exactly as the scene looks on its own: its lit lights on (no fade),
 * every other light off, including lights not in the scene and lights it leaves off.
 */
export function draftOps(draft: SceneDraft, lights: DesignerLight[]): HueOp[] {
  const lit = buildStackOps([resolveDraft(draft)], 0, colorIds(lights));
  const litPaths = new Set(lit.map((op) => op.path));
  const off = lights.map((l) => offOp(l.hueDeviceId)).filter((op) => !litPaths.has(op.path));
  return [...lit, ...off].sort(byLight);
}

/** One light's preview op from draftOps: what Blink restores it to while previewing. */
export function draftLightOp(draft: SceneDraft, lights: DesignerLight[], hueDeviceId: string): HueOp {
  return draftOps(draft, lights).find((op) => op.path === `/lights/${hueDeviceId}/state`) ?? offOp(hueDeviceId);
}

/** Puts a light back to a state read from the bridge (Blink with preview off). */
export function restoreOp(hueDeviceId: string, state: LightState | undefined): HueOp {
  if (!state?.on) return offOp(hueDeviceId);
  const body: HueOp["body"] = { on: true, bri: state.bri, transitiontime: 0 };
  if (state.hue !== undefined) body.hue = state.hue;
  if (state.sat !== undefined) body.sat = state.sat;
  return { path: `/lights/${hueDeviceId}/state`, body };
}

/**
 * Blink: Hue's `alert` isn't simulated, so blink by hand. Off, back, off, back; the last step is
 * always `restore`, so the light ends as it started. The caller sends one step at a time with a pause between.
 */
export function blinkSteps(hueDeviceId: string, restore: HueOp): HueOp[][] {
  const off = offOp(hueDeviceId);
  return [[off], [restore], [off], [restore]];
}
