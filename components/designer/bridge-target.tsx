"use client";

import { Check, ChevronDown, LoaderCircle, Pencil, Router as RouterIcon, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useEffectEvent,
  useId,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { renameBridge } from "@/app/designer/actions";
import { retryBridge, sendToBridge, SERVER_STATE, useBridgeStates } from "@/components/bridge-provider";
import { bridgeStatusOf, StatusPill, type BridgeStatus } from "@/components/bridge-status";
import type { ControllerState } from "@/lib/bridge/controller";
import type { BridgeSnapshot, HueOp } from "@/lib/bridge/types";
import { BRIDGE_COOKIE, encodeBridgeCookie } from "@/lib/designer/bridge-cookie";
import { LIMITS, type DesignerBridge } from "@/lib/designer/types";
import { cn } from "@/lib/utils";

// The bridges the designer works on, chosen in the Scenes page's bridge menu (any number of them). They're kept
// in a cookie so the server loads those bridges' lights and scenes. Live controls (All On, All Off, Preview,
// Blink) send each light's ops to its own bridge through useLiveBridges. None is chosen until the designer picks.

type Target = {
  bridges: DesignerBridge[];
  /** The chosen bridges, in `bridges` order. */
  selected: DesignerBridge[];
  /** Replaces the selection (saved in the cookie) and reloads the pages for it. */
  select: (addresses: string[]) => void;
  /** True while the pages reload for a new selection. */
  switching: boolean;
};
const TargetContext = createContext<Target>({ bridges: [], selected: [], select: () => {}, switching: false });

export const useBridgeTarget = () => useContext(TargetContext);

/** Wraps the designer pages with the chosen bridges. */
export function DesignerBridgeProvider({
  bridges,
  selected: fromServer,
  children,
}: {
  bridges: DesignerBridge[];
  /** The addresses the server read from the cookie (already checked against `bridges`). */
  selected: string[];
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [switching, startTransition] = useTransition();
  // Shows a new choice at once; follows the server again whenever it sends a different one.
  const serverKey = JSON.stringify(fromServer);
  const [choice, setChoice] = useState(fromServer);
  const [lastServerKey, setLastServerKey] = useState(serverKey);
  if (lastServerKey !== serverKey) {
    setLastServerKey(serverKey);
    setChoice(fromServer);
  }
  const selected = useMemo(() => {
    const chosen = new Set(choice);
    return bridges.filter((b) => chosen.has(b.address));
  }, [bridges, choice]);

  const select = useCallback(
    (addresses: string[]) => {
      setChoice(addresses);
      const value = encodeBridgeCookie(addresses);
      document.cookie = value
        ? `${BRIDGE_COOKIE}=${value}; path=/; max-age=31536000; samesite=lax`
        : `${BRIDGE_COOKIE}=; path=/; max-age=0; samesite=lax`;
      startTransition(() => router.refresh());
    },
    [router],
  );

  const value = useMemo(() => ({ bridges, selected, select, switching }), [bridges, selected, select, switching]);
  return <TargetContext.Provider value={value}>{children}</TargetContext.Provider>;
}

export type LiveBridges = {
  /** Sends raw Hue ops to one bridge, through the tab-wide one-at-a-time queue. False: the lights didn't get them. */
  sendTo: (address: string, ops: HueOp[]) => Promise<boolean>;
  /** The bridge's lights (keyed by HueDeviceID), live or simulated. Empty for an address not passed to the hook. */
  snapshotOf: (address: string) => BridgeSnapshot;
  stateOf: (address: string) => ControllerState;
  statusOf: (address: string) => BridgeStatus;
  /** The status the designer shows: null for a simulated bridge, and before the first connection reports in. */
  shownStatusOf: (address: string) => BridgeStatus | null;
  /** "Try again": reconnects one bridge. */
  retry: (address: string) => void;
};

/**
 * Live connections to several bridges (by address) while mounted, re-rendering when any of them changes.
 * `addresses` is compared by value. `sendTo` and `retry` are stable; the object changes with the bridges' states.
 */
export function useLiveBridges(addresses: string[]): LiveBridges {
  const states = useBridgeStates(addresses);
  return useMemo(() => {
    const stateOf = (address: string) => states.get(address) ?? SERVER_STATE;
    return {
      sendTo: sendToBridge,
      retry: retryBridge,
      stateOf,
      snapshotOf: (address) => stateOf(address).snapshot,
      statusOf: (address) => bridgeStatusOf(stateOf(address)),
      shownStatusOf: (address) => shownStatus(stateOf(address)),
    };
  }, [states]);
}

const SEVERITY = ["Unreachable", "Connecting", "Connected"];

/**
 * The designer shows nothing for a simulated bridge (no relay or board online): only Connected, Connecting and
 * Unreachable. Null for a simulated one, and for the placeholder state before the connection first reports in,
 * so the page doesn't flash "Connecting" on load.
 */
function shownStatus(state: ControllerState): BridgeStatus | null {
  if (state === SERVER_STATE) return null;
  const status = bridgeStatusOf(state);
  return status.label === "Simulated" ? null : status;
}

/**
 * Several bridges' statuses in one: counts worst first ("1 unreachable, 2 connected"), coloured as the worst.
 * Simulated bridges are left out; null when every one is simulated.
 */
function summarize(statuses: (BridgeStatus | null)[]): { text: string; worst: BridgeStatus } | null {
  const sorted = statuses.filter((s): s is BridgeStatus => s !== null).sort((a, b) => SEVERITY.indexOf(a.label) - SEVERITY.indexOf(b.label));
  if (sorted.length === 0) return null;
  const counts = new Map<string, number>();
  for (const s of sorted) counts.set(s.label, (counts.get(s.label) ?? 0) + 1);
  const text =
    counts.size === 1 && sorted.length === statuses.length && statuses.length > 1
      ? `all ${sorted[0].label.toLowerCase()}`
      : [...counts].map(([label, n]) => `${n} ${label.toLowerCase()}`).join(", ");
  return { text, worst: sorted[0] };
}

/** "Client, Client +N more": clients matching the search first, so a match is never hidden in the count. */
function clientsLine(clients: string[], q: string): string {
  if (clients.length === 0) return "No clients";
  const ordered = q ? [...clients.filter((c) => c.toLowerCase().includes(q)), ...clients.filter((c) => !c.toLowerCase().includes(q))] : clients;
  return ordered.length <= 2 ? ordered.join(", ") : `${ordered.slice(0, 2).join(", ")} +${ordered.length - 2} more`;
}

const PANEL_MAX = 384;

/** The bridge menu's button, so an empty state elsewhere on the page can open it. */
export const BRIDGE_SELECT_ID = "designer-bridge-select";

/**
 * The bridge menu beside the Scenes heading: a searchable multi-select. Taps toggle bridges in a draft; the
 * selection is applied (one reload) when the menu closes, by Done, Esc, an outside tap or tabbing away.
 */
export function BridgeSelect() {
  const { bridges, selected, select, switching } = useBridgeTarget();
  const live = useLiveBridges(selected.map((b) => b.address));
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<ReadonlySet<string>>(new Set());
  const [query, setQuery] = useState("");
  const [shift, setShift] = useState(0);
  const [renaming, setRenaming] = useState<DesignerBridge | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const renameOpener = useRef<HTMLElement | null>(null);
  const panelId = useId();
  const listLabelId = useId();

  function openMenu() {
    setDraft(new Set(selected.map((b) => b.address)));
    setQuery("");
    // Keep the panel on screen when the button sits near the right edge (narrow screens).
    const r = triggerRef.current?.getBoundingClientRect();
    if (r) setShift(Math.min(0, window.innerWidth - 16 - r.left - Math.min(PANEL_MAX, window.innerWidth - 32)));
    setOpen(true);
  }

  function closeMenu(focusTrigger: boolean) {
    setOpen(false);
    const next = bridges.filter((b) => draft.has(b.address)).map((b) => b.address);
    if (JSON.stringify(next) !== JSON.stringify(selected.map((b) => b.address))) select(next);
    if (focusTrigger) triggerRef.current?.focus();
  }

  const onOutsidePointer = useEffectEvent((e: PointerEvent) => {
    if (open && !renaming && !rootRef.current?.contains(e.target as Node)) closeMenu(false);
  });
  useEffect(() => {
    const listener = (e: PointerEvent) => onOutsidePointer(e);
    document.addEventListener("pointerdown", listener);
    return () => document.removeEventListener("pointerdown", listener);
  }, []);

  useEffect(() => {
    if (!open) return;
    // A hardware keyboard and mouse: type to search at once. Touch: don't pop the on-screen keyboard up.
    if (window.matchMedia("(pointer: fine)").matches) searchRef.current?.focus();
    else panelRef.current?.focus();
  }, [open]);

  if (bridges.length === 0) return <span className="text-[14px] text-muted-foreground">No client has a bridge yet</span>;

  const q = query.trim().toLowerCase();
  const filtered = q
    ? bridges.filter(
        (b) => b.name.toLowerCase().includes(q) || b.address.toLowerCase().includes(q) || b.clients.some((c) => c.toLowerCase().includes(q)),
      )
    : bridges;
  const allShownSelected = filtered.length > 0 && filtered.every((b) => draft.has(b.address));
  const allLabel = q
    ? `${allShownSelected ? "Deselect" : "Select"} ${filtered.length} shown`
    : allShownSelected
      ? "Deselect all"
      : "Select all";
  const applied = new Set(selected.map((b) => b.address));

  const toggle = (address: string) =>
    setDraft((d) => {
      const next = new Set(d);
      if (!next.delete(address)) next.add(address);
      return next;
    });
  const toggleAllShown = () =>
    setDraft((d) => {
      const next = new Set(d);
      for (const b of filtered) {
        if (allShownSelected) next.delete(b.address);
        else next.add(b.address);
      }
      return next;
    });

  const label = selected.length === 0 ? "Choose bridges" : selected.length === 1 ? selected[0].name : `${selected.length} bridges`;
  const triggerLabel =
    selected.length === 0 ? "Choose bridges" : selected.length === 1 ? `Bridge: ${selected[0].name}` : `${selected.length} bridges selected`;

  return (
    <div
      ref={rootRef}
      className="relative min-w-0 max-w-full"
      // Close when Tab moves focus out of the menu (not into the rename dialog, which lives inside it).
      onBlur={(e) => {
        if (open && !renaming && e.relatedTarget && !rootRef.current?.contains(e.relatedTarget as Node)) closeMenu(false);
      }}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !open || renaming) return;
        e.preventDefault();
        e.stopPropagation();
        // First Esc clears the search, the next closes.
        if (query && e.target === searchRef.current) setQuery("");
        else closeMenu(true);
      }}
    >
      <button
        ref={triggerRef}
        id={BRIDGE_SELECT_ID}
        type="button"
        aria-label={triggerLabel}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-haspopup="dialog"
        aria-busy={switching || undefined}
        onClick={() => (open ? closeMenu(false) : openMenu())}
        className={cn(
          // No glowing focus outline: a brighter edge shows keyboard focus instead.
          "flex min-h-11 min-w-0 max-w-full items-center gap-2 rounded-full bg-card px-4 py-2 text-[15px] font-semibold ring-1 ring-white/[0.08] transition-colors hover:bg-card-raised focus-visible:outline-none focus-visible:ring-white/30",
          selected.length === 0 ? "text-muted-foreground hover:text-foreground" : "text-foreground",
          open && "bg-card-raised ring-white/20",
        )}
      >
        <RouterIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0 text-left [overflow-wrap:anywhere]">{label}</span>
        {switching ? (
          <LoaderCircle aria-hidden className="size-4 shrink-0 animate-spin text-muted-foreground motion-reduce:animate-none" />
        ) : (
          <ChevronDown aria-hidden className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
        )}
      </button>

      {open && (
        <div
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-label="Choose bridges"
          tabIndex={-1}
          style={{ left: shift }}
          className="absolute top-full z-40 mt-2 flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2 rounded-[20px] bg-popover p-2 shadow-[0_12px_40px_rgba(0,0,0,0.6)] ring-1 ring-white/10 focus-visible:outline-none"
        >
          <label className="relative block">
            <span className="sr-only">Search bridges and clients</span>
            <Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              ref={searchRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search bridges or clients"
              // 16 px stops iPad Safari zooming in on focus.
              className="h-11 w-full rounded-xl bg-card pl-10 pr-3 text-[16px] ring-1 ring-white/[0.08] placeholder:text-muted-foreground focus-visible:outline-none focus:ring-white/25"
            />
          </label>

          <div className="flex items-center justify-between gap-2 pl-2">
            <p id={listLabelId} className="text-[13px] font-semibold text-muted-foreground">
              {q ? `${filtered.length} of ${bridges.length} bridges` : `${bridges.length} bridge${bridges.length === 1 ? "" : "s"}`}
            </p>
            {filtered.length > 0 && (
              <button
                type="button"
                onClick={toggleAllShown}
                className="min-h-11 rounded-full px-3 text-[14px] font-semibold text-foreground hover:bg-white/[0.06] focus-visible:outline-2 focus-visible:outline-ring"
              >
                {allLabel}
              </button>
            )}
          </div>

          <ul role="group" aria-labelledby={listLabelId} className="-mx-1 max-h-[min(22rem,45vh)] overflow-y-auto overscroll-contain px-1">
            {filtered.map((b) => {
              const on = draft.has(b.address);
              const status = applied.has(b.address) ? live.shownStatusOf(b.address) : null;
              const addressMatch = q && b.name !== b.address && !b.name.toLowerCase().includes(q) && b.address.toLowerCase().includes(q);
              return (
                <li key={b.address} className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggle(b.address)}
                    className="flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-white/[0.06] focus-visible:bg-white/[0.06] focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    <span
                      aria-hidden
                      className={cn(
                        "flex size-5 shrink-0 items-center justify-center rounded-md ring-1 transition-colors",
                        on ? "bg-white text-black ring-white" : "ring-white/30",
                      )}
                    >
                      {on && <Check className="size-3.5" strokeWidth={3} />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-medium [overflow-wrap:anywhere]">{b.name}</span>
                      <span className="block text-[12px] text-muted-foreground [overflow-wrap:anywhere]">{clientsLine(b.clients, q)}</span>
                      {addressMatch && <span className="block text-[12px] text-muted-foreground [overflow-wrap:anywhere]">{b.address}</span>}
                    </span>
                    {status && (
                      <span className="flex shrink-0 items-center gap-1.5 text-[12px] text-muted-foreground">
                        <span aria-hidden className={cn("size-2 rounded-full", status.dot)} />
                        {status.label}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    aria-label={`Rename ${b.name}`}
                    onClick={(e) => {
                      renameOpener.current = e.currentTarget;
                      setRenaming(b);
                    }}
                    className="flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-white/[0.06] hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    <Pencil aria-hidden className="size-4" />
                  </button>
                </li>
              );
            })}
            {filtered.length === 0 && (
              <li className="px-2 py-6 text-center text-[14px] text-muted-foreground [overflow-wrap:anywhere]">No bridges match “{query.trim()}”.</li>
            )}
          </ul>

          <div className="flex items-center justify-between gap-3 border-t border-white/[0.08] pl-2 pt-2">
            <p aria-live="polite" className="text-[13px] text-muted-foreground">
              {draft.size === 0 ? "None selected" : `${draft.size} selected`}
            </p>
            <button
              type="button"
              onClick={() => closeMenu(true)}
              className="h-11 rounded-full bg-white px-5 text-[15px] font-semibold text-black hover:bg-white/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              Done
            </button>
          </div>
        </div>
      )}

      <RenameBridgeDialog
        bridge={renaming}
        onClose={() => {
          setRenaming(null);
          setTimeout(() => (renameOpener.current?.isConnected ? renameOpener.current : triggerRef.current)?.focus(), 50);
        }}
      />
    </div>
  );
}

/** The chosen bridges' live status beside the Scenes heading: one bridge's chip, or a summary for several. */
export function SelectedBridgesStatus() {
  const { selected } = useBridgeTarget();
  const live = useLiveBridges(selected.map((b) => b.address));
  if (selected.length === 0) return null;
  if (selected.length === 1) {
    const { address } = selected[0];
    const status = live.shownStatusOf(address);
    if (!status) return null;
    return <StatusPill status={status} onRetry={live.stateOf(address).error ? () => live.retry(address) : undefined} />;
  }
  const statuses = selected.map((b) => live.shownStatusOf(b.address));
  const summary = summarize(statuses);
  if (!summary) return null;
  const failing = selected.filter((b) => live.stateOf(b.address).error);
  const status: BridgeStatus = {
    ...summary.worst,
    label: summary.text[0].toUpperCase() + summary.text.slice(1),
    detail: selected
      .flatMap((b, i) => (statuses[i] ? [`${b.name}: ${statuses[i]?.label.toLowerCase()}`] : []))
      .join(". "),
  };
  return (
    <StatusPill
      status={status}
      onRetry={failing.length ? () => failing.forEach((b) => live.retry(b.address)) : undefined}
      retryLabel={failing.length > 1 ? "Reconnect all" : "Reconnect"}
    />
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
