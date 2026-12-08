// The scenes this browser has turned on, kept in localStorage. Scenes stack, so this is a list,
// bottom to top: the last one turned on wins on any light it shares with another.
// A tiny external store so components can read it with useSyncExternalStore.

export type Fade = { sceneId: number; label: string; startedAt: number; durationMs: number };
export type CurrentScene = { activeSceneIds: number[]; fade: Fade | null };

const KEY = "daisy.currentScene";
const EMPTY: CurrentScene = { activeSceneIds: [], fade: null };
const listeners = new Set<() => void>();
let cache: CurrentScene | null = null;

function read(): CurrentScene {
  if (cache) return cache;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
    // Older saves held a single activeSceneId: carry it over. Anything unexpected is dropped.
    const ids: unknown[] = Array.isArray(saved?.activeSceneIds) ? saved.activeSceneIds : [saved?.activeSceneId];
    const fade = saved?.fade;
    cache = {
      activeSceneIds: [...new Set(ids.filter((id): id is number => Number.isInteger(id) && (id as number) > 0))],
      fade:
        fade && Number.isInteger(fade.sceneId) && typeof fade.label === "string" && Number.isFinite(fade.startedAt) && Number.isFinite(fade.durationMs)
          ? fade
          : null,
    };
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
