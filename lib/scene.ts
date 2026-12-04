// Scene resolution (group inheritance) and Hue command building. Pure functions, no I/O.
import { COLOR_LIGHT_IDS, NEAR_WHITE } from "./bridge/lights";
import type { HueOp } from "./bridge/types";
import { hexToHueSat, pctToBri, secondsToTransitionTime } from "./hue";

/** One SCENE_LOAD row joined with its LOAD and (optional) LIGHT_GROUP. */
export type SceneLoadRow = {
  hueDeviceId: string;
  isOn: boolean;
  color: string | null;
  brightness: number | null;
  groupColor: string | null;
  groupBrightness: number | null;
};

export type ResolvedLight = { hueDeviceId: string; on: boolean; color: string; brightness: number };

/** A load's own colour/brightness wins; NULL inherits the group's; no group → near-white / 100 %. */
export function resolveSceneLoads(rows: SceneLoadRow[]): ResolvedLight[] {
  return rows.map((r) => {
    const color = (r.color ?? r.groupColor ?? NEAR_WHITE).trim().toUpperCase();
    const brightness = r.brightness ?? r.groupBrightness ?? 100;
    return { hueDeviceId: r.hueDeviceId, on: r.isOn && brightness > 0, color, brightness };
  });
}

const lightPath = (id: string) => `/lights/${id}/state`;

/**
 * Ops that make the bridge match the scene. Lights on the bridge that the scene
 * doesn't include are turned off ("if it's off, it's meant to be off").
 */
export function buildSceneOps(
  resolved: ResolvedLight[],
  bridgeLightIds: string[],
  transitionSec: number,
  colorLightIds: ReadonlySet<string> = COLOR_LIGHT_IDS,
): HueOp[] {
  const transitiontime = secondsToTransitionTime(transitionSec);
  const byId = new Map(resolved.map((l) => [l.hueDeviceId, l]));
  const ids = [...new Set([...bridgeLightIds, ...byId.keys()])].sort();
  return ids.map((id) => {
    const l = byId.get(id);
    if (!l || !l.on) return { path: lightPath(id), body: { on: false, transitiontime } };
    const body = { on: true, bri: pctToBri(l.brightness), transitiontime };
    return {
      path: lightPath(id),
      body: colorLightIds.has(id) ? { ...body, ...hexToHueSat(l.color) } : body,
    };
  });
}

/** "Turn scene off": fade out the lights this scene turns on. */
export function buildSceneOffOps(resolved: ResolvedLight[], transitionSec: number): HueOp[] {
  const transitiontime = secondsToTransitionTime(transitionSec);
  return resolved
    .filter((l) => l.on)
    .map((l) => ({ path: lightPath(l.hueDeviceId), body: { on: false, transitiontime } }));
}

export function buildAllOnOps(transitionSec: number): HueOp[] {
  return [
    {
      path: "/groups/0/action",
      body: { on: true, bri: 254, ...hexToHueSat(NEAR_WHITE), transitiontime: secondsToTransitionTime(transitionSec) },
    },
  ];
}

export function buildAllOffOps(transitionSec: number): HueOp[] {
  return [{ path: "/groups/0/action", body: { on: false, transitiontime: secondsToTransitionTime(transitionSec) } }];
}

/** A CSS gradient preview of a scene, brightest lights first. */
export function sceneSwatch(resolved: ResolvedLight[], colorLightIds: ReadonlySet<string> = COLOR_LIGHT_IDS): string {
  const on = resolved.filter((l) => l.on).sort((a, b) => b.brightness - a.brightness);
  if (on.length === 0) return "linear-gradient(135deg, #27272a, #09090b)";
  const stops = on.slice(0, 3).map((l) => {
    const base = colorLightIds.has(l.hueDeviceId) ? l.color : "#FFE7C2";
    // Dim lights read darker: mix toward charcoal by brightness.
    const keep = 55 + Math.round(l.brightness * 0.45);
    return `color-mix(in oklab, ${base} ${keep}%, #27272a)`;
  });
  if (stops.length === 1) stops.push("#27272a");
  return `linear-gradient(135deg, ${stops.join(", ")})`;
}
