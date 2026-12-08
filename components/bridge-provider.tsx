"use client";

import { createContext, useCallback, useContext, useMemo, useSyncExternalStore } from "react";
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

type Command = { sceneId: number; sceneName: string; ops: HueOp[]; transitionSec: number; turnOff?: boolean };

type BridgeContextValue = ControllerState & {
  current: CurrentScene;
  /** Publishes one cmd batch and records the scene as current (or clears it when turning off). */
  run: (command: Command) => Promise<boolean>;
  retry: () => void;
  setDemoError: (on: boolean) => void;
};

const BridgeContext = createContext<BridgeContextValue | null>(null);

export function BridgeProvider({ children }: { children: React.ReactNode }) {
  const state = useSyncExternalStore(subscribe, getState, () => SERVER_STATE);
  const current = useSyncExternalStore(currentSceneStore.subscribe, currentSceneStore.get, currentSceneStore.getServer);

  const run = useCallback(async ({ sceneId, sceneName, ops, transitionSec, turnOff }: Command) => {
    try {
      await getController().send(ops);
    } catch {
      return false;
    }
    const now = Date.now();
    const prev = currentSceneStore.get();
    currentSceneStore.set({
      activeSceneId: turnOff ? (prev.activeSceneId === sceneId ? null : prev.activeSceneId) : sceneId,
      activatedAt: turnOff ? prev.activatedAt : now,
      fade: transitionSec > 0
        ? { sceneId, label: `${turnOff ? "Fading out" : "Fading in"} ${sceneName}`, startedAt: now, durationMs: transitionSec * 1000 }
        : null,
    });
    return true;
  }, []);

  const value = useMemo<BridgeContextValue>(
    () => ({
      ...state,
      current,
      run,
      retry: () => getController().retry(),
      setDemoError: (on) => getController().setDemoError(on),
    }),
    [state, current, run],
  );

  return <BridgeContext.Provider value={value}>{children}</BridgeContext.Provider>;
}

export function useBridge() {
  const ctx = useContext(BridgeContext);
  if (!ctx) throw new Error("useBridge must be used inside <BridgeProvider>");
  return ctx;
}
