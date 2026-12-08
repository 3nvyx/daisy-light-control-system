"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

/** Current time, ticking every `ms` while `active` (for countdowns and fades). */
export function useNow(active: boolean, ms = 200) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!active) return;
    const tick = () => setNow(Date.now());
    const raf = requestAnimationFrame(tick);
    const id = setInterval(tick, ms);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(id);
    };
  }, [active, ms]);
  return now;
}

const noopSubscribe = () => () => {};

/** A browser-only value (locale time, greeting) without hydration mismatches. */
export function useClientValue<T extends string | number | boolean | null>(get: () => T, serverValue: T): T {
  return useSyncExternalStore(noopSubscribe, get, () => serverValue);
}

/** Ticks (~20 fps) until `end` (ms epoch) has passed, then stops. Returns 0 before the first tick. */
export function useClockUntil(end: number, ms = 50) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    let id: ReturnType<typeof setTimeout>;
    const tick = () => {
      const t = Date.now();
      setNow(t);
      if (t < end) id = setTimeout(tick, ms);
    };
    id = setTimeout(tick, 0);
    return () => clearTimeout(id);
  }, [end, ms]);
  return now;
}
