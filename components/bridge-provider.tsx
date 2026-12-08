"use client";

import { createContext, useCallback, useContext, useMemo, useSyncExternalStore } from "react";
import { activateScene, deactivateScene, type CommandResult } from "@/app/(client)/actions";
import { BridgeController, type ControllerState } from "@/lib/bridge/controller";
import { localBridgeConfigFromEnv } from "@/lib/bridge/local";
import { mqttConfigFromEnv } from "@/lib/bridge/mqtt";
import type { HueOp } from "@/lib/bridge/types";
import { currentSceneStore, type CurrentScene } from "@/lib/current-scene";

// One controller (and one live connection) per tab, created on first use in the browser.
// NEXT_PUBLIC_LOCAL_BRIDGE_URL (the USB bridge) wins over the MQTT relay when both are set.
let controller: BridgeController | null = null;
const getController = () =>
  (controller ??= new BridgeController(localBridgeConfigFromEnv() ?? mqttConfigFromEnv()));
const subscribe = (cb: () => void) => getController().subscribe(cb);
const getState = () => getController().getState();

const SERVER_STATE: ControllerState = {
  mode: "connecting",
  configured: false,
  transport: null,
  snapshot: { seq: 0, lights: {} },
  error: null,
};

type BridgeContextValue = ControllerState & {
  current: CurrentScene;
  /** Turns one scene on (to the top of the stack) or off. Resolves to an error message, or null when it worked. */
  setScene: (sceneId: number, on: boolean, transitionSec: number) => Promise<string | null>;
  /** All On (`on`, with `stack` every scene to turn on, bottom to top; it becomes the active list) or All Off. */
  setAll: (defaultSceneId: number, on: boolean, transitionSec: number, stack: number[]) => Promise<string | null>;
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

type Step = {
  /** Builds the server request from the active list as it stands when this command's turn comes. */
  request: (active: number[]) => Promise<CommandResult>;
  nextActive: (active: number[]) => number[];
};

/** Asks the server for the ops, publishes them, then updates the active scenes. */
function command({ request, nextActive }: Step): Promise<string | null> {
  return enqueue(async () => {
    const active = currentSceneStore.get().activeSceneIds;
    let result: CommandResult;
    try {
      result = await request(active);
    } catch {
      return "Couldn't load this scene. Try again.";
    }
    if (!result.ok) return result.error;
    try {
      await getController().send(result.ops);
    } catch {
      return "The command didn't reach your Hue Bridge.";
    }
    currentSceneStore.set({ activeSceneIds: nextActive(active) });
    return null;
  });
}

const BridgeContext = createContext<BridgeContextValue | null>(null);

export function BridgeProvider({ children }: { children: React.ReactNode }) {
  const state = useSyncExternalStore(subscribe, getState, () => SERVER_STATE);
  const current = useSyncExternalStore(currentSceneStore.subscribe, currentSceneStore.get, currentSceneStore.getServer);

  const setScene = useCallback(
    (sceneId: number, on: boolean, transitionSec: number) =>
      command(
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
    [],
  );

  const setAll = useCallback(
    (defaultSceneId: number, on: boolean, transitionSec: number, stack: number[]) =>
      command({
        request: () => activateScene(defaultSceneId, transitionSec, on ? stack : []),
        nextActive: () => (on ? stack : []),
      }),
    [],
  );

  const value = useMemo<BridgeContextValue>(
    () => ({
      ...state,
      current,
      setScene,
      setAll,
      sendOps: (ops) => enqueue(() => getController().send(ops)).then(() => true, () => false),
      retry: () => getController().retry(),
      setDemoError: (on) => getController().setDemoError(on),
    }),
    [state, current, setScene, setAll],
  );

  return <BridgeContext.Provider value={value}>{children}</BridgeContext.Provider>;
}

export function useBridge() {
  const ctx = useContext(BridgeContext);
  if (!ctx) throw new Error("useBridge must be used inside <BridgeProvider>");
  return ctx;
}
