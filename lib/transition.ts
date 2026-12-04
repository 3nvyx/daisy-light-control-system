// Transition time rules (UC-4): 0..600 s; 1 s steps under 2 min, 15 s steps from 2 to 10 min.

export const MIN_TRANSITION = 0;
export const MAX_TRANSITION = 600;
const FINE_LIMIT = 120;
const COARSE_STEP = 15;

export const TRANSITION_PRESETS = [
  { label: "Instant", seconds: 0 },
  { label: "2 s", seconds: 2 },
  { label: "30 s", seconds: 30 },
  { label: "5 min", seconds: 300 },
] as const;

export function clampTransition(seconds: number): number {
  if (!Number.isFinite(seconds)) return 2;
  return Math.min(MAX_TRANSITION, Math.max(MIN_TRANSITION, Math.round(seconds)));
}

export function stepUp(seconds: number): number {
  const s = clampTransition(seconds);
  if (s < FINE_LIMIT) return s + 1;
  return Math.min(MAX_TRANSITION, Math.floor(s / COARSE_STEP) * COARSE_STEP + COARSE_STEP);
}

export function stepDown(seconds: number): number {
  const s = clampTransition(seconds);
  if (s <= FINE_LIMIT) return Math.max(MIN_TRANSITION, s - 1);
  return Math.max(FINE_LIMIT, Math.ceil(s / COARSE_STEP) * COARSE_STEP - COARSE_STEP);
}

/** 0 → "0 s", 90 → "1 min 30 s", 300 → "5 min". */
export function formatTransition(seconds: number): string {
  const s = clampTransition(seconds);
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  return r ? `${m} min ${r} s` : `${m} min`;
}
