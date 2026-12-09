"use client";

import { createContext, useCallback, useContext, useMemo, useSyncExternalStore } from "react";
import { activateScene, deactivateScene, type CommandResult } from "@/app/(client)/actions";
import { BridgeController, type ControllerState } from "@/lib/bridge/controller";
import { localBridgeConfigFromEnv } from "@/lib/bridge/local";
import { mqttConfigFromEnv } from "@/lib/bridge/mqtt";
import type { HueOp } from "@/lib/bridge/types";
import { currentSceneStore, type CurrentScene, type CurrentSceneStore } from "@/lib/current-scene";

// One controller (and one live connection) per bridge, per tab, created on first use in the browser.
// The MQTT relay reaches a bridge by its ID, which comes from the client's HUE_BRIDGE.BridgeAddress.
// NEXT_PUBLIC_LOCAL_BRIDGE_URL (a bridge on this computer, e.g. the ESP32 over USB) wins over the relay
// when set: it is the one bridge plugged in here, so every screen uses it whatever bridge it asks for.
// A controller nothing has subscribed to for IDLE_MS is closed, so switching bridges doesn't leave connections open.
const IDLE_MS = 10_000;
type Entry = { controller: BridgeController; users: number; idle: ReturnType<typeof setTimeout> | null };
const controllers = new Map<string, Entry>();

/** Which bridge a screen really talks to: "local", "mqtt:<id>", or "none" (no bridge, simulated lights). */
export function bridgeKey(bridgeId: string | null): string {
  if (localBridgeConfigFromEnv()) return "local";
  return bridgeId && mqttConfigFromEnv() ? `mqtt:${bridgeId}` : "none";
}

/**
 * The designer's key for a bridge address. Like bridgeKey, except that without a relay each address gets its
 * own simulated bridge (the designer drives several at once; two bridges' light "1" are different lights).
 */
export function liveBridgeKey(address: string): string {
  if (localBridgeConfigFromEnv()) return "local";
  return mqttConfigFromEnv() ? `mqtt:${address}` : `sim:${address}`;
}

function closeWhenIdle(key: string, entry: Entry) {
  if (entry.idle) clearTimeout(entry.idle);
  entry.idle = setTimeout(() => {
    if (entry.users > 0 || controllers.get(key) !== entry) return;
    entry.controller.close();
    controllers.delete(key);
  }, IDLE_MS);
}

function entryFor(key: string, bridgeId: string | null): Entry {
  let entry = controllers.get(key);
  if (!entry) {
    const mqtt = mqttConfigFromEnv();
    const config = key === "local" ? localBridgeConfigFromEnv() : key.startsWith("mqtt:") && mqtt && bridgeId ? { ...mqtt, bridgeId } : null;
    entry = { controller: new BridgeController(config), users: 0, idle: null };
    controllers.set(key, entry);
    // Read but never subscribed to (e.g. a first render that switched bridge at once): close it too.
    closeWhenIdle(key, entry);
  }
  return entry;
}

/** Subscribes to a bridge's controller, keeping it open while anything is subscribed. */
function subscribeTo(key: string, bridgeId: string | null, cb: () => void) {
  const entry = entryFor(key, bridgeId);
  entry.users += 1;
  if (entry.idle) clearTimeout(entry.idle);
  entry.idle = null;
  const unsubscribe = entry.controller.subscribe(cb);
  return () => {
    unsubscribe();
    entry.users -= 1;
    if (entry.users <= 0) closeWhenIdle(key, entry);
  };
}

/** The state before a bridge's controller exists (server render, or an address nothing tracks). */
export const SERVER_STATE: ControllerState = {
  mode: "connecting",
  configured: false,
  transport: null,
  snapshot: { seq: 0, lights: {} },
  error: null,
};

type BridgeContextValue = ControllerState & {
  /** The bridge this provider was given (a BridgeAddress), or null for none. */
  bridgeId: string | null;
  current: CurrentScene;
  /** Turns one scene on (to the top of the stack) or off. Resolves to an error message, or null when it worked. */
  setScene: (sceneId: number, on: boolean, transitionSec: number) => Promise<string | null>;
  /**
   * Runs a Default Scene: All On (every light full brightness, near-white) or All Off. Either way every
   * light now shows the default, not a scene, so the active list is cleared.
   */
  setAll: (defaultSceneId: number, transitionSec: number) => Promise<string | null>;
  /**
   * Sends raw Hue ops straight to the lights without touching the client's active scenes.
   * For the designer's "Preview on lights" and Blink. Resolves false if the lights didn't get them.
   */
  sendOps: (ops: HueOp[]) => Promise<boolean>;
  retry: () => void;
  setDemoError: (on: boolean) => void;
};

// Commands run one at a time, across every screen in the tab, so each one reads the active list
// as the previous command left it (two quick toggles can't each restore the other's lights).
let queue: Promise<unknown> = Promise.resolve();
function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const next = queue.then(task, task);
  queue = next.catch(() => {});
  return next;
}

/** Sends raw Hue ops to one designer bridge (by address), through the shared one-at-a-time queue. */
export function sendToBridge(address: string, ops: HueOp[]): Promise<boolean> {
  return enqueue(() => entryFor(liveBridgeKey(address), address).controller.send(ops)).then(
    () => true,
    () => false,
  );
}

/** "Try again" for one designer bridge. */
export function retryBridge(address: string) {
  entryFor(liveBridgeKey(address), address).controller.retry();
}

const NO_STATES: ReadonlyMap<string, ControllerState> = new Map();

/** An external store over several bridges' controllers. `get` returns the same map until one state changes. */
function statesStore(list: string[]) {
  let last: { states: ControllerState[]; map: ReadonlyMap<string, ControllerState> } | null = null;
  return {
    subscribe: (cb: () => void) => {
      const offs = list.map((a) => subscribeTo(liveBridgeKey(a), a, cb));
      return () => offs.forEach((off) => off());
    },
    get: () => {
      const states = list.map((a) => entryFor(liveBridgeKey(a), a).controller.getState());
      if (last && last.states.every((s, i) => s === states[i])) return last.map;
      last = { states, map: new Map(list.map((a, i) => [a, states[i]])) };
      return last.map;
    },
  };
}

/**
 * The live state of several designer bridges (by address), re-rendering when any of them changes. Keeps a
 * connection open to each while mounted. `addresses` is compared by value. The map only changes identity
 * when one of the states does.
 */
export function useBridgeStates(addresses: string[]): ReadonlyMap<string, ControllerState> {
  const id = JSON.stringify([...new Set(addresses)]);
  const store = useMemo(() => statesStore(JSON.parse(id) as string[]), [id]);
  return useSyncExternalStore(store.subscribe, store.get, () => NO_STATES);
}

type Step = {
  /** Builds the server request from the active list as it stands when this command's turn comes. */
  request: (active: number[]) => Promise<CommandResult>;
  nextActive: (active: number[]) => number[];
};

/** Asks the server for the ops, publishes them, then updates the active scenes on that bridge. */
function command(controller: BridgeController, store: CurrentSceneStore, { request, nextActive }: Step): Promise<string | null> {
  return enqueue(async () => {
    const active = store.get().activeSceneIds;
    let result: CommandResult;
    try {
      result = await request(active);
    } catch {
      return "Couldn't load this scene. Try again.";
    }
    if (!result.ok) return result.error;
    try {
      await controller.send(result.ops);
    } catch {
      return "The command didn't reach your Hue Bridge.";
    }
    store.set({ activeSceneIds: nextActive(active) });
    return null;
  });
}

const BridgeContext = createContext<BridgeContextValue | null>(null);

/** `bridgeId`: the bridge to drive (a HUE_BRIDGE.BridgeAddress). Null: no bridge, the lights are simulated. */
export function BridgeProvider({ bridgeId = null, children }: { bridgeId?: string | null; children: React.ReactNode }) {
  const key = bridgeKey(bridgeId);
  // Created lazily so the server render never opens a connection.
  const controller = useCallback(() => entryFor(key, bridgeId).controller, [key, bridgeId]);
  const store = useMemo(() => currentSceneStore(key), [key]);
  const subscribe = useCallback((cb: () => void) => subscribeTo(key, bridgeId, cb), [key, bridgeId]);
  const getState = useCallback(() => controller().getState(), [controller]);
  const state = useSyncExternalStore(subscribe, getState, () => SERVER_STATE);
  const current = useSyncExternalStore(store.subscribe, store.get, store.getServer);

  const setScene = useCallback(
    (sceneId: number, on: boolean, transitionSec: number) =>
      command(
        controller(),
        store,
        on
          ? {
              request: () => activateScene(sceneId, transitionSec),
              nextActive: (active) => [...active.filter((id) => id !== sceneId), sceneId],
            }
          : {
              request: (active) => deactivateScene(sceneId, transitionSec, active.filter((id) => id !== sceneId)),
              nextActive: (active) => active.filter((id) => id !== sceneId),
            },
      ),
    [controller, store],
  );

  const setAll = useCallback(
    (defaultSceneId: number, transitionSec: number) =>
      command(controller(), store, {
        // The server picks All On or All Off from the scene itself.
        request: () => activateScene(defaultSceneId, transitionSec),
        nextActive: () => [],
      }),
    [controller, store],
  );

  const value = useMemo<BridgeContextValue>(
    () => ({
      ...state,
      bridgeId,
      current,
      setScene,
      setAll,
      sendOps: (ops) => enqueue(() => controller().send(ops)).then(() => true, () => false),
      retry: () => controller().retry(),
      setDemoError: (on) => controller().setDemoError(on),
    }),
    [state, bridgeId, current, controller, setScene, setAll],
  );

  return <BridgeContext.Provider value={value}>{children}</BridgeContext.Provider>;
}

export function useBridge() {
  const ctx = useContext(BridgeContext);
  if (!ctx) throw new Error("useBridge must be used inside <BridgeProvider>");
  return ctx;
}
