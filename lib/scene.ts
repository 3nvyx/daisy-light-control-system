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

function onOp(l: ResolvedLight, transitiontime: number, colorLightIds: ReadonlySet<string>): HueOp {
  const body = { on: true, bri: pctToBri(l.brightness), transitiontime };
  return { path: lightPath(l.hueDeviceId), body: colorLightIds.has(l.hueDeviceId) ? { ...body, ...hexToHueSat(l.color) } : body };
}

/**
 * Scenes stack. A scene's own lights are the ones it turns on; a light it leaves off or doesn't use
 * belongs to whatever scene is under it. Given the active scenes bottom to top, returns each lit
 * light's value from the topmost scene that turns it on (the last scene turned on wins).
 */
export function composeStack(layers: ResolvedLight[][]): Map<string, ResolvedLight> {
  const top = new Map<string, ResolvedLight>();
  for (const layer of layers) for (const l of layer) if (l.on) top.set(l.hueDeviceId, l);
  return top;
}

/** "Turn scene on": light this scene's own lights. Every other light is left as it is. */
export function buildSceneOps(resolved: ResolvedLight[], transitionSec: number, colorLightIds: ReadonlySet<string> = COLOR_LIGHT_IDS): HueOp[] {
  return buildStackOps([resolved], transitionSec, colorLightIds);
}

/** Lights every scene in the stack at once, bottom to top (All On). */
export function buildStackOps(layers: ResolvedLight[][], transitionSec: number, colorLightIds: ReadonlySet<string> = COLOR_LIGHT_IDS): HueOp[] {
  const transitiontime = secondsToTransitionTime(transitionSec);
  return [...composeStack(layers).values()]
    .sort((a, b) => a.hueDeviceId.localeCompare(b.hueDeviceId))
    .map((l) => onOp(l, transitiontime, colorLightIds));
}

/**
 * "Turn scene off": each of this scene's own lights goes back to the topmost scene still on that
 * lights it, or fades out if none does. `remaining` is the rest of the stack, bottom to top.
 */
export function buildSceneOffOps(
  resolved: ResolvedLight[],
  remaining: ResolvedLight[][],
  transitionSec: number,
  colorLightIds: ReadonlySet<string> = COLOR_LIGHT_IDS,
): HueOp[] {
  const transitiontime = secondsToTransitionTime(transitionSec);
  const under = composeStack(remaining);
  return resolved
    .filter((l) => l.on)
    .sort((a, b) => a.hueDeviceId.localeCompare(b.hueDeviceId))
    .map((l) => {
      const below = under.get(l.hueDeviceId);
      return below ? onOp(below, transitiontime, colorLightIds) : { path: lightPath(l.hueDeviceId), body: { on: false, transitiontime } };
    });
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

/** White-only lights preview as this warm white. */
const WARM_WHITE = "#FFE7C2";

/**
 * A diagonal CSS gradient for a scene's banner: one stop per distinct light colour (up to 3), brightest first,
 * ending in a deep shade of the last colour. Brighter lights read more vivid. Oversize it to let it drift on hover.
 */
export function sceneBanner(resolved: ResolvedLight[], colorLightIds: ReadonlySet<string> = COLOR_LIGHT_IDS): string {
  const brightest = new Map<string, number>();
  for (const l of resolved) {
    if (!l.on) continue;
    const color = colorLightIds.has(l.hueDeviceId) ? l.color : WARM_WHITE;
    brightest.set(color, Math.max(brightest.get(color) ?? 0, l.brightness));
  }
  const colors = [...brightest].sort((a, b) => b[1] - a[1]).slice(0, 3);
  if (colors.length === 0) return "linear-gradient(135deg, #3f3f46, #27272a 50%, #09090b)";
  const stops = colors.map(([color, bri]) => `color-mix(in oklab, ${color} ${70 + Math.round(bri * 0.3)}%, #18181b)`);
  const last = colors[colors.length - 1][0];
  // One colour: lift the start a touch so it still reads as a gradient, not a flat fill.
  if (colors.length === 1) stops.unshift(`color-mix(in oklab, ${last} 85%, white)`);
  stops.push(`color-mix(in oklab, ${last} 35%, #09090b)`);
  return `linear-gradient(135deg, ${stops.join(", ")})`;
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
