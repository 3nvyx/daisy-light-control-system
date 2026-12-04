// Colour conversions between the app's data model (#RRGGBB + 0-100 %) and Hue v1 values.

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

function parseHex(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) throw new Error(`Invalid colour: ${hex}`);
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** #RRGGBB → { hue 0..65535, sat 0..254 } via HSV. */
export function hexToHueSat(hex: string): { hue: number; sat: number } {
  const [r, g, b] = parseHex(hex).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : d / max;
  return { hue: Math.round((h / 360) * 65535), sat: Math.round(s * 254) };
}

/** Brightness 0..100 % → bri 1..254. (0 % means "off"; callers handle that.) */
export function pctToBri(pct: number): number {
  return clamp(Math.round((clamp(pct, 0, 100) * 254) / 100), 1, 254);
}

/** Seconds → Hue transitiontime in deciseconds (0..6000). */
export function secondsToTransitionTime(seconds: number): number {
  return clamp(Math.round(seconds * 10), 0, 6000);
}

/** Hue/sat (full value) → CSS rgb() for on-screen previews. */
export function hueSatToCss(hue: number, sat: number): string {
  const h = (hue / 65535) * 360;
  const s = sat / 254;
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return Math.round(255 * (1 - s * Math.max(0, Math.min(k, 4 - k, 1))));
  };
  return `rgb(${f(5)}, ${f(3)}, ${f(1)})`;
}
