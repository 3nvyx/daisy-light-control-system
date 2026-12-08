// The scenes this browser has turned on, per bridge, kept in localStorage. Scenes stack, so this is a list,
// bottom to top: the last one turned on wins on any light it shares with another.
// Tiny external stores (one per bridge) so components can read them with useSyncExternalStore.

export type CurrentScene = { activeSceneIds: number[] };

/** The single list saved before lists were kept per bridge. Its bridge is unknown, so it is dropped, not reused. */
const LEGACY_KEY = "daisy.currentScene";
const EMPTY: CurrentScene = { activeSceneIds: [] };

export type CurrentSceneStore = {
  get: () => CurrentScene;
  getServer: () => CurrentScene;
  subscribe: (cb: () => void) => () => void;
  set: (next: CurrentScene) => void;
};

function parse(raw: string | null): CurrentScene {
  const saved = JSON.parse(raw ?? "null");
  // Older saves held a single activeSceneId: carry it over. Anything unexpected is dropped.
  const ids: unknown[] = Array.isArray(saved?.activeSceneIds) ? saved.activeSceneIds : [saved?.activeSceneId];
  return { activeSceneIds: [...new Set(ids.filter((id): id is number => Number.isInteger(id) && (id as number) > 0))] };
}

function createStore(bridgeKey: string): CurrentSceneStore {
  const key = `daisy.currentScene:${bridgeKey}`;
  const listeners = new Set<() => void>();
  let cache: CurrentScene | null = null;
  const read = (): CurrentScene => {
    if (cache) return cache;
    try {
      localStorage.removeItem(LEGACY_KEY);
      cache = parse(localStorage.getItem(key));
    } catch {
      cache = EMPTY;
    }
    return cache;
  };
  return {
    get: read,
    getServer: () => EMPTY,
    subscribe(cb) {
      listeners.add(cb);
      const onStorage = (e: StorageEvent) => {
        if (e.key === key) {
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
    set(next) {
      cache = next;
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {}
      for (const l of listeners) l();
    },
  };
}

const stores = new Map<string, CurrentSceneStore>();

/** The active scenes on one bridge (see bridgeKey in components/bridge-provider.tsx). */
export function currentSceneStore(bridgeKey: string): CurrentSceneStore {
  let store = stores.get(bridgeKey);
  if (!store) stores.set(bridgeKey, (store = createStore(bridgeKey)));
  return store;
}
