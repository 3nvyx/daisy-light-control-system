"use client";

import { createContext, useContext, useSyncExternalStore } from "react";
import { BridgeProvider } from "@/components/bridge-provider";
import type { DesignerBridge } from "@/lib/designer/types";

// Which client bridge the designer's "Preview on lights" and Blink drive. The choice is kept in
// localStorage so it survives reloads; until it is read (and on the server) the first bridge is used.
const KEY = "daisy.designerBridge";
const listeners = new Set<() => void>();
const saved = {
  get: () => {
    try {
      return localStorage.getItem(KEY);
    } catch {
      return null;
    }
  },
  subscribe(cb: () => void) {
    listeners.add(cb);
    const onStorage = (e: StorageEvent) => e.key === KEY && cb();
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(cb);
      window.removeEventListener("storage", onStorage);
    };
  },
  set(address: string) {
    try {
      localStorage.setItem(KEY, address);
    } catch {}
    for (const l of listeners) l();
  },
};

type Target = { bridges: DesignerBridge[]; selected: string | null; select: (address: string) => void };
const TargetContext = createContext<Target>({ bridges: [], selected: null, select: () => {} });

/** Wraps the designer pages in a BridgeProvider for the chosen bridge. */
export function DesignerBridgeProvider({ bridges, children }: { bridges: DesignerBridge[]; children: React.ReactNode }) {
  const chosen = useSyncExternalStore(saved.subscribe, saved.get, () => null);
  const selected = bridges.find((b) => b.address === chosen)?.address ?? bridges[0]?.address ?? null;
  return (
    <TargetContext.Provider value={{ bridges, selected, select: saved.set }}>
      <BridgeProvider bridgeId={selected}>{children}</BridgeProvider>
    </TargetContext.Provider>
  );
}

const describe = (b: DesignerBridge) => `${b.address} (${b.clients.join(", ")})`;

/** One line under "Preview on lights": the bridge it drives, as a menu when there is more than one. */
export function BridgePicker() {
  const { bridges, selected, select } = useContext(TargetContext);
  if (bridges.length === 0) return <span className="text-[13px] text-muted-foreground">No client has a bridge yet</span>;
  if (bridges.length === 1)
    return (
      <span className="truncate text-[13px] text-muted-foreground" title={describe(bridges[0])}>
        On {bridges[0].address}
      </span>
    );
  return (
    <label className="flex min-w-0 items-center gap-1 text-[13px] text-muted-foreground">
      On
      <select
        value={selected ?? ""}
        onChange={(e) => select(e.target.value)}
        aria-label="Bridge to preview on"
        className="min-w-0 max-w-[16rem] truncate rounded-lg bg-transparent py-0.5 font-semibold text-foreground hover:bg-white/[0.06] focus-visible:outline-2"
      >
        {bridges.map((b) => (
          <option key={b.address} value={b.address} className="bg-popover">
            {describe(b)}
          </option>
        ))}
      </select>
    </label>
  );
}
