// Local fade animation: where a light is "now", given state + target + fadeRemainingMs.
import type { LightSnapshot, LightState } from "./types";

export type LightNow = LightState & {
  /** 0..1 visible output (0 when off). */
  level: number;
  fading: boolean;
};

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Interpolates hue along the shortest way round the 0..65535 circle. */
function lerpHue(a: number, b: number, t: number) {
  let d = b - a;
  if (d > 32768) d -= 65536;
  if (d < -32768) d += 65536;
  return Math.round((a + d * t + 65536) % 65536);
}

export function lightAt(light: LightSnapshot, now: number): LightNow {
  const { state: from, target: to } = light;
  const t = light.fadeRemainingMs > 0 ? Math.min(1, Math.max(0, (now - light.at) / light.fadeRemainingMs)) : 1;
  const fromLevel = from.on ? from.bri / 254 : 0;
  const toLevel = to.on ? to.bri / 254 : 0;
  const level = lerp(fromLevel, toLevel, t);
  const hue = lerpHue(from.hue ?? to.hue ?? 0, to.hue ?? from.hue ?? 0, t);
  const sat = Math.round(lerp(from.sat ?? to.sat ?? 0, to.sat ?? from.sat ?? 0, t));
  const on = t >= 1 ? to.on : level > 0;
  // While fading out keep the old bri; the fade is carried by `level`.
  const bri = Math.max(1, Math.round(to.on ? lerp(from.on ? from.bri : 1, to.bri, t) : from.bri));
  return { on, bri, hue, sat, reachable: from.reachable ?? true, level, fading: t < 1 };
}
