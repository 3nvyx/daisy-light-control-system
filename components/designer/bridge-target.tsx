"use client";

import { Check, ChevronDown, Pencil, Router as RouterIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useId, useRef, useState, useTransition } from "react";
import { renameBridge } from "@/app/designer/actions";
import { BridgeProvider } from "@/components/bridge-provider";
import { useBridgeStatus } from "@/components/bridge-status";
import { BRIDGE_COOKIE } from "@/lib/designer/bridge-cookie";
import { LIMITS, type DesignerBridge } from "@/lib/designer/types";
import { cn } from "@/lib/utils";

// The bridge the designer works on, chosen in the Scenes page's menu. It's kept in a cookie so the server
// loads that bridge's lights and scenes, and it decides which lights All On, All Off, Preview and Blink drive.
// None is chosen until the designer picks one.

type Target = {
  bridges: DesignerBridge[];
  /** The chosen bridge, or null when none is. */
  selected: DesignerBridge | null;
  select: (address: string | null) => void;
  /** True while the pages reload for a newly chosen bridge. */
  switching: boolean;
};
const TargetContext = createContext<Target>({ bridges: [], selected: null, select: () => {}, switching: false });

export const useBridgeTarget = () => useContext(TargetContext);

/** Wraps the designer pages: the chosen bridge, and a BridgeProvider that drives it (simulated lights when none). */
export function DesignerBridgeProvider({
  bridges,
  selected: fromServer,
  children,
}: {
  bridges: DesignerBridge[];
  /** The address the server read from the cookie (already checked against `bridges`). */
  selected: string | null;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [switching, startTransition] = useTransition();
  // Shows a new choice at once; follows the server again whenever it sends a different one.
  const [choice, setChoice] = useState(fromServer);
  const [lastFromServer, setLastFromServer] = useState(fromServer);
  if (lastFromServer !== fromServer) {
    setLastFromServer(fromServer);
    setChoice(fromServer);
  }
  const selected = bridges.find((b) => b.address === choice) ?? null;

  const select = (address: string | null) => {
    setChoice(address);
    document.cookie = address
      ? `${BRIDGE_COOKIE}=${encodeURIComponent(address)}; path=/; max-age=31536000; samesite=lax`
      : `${BRIDGE_COOKIE}=; path=/; max-age=0; samesite=lax`;
    startTransition(() => router.refresh());
  };

  return (
    <TargetContext.Provider value={{ bridges, selected, select, switching }}>
      <BridgeProvider bridgeId={selected?.address ?? null}>{children}</BridgeProvider>
    </TargetContext.Provider>
  );
}

/** The bridge menu beside the Scenes heading, styled like the client app's filter menu. Rename lives here too. */
export function BridgeSelect() {
  const { bridges, selected, select, switching } = useBridgeTarget();
  const ref = useRef<HTMLDetailsElement>(null);
  const [renaming, setRenaming] = useState<DesignerBridge | null>(null);
  const legendId = useId();
  useEffect(() => {
    // Close when clicking anywhere outside the menu.
    const close = (e: PointerEvent) => {
      if (ref.current?.open && !ref.current.contains(e.target as Node)) ref.current.open = false;
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);
  const closeMenu = () => {
    if (ref.current) ref.current.open = false;
  };

  if (bridges.length === 0) return <span className="text-[14px] text-muted-foreground">No client has a bridge yet</span>;

  const focusSummary = () => setTimeout(() => ref.current?.querySelector("summary")?.focus(), 0);
  // Buttons, not radios: arrow keys on radios would pick (and reload) every bridge they pass.
  const option = (address: string | null, label: string, hint?: string) => {
    const chosen = (selected?.address ?? null) === address;
    return (
      <button
        key={address ?? "none"}
        type="button"
        aria-pressed={chosen}
        onClick={() => {
          if (!chosen) select(address);
          closeMenu();
          focusSummary();
        }}
        className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl px-2 py-1.5 text-left text-[15px] hover:bg-white/[0.06] focus-visible:bg-white/[0.06] focus-visible:outline-none"
      >
        <span className="min-w-0">
          <span className="block [overflow-wrap:anywhere]">{label}</span>
          {hint && <span className="block text-[12px] text-muted-foreground [overflow-wrap:anywhere]">{hint}</span>}
        </span>
        <Check aria-hidden className={cn("size-4 shrink-0", chosen ? "opacity-100" : "opacity-0")} />
      </button>
    );
  };

  return (
    <>
      <details
        ref={ref}
        className="relative min-w-0 shrink"
        // Close when Tab moves focus out of the menu.
        onBlur={(e) => {
          if (ref.current?.open && !ref.current.contains(e.relatedTarget as Node | null)) closeMenu();
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape" && ref.current?.open) {
            e.stopPropagation();
            closeMenu();
            ref.current.querySelector("summary")?.focus();
          }
        }}
      >
        <summary
          aria-label={selected ? `Bridge: ${selected.name}` : "Choose a bridge"}
          aria-busy={switching || undefined}
          className={cn(
            // No glowing focus outline: a brighter edge shows keyboard focus instead.
            "flex h-11 min-w-0 cursor-pointer list-none items-center gap-2 rounded-full px-4 text-[15px] font-semibold ring-1 transition-colors focus-visible:outline-none focus-visible:ring-white/30 [&::-webkit-details-marker]:hidden",
            selected ? "bg-card text-foreground ring-white/[0.08] hover:bg-card-raised" : "bg-card text-muted-foreground ring-white/[0.08] hover:bg-card-raised hover:text-foreground",
          )}
        >
          <RouterIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          <span className="min-w-0 max-w-[14rem] truncate">{selected?.name ?? "Choose a bridge"}</span>
          <ChevronDown aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        </summary>
        <div className="absolute left-0 top-full z-40 mt-2 flex w-72 flex-col gap-1 rounded-[20px] bg-popover p-2 shadow-[0_12px_40px_rgba(0,0,0,0.6)] ring-1 ring-white/10">
          <div role="group" aria-labelledby={legendId}>
            <p id={legendId} className="px-2 pb-1 text-[12px] font-semibold uppercase tracking-wide text-muted-foreground">
              Bridge
            </p>
            {option(null, "No bridge", "All On, All Off and Preview stay off")}
            {bridges.map((b) => option(b.address, b.name, b.clients.join(", ")))}
          </div>
          {selected && (
            <>
              <div aria-hidden className="mx-2 my-1 h-px bg-white/[0.08]" />
              <button
                type="button"
                onClick={() => {
                  closeMenu();
                  setRenaming(selected);
                }}
                className="flex h-11 items-center gap-3 rounded-xl px-2 text-left text-[15px] hover:bg-white/[0.06] focus-visible:bg-white/[0.06] focus-visible:outline-none"
              >
                <Pencil aria-hidden className="size-4 text-muted-foreground" /> Rename {selected.name}
              </button>
            </>
          )}
        </div>
      </details>
      <RenameBridgeDialog
        bridge={renaming}
        onClose={() => {
          setRenaming(null);
          setTimeout(() => ref.current?.querySelector("summary")?.focus(), 50);
        }}
      />
    </>
  );
}

/** Renames a bridge (every client's HUE_BRIDGE row at that address). Native <dialog>: focus trap and Esc. */
function RenameBridgeDialog({ bridge, onClose }: { bridge: DesignerBridge | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const router = useRouter();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (bridge && !d.open) d.showModal();
    else if (!bridge && d.open) d.close();
  }, [bridge]);
  // Start from the current name each time it opens.
  const [openedFor, setOpenedFor] = useState<DesignerBridge | null>(null);
  if (bridge !== openedFor) {
    setOpenedFor(bridge);
    if (bridge) {
      setName(bridge.name);
      setError(null);
    }
  }

  const trimmed = name.trim();
  const unchanged = trimmed === bridge?.name;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!bridge || busy) return;
    if (!trimmed) return setError("Give the bridge a name.");
    if (unchanged) return onClose();
    setBusy(true);
    setError(null);
    try {
      const result = await renameBridge(bridge.address, trimmed);
      if (!result.ok) return setError(result.error);
      router.refresh();
      onClose();
    } catch {
      setError("Couldn't reach the server. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      onClick={(e) => e.target === e.currentTarget && !busy && onClose()}
      className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-[28px] bg-popover p-0 text-foreground shadow-[0_24px_80px_rgba(0,0,0,0.7)] ring-1 ring-white/10 backdrop:bg-black/60"
    >
      <form onSubmit={save} className="flex flex-col gap-4 p-6">
        <h2 id={titleId} className="text-[20px] font-bold tracking-[-0.01em]">
          Rename bridge
        </h2>
        <label className="flex flex-col gap-2">
          <span className="text-[13px] font-semibold text-muted-foreground">Name</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={LIMITS.bridgeName}
            autoFocus
            className="h-12 rounded-2xl bg-card px-4 text-[16px] ring-1 ring-white/[0.08] focus-visible:outline-2 focus-visible:outline-ring"
          />
        </label>
        {bridge && (
          <p className="text-[13px] text-muted-foreground [overflow-wrap:anywhere]">
            {bridge.address}, used by {bridge.clients.join(", ")}
          </p>
        )}
        {error && (
          <p role="alert" className="rounded-2xl bg-danger-soft px-4 py-3 text-[14px] text-danger">
            {error}
          </p>
        )}
        <div className="mt-2 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="h-11 rounded-full bg-card px-5 text-[15px] font-semibold ring-1 ring-white/[0.08] hover:bg-card-raised disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy || !trimmed}
            className="h-11 rounded-full bg-white px-5 text-[15px] font-semibold text-black hover:bg-white/90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? "Saving" : "Save"}
          </button>
        </div>
      </form>
    </dialog>
  );
}

/** One line under the editor's "Preview on lights": the bridge it drives, and whether it's connected. */
export function BridgePicker() {
  const { selected } = useBridgeTarget();
  const status = useBridgeStatus();
  if (!selected) return <span className="text-[13px] text-muted-foreground">Choose a bridge on the Scenes page</span>;
  return (
    <span
      className="flex items-center gap-1.5 text-[13px] text-muted-foreground [overflow-wrap:anywhere]"
      title={`${selected.address} (${selected.clients.join(", ")})`}
    >
      <span aria-hidden className={cn("size-2 shrink-0 rounded-full", status.dot)} />
      <span>
        On {selected.name}, {status.label.toLowerCase()}
      </span>
    </span>
  );
}
