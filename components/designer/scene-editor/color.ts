// HSV <-> #RRGGBB for the colour picker. h 0..360, s and v 0..1.

export type Hsv = { h: number; s: number; v: number };

export const HEX_RE = /^#?([0-9a-f]{6})$/i;

/** "#rrggbb" or "rrggbb" → "#RRGGBB", or null when it isn't a 6-digit hex colour. */
export function normalizeHex(input: string): string | null {
  const m = HEX_RE.exec(input.trim());
  return m ? `#${m[1].toUpperCase()}` : null;
}

export function hexToHsv(hex: string): Hsv {
  const n = parseInt((normalizeHex(hex) ?? "#FFFFFF").slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => c / 255);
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
  return { h, s: max === 0 ? 0 : d / max, v: max };
}

export function hsvToHex({ h, s, v }: Hsv): string {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))));
  };
  return `#${[f(5), f(3), f(1)]
    .map((c) => c.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase()}`;
}
