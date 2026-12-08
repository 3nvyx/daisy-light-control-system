// The scene editor's "Preview on lights" and Blink: turns an unsaved SceneDraft into Hue ops. Pure, no I/O.
// A light is a bridge address + HueDeviceID, and Hue ops address lights by HueDeviceID within one bridge,
// so ops are built per bridge: each bridge gets only its own lights.
import type { HueOp, LightState } from "../bridge/types";
import { buildStackOps, resolveSceneLoads, type ResolvedLight, type SceneLoadRow } from "../scene";
import type { DesignerLight, DraftLoad, SceneDraft } from "./types";

/** The draft's loads as the SCENE_LOAD rows saving would write, joined with their group. */
export function draftRows(draft: SceneDraft, loads: DraftLoad[] = draft.loads): SceneLoadRow[] {
  const groups = new Map(draft.groups.map((g) => [g.key, g]));
  return loads.map((l) => {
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

/** Each light in the draft with its own values or its group's (lib/scene.ts inheritance rules). One bridge's loads, or all. */
export function resolveDraft(draft: SceneDraft, loads: DraftLoad[] = draft.loads): ResolvedLight[] {
  return resolveSceneLoads(draftRows(draft, loads));
}

const offOp = (id: string): HueOp => ({ path: `/lights/${id}/state`, body: { on: false, transitiontime: 0 } });
const byLight = (a: HueOp, b: HueOp) => a.path.localeCompare(b.path, undefined, { numeric: true });

/** One bridge's preview ops: its lit lights on (no fade), every other light of that bridge off. */
function bridgeOps(draft: SceneDraft, address: string, bridgeLights: DesignerLight[]): HueOp[] {
  const colorIds = new Set(bridgeLights.filter((l) => l.supportsColor).map((l) => l.hueDeviceId));
  const lit = buildStackOps([resolveDraft(draft, draft.loads.filter((l) => l.bridgeAddress === address))], 0, colorIds);
  const litPaths = new Set(lit.map((op) => op.path));
  const off = bridgeLights.map((l) => offOp(l.hueDeviceId)).filter((op) => !litPaths.has(op.path));
  return [...lit, ...off].sort(byLight);
}

/**
 * The whole draft on the lights, exactly as the scene looks on its own, per bridge address (every bridge among
 * `lights`, in their order): its lit lights on (no fade), every other light of that bridge off, including
 * lights not in the scene and lights it leaves off.
 */
export function draftOpsByBridge(draft: SceneDraft, lights: DesignerLight[]): Map<string, HueOp[]> {
  const byBridge = new Map<string, DesignerLight[]>();
  for (const l of lights) byBridge.set(l.bridgeAddress, [...(byBridge.get(l.bridgeAddress) ?? []), l]);
  return new Map([...byBridge].map(([address, ls]) => [address, bridgeOps(draft, address, ls)]));
}

/**
 * A scene turned off from its card: each of its lights off, per bridge address, for the bridges in `addresses`
 * (in that order). Other lights on those bridges are left alone.
 */
export function sceneOffOpsByBridge(loads: DraftLoad[], addresses: string[]): Map<string, HueOp[]> {
  return new Map(
    addresses.map((address) => [
      address,
      [...new Set(loads.filter((l) => l.bridgeAddress === address).map((l) => l.hueDeviceId))].map(offOp).sort(byLight),
    ]),
  );
}

/** One light's preview op (sent to its own bridge): what Blink restores it to while previewing. */
export function draftLightOp(draft: SceneDraft, lights: DesignerLight[], key: string): HueOp {
  const light = lights.find((l) => l.key === key);
  if (!light) {
    // Not a known light: fall back to the id part of the key, off.
    return offOp(key.slice(key.lastIndexOf("#") + 1));
  }
  const ops = bridgeOps(draft, light.bridgeAddress, lights.filter((l) => l.bridgeAddress === light.bridgeAddress));
  return ops.find((op) => op.path === `/lights/${light.hueDeviceId}/state`) ?? offOp(light.hueDeviceId);
}

/** Puts a light back to a state read from its bridge (Blink with preview off). */
export function restoreOp(hueDeviceId: string, state: LightState | undefined): HueOp {
  if (!state?.on) return offOp(hueDeviceId);
  const body: HueOp["body"] = { on: true, bri: state.bri, transitiontime: 0 };
  if (state.hue !== undefined) body.hue = state.hue;
  if (state.sat !== undefined) body.sat = state.sat;
  return { path: `/lights/${hueDeviceId}/state`, body };
}

/**
 * Blink: Hue's `alert` isn't simulated, so blink by hand. A lit light goes off, back, off, back; a dark one flashes
 * on instead (off would show nothing). The last step is always `restore`, so the light ends as it started. The
 * caller sends one step at a time, to the light's own bridge, with a pause between.
 */
export function blinkSteps(hueDeviceId: string, restore: HueOp): HueOp[][] {
  const flash: HueOp = restore.body.on
    ? offOp(hueDeviceId)
    : { path: `/lights/${hueDeviceId}/state`, body: { on: true, bri: 254, transitiontime: 0 } };
  return [[flash], [restore], [flash], [restore]];
}
