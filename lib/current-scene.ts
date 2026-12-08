// "Current scene" = the last scene this browser activated, kept in localStorage.
// A tiny external store so components can read it with useSyncExternalStore.

export type Fade = { sceneId: number; label: string; startedAt: number; durationMs: number };
export type CurrentScene = { activeSceneId: number | null; activatedAt: number | null; fade: Fade | null };

const KEY = "daisy.currentScene";
const EMPTY: CurrentScene = { activeSceneId: null, activatedAt: null, fade: null };
const listeners = new Set<() => void>();
let cache: CurrentScene | null = null;

function read(): CurrentScene {
  if (cache) return cache;
  try {
    cache = { ...EMPTY, ...JSON.parse(localStorage.getItem(KEY) ?? "null") };
  } catch {
    cache = EMPTY;
  }
  return cache!;
}

export const currentSceneStore = {
  get: read,
  getServer: () => EMPTY,
  subscribe(cb: () => void) {
    listeners.add(cb);
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY) {
        cache = null;
        cb();
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(cb);
      window.removeEventListener("storage", onStorage);
    };
  },
  set(next: CurrentScene) {
    cache = next;
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {}
    for (const l of listeners) l();
  },
};
