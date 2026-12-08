"use client";

import { useState, useSyncExternalStore } from "react";
import { liveBridgeKey, sendToBridge } from "@/components/bridge-provider";
import { useBridgeTarget } from "@/components/designer/bridge-target";
import { sceneSwitchOps } from "@/app/designer/actions";
import type { DesignerSceneSummary } from "@/lib/designer/types";
import { cn } from "@/lib/utils";

// Which scene the designer last turned on from a card, per bridge address. One scene is on per bridge: turning a
// scene on shows exactly that scene on its bridges, so it replaces whatever was on there. Kept in localStorage so
// it survives a reload; it's this browser's memory, not read back from the lights.

type OnByBridge = Readonly<Record<string, number>>;

const KEY = "daisy.designer.sceneOn";
const EMPTY: OnByBridge = {};
const listeners = new Set<() => void>();
let cache: OnByBridge | null = null;

function read(): OnByBridge {
  if (cache) return cache;
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    cache =
      parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? Object.fromEntries(Object.entries(parsed).filter(([, id]) => Number.isInteger(id) && (id as number) > 0))
        : EMPTY;
  } catch {
    cache = EMPTY;
  }
  return cache ?? EMPTY;
}

function write(next: OnByBridge) {
  cache = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {}
  listeners.forEach((cb) => cb());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY || e.key === null) {
      cache = null;
      cb();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

/** All On or All Off replaced whatever was on these bridges: no scene's switch is on there any more. */
export function forgetSceneOn(addresses: string[]) {
  const gone = new Set(addresses);
  const current = Object.entries(read());
  const next = current.filter(([address]) => !gone.has(address));
  if (next.length < current.length) write(Object.fromEntries(next));
}

const useOnByBridge = () => useSyncExternalStore(subscribe, read, () => EMPTY);

/**
 * The on/off switch on a scene card, as on the client's home tiles. Shown for the designer's own scenes that have
 * lights on a chosen bridge. On sends the scene to each of those bridges; Off turns its lights off.
 */
export function SceneSwitch({ scene, onError, className }: { scene: DesignerSceneSummary; onError: (message: string | null) => void; className?: string }) {
  const { selected } = useBridgeTarget();
  const onByBridge = useOnByBridge();
  const [busy, setBusy] = useState(false);
  const chosen = new Set(selected.map((b) => b.address));
  const addresses = scene.bridgeAddresses.filter((a) => chosen.has(a));
  if (scene.isDefault || scene.lightCount === 0 || addresses.length === 0) return null;

  const on = addresses.every((a) => onByBridge[a] === scene.sceneId);
  const nameOf = (address: string) => selected.find((b) => b.address === address)?.name ?? address;

  async function toggle() {
    const next = !on;
    setBusy(true);
    onError(null);
    try {
      const r = await sceneSwitchOps(scene.sceneId, next);
      if (!r.ok) return onError(r.error);
      // Bridges that resolve to the same connection (a local test board) get one bridge's commands, not each in turn.
      const seen = new Set<string>();
      const targets = r.value.filter(({ address }) => !seen.has(liveBridgeKey(address)) && !!seen.add(liveBridgeKey(address)));
      const results = await Promise.all(targets.map(({ address, ops }) => sendToBridge(address, ops)));
      // A bridge counts as reached when its connection got the commands, even if another address on the same
      // connection sent them: the on/off memory treats addresses that share a connection as one.
      const reachedKeys = new Set(targets.filter((_, i) => results[i]).map((t) => liveBridgeKey(t.address)));
      const reached = r.value.filter(({ address }) => reachedKeys.has(liveBridgeKey(address))).map((t) => t.address);
      const missed = targets.filter((_, i) => !results[i]).map((t) => nameOf(t.address));
      // Remembered only when every bridge answered: after a partial failure the switch stays as it was, so the next
      // tap retries the same action (sending on or off twice is harmless) instead of flipping the other way.
      if (missed.length === 0 && reached.length > 0) {
        const updated: Record<string, number> = { ...read() };
        for (const a of reached) {
          if (next) updated[a] = scene.sceneId;
          else if (updated[a] === scene.sceneId) delete updated[a];
        }
        write(updated);
      }
      if (missed.length > 0)
        onError(
          missed.length === targets.length
            ? `The lights didn't get that. Check the bridge${targets.length === 1 ? "" : "s"} and try again.`
            : `The lights on ${missed.join(", ")} didn't get that. Check ${missed.length === 1 ? "that bridge" : "those bridges"} and try again.`,
        );
    } catch {
      onError("Couldn't reach the server. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={`${scene.name} on the lights`}
      aria-busy={busy || undefined}
      // aria-disabled, not disabled: a disabled button drops keyboard focus mid-toggle.
      aria-disabled={busy || undefined}
      onClick={busy ? undefined : toggle}
      className={cn("group flex h-11 w-[60px] items-center justify-center rounded-full aria-disabled:cursor-progress", className)}
    >
      <span
        className={cn(
          "flex h-[30px] w-[52px] items-center rounded-full p-[3px] transition-colors",
          on ? "bg-white" : "bg-black/55 ring-1 ring-white/40 backdrop-blur-sm",
        )}
      >
        <span
          className={cn(
            "size-6 rounded-full shadow transition-transform duration-200 motion-reduce:transition-none",
            on ? "translate-x-[22px] bg-black" : "translate-x-0 bg-white",
          )}
        />
      </span>
    </button>
  );
}
