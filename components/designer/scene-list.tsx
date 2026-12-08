"use client";

import { Check, ListFilter, Lock, Plus, Router as RouterIcon, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { deleteScene, duplicateScene, setSceneLocked } from "@/app/designer/actions";
import { AllLightsButtons } from "@/components/designer/all-lights";
import { BRIDGE_SELECT_ID, BridgeSelect, SelectedBridgesStatus, useBridgeTarget } from "@/components/designer/bridge-target";
import { ConfirmDialog } from "@/components/designer/confirm-dialog";
import { AssignDialog, type ClientOption } from "@/components/designer/assign-dialog";
import { SceneTile, type TileAction } from "@/components/designer/scene-tile";
import { BTN_PRIMARY, ErrorAlert } from "@/components/designer/ui";
import type { DesignerSceneSummary } from "@/lib/designer/types";
import { cn } from "@/lib/utils";

type Filter = "all" | "locked" | "unassigned";
const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "All scenes" },
  { value: "locked", label: "Locked" },
  { value: "unassigned", label: "Not assigned" },
];

/** The Filter button beside search: its label shows the active filter, the menu picks one. Closes on outside tap, Esc, or a choice. */
function FilterMenu({ value, onChange }: { value: Filter; onChange: (f: Filter) => void }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (ref.current?.open && !ref.current.contains(e.target as Node)) ref.current.open = false;
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, []);
  const active = value !== "all";
  return (
    <details
      ref={ref}
      className="relative shrink-0"
      onKeyDown={(e) => {
        if (e.key === "Escape" && ref.current?.open) {
          e.stopPropagation();
          ref.current.open = false;
          ref.current.querySelector("summary")?.focus();
        }
      }}
    >
      <summary
        aria-label={`Filter scenes, showing ${FILTERS.find((f) => f.value === value)?.label}`}
        className={cn(
          "flex h-11 cursor-pointer list-none items-center gap-2 rounded-full px-4 text-[15px] font-semibold ring-1 transition-colors [&::-webkit-details-marker]:hidden",
          active ? "bg-white text-black ring-white" : "bg-card ring-white/[0.08] hover:bg-card-raised",
        )}
      >
        <ListFilter aria-hidden className="size-[18px]" />
        {active ? FILTERS.find((f) => f.value === value)?.label : "Filter"}
      </summary>
      <div
        role="group"
        aria-label="Show"
        className="absolute left-0 top-full z-40 mt-2 flex w-56 flex-col rounded-[20px] bg-popover p-2 shadow-[0_12px_40px_rgba(0,0,0,0.6)] ring-1 ring-white/10"
      >
        {FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            aria-pressed={value === f.value}
            onClick={() => {
              onChange(f.value);
              if (ref.current) ref.current.open = false;
            }}
            className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-[15px] hover:bg-white/[0.06]"
          >
            <Check aria-hidden className={cn("size-[18px]", value === f.value ? "opacity-100" : "opacity-0")} />
            {f.label}
          </button>
        ))}
      </div>
    </details>
  );
}

/** M2: every scene the designer can assign, with search, a filter, and per-scene actions. */
export function SceneList({ scenes, clients }: { scenes: DesignerSceneSummary[]; clients: ClientOption[] }) {
  const router = useRouter();
  const { bridges, selected } = useBridgeTarget();
  const hasBridge = selected.length > 0;
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [, startTransition] = useTransition();
  const [assigning, setAssigning] = useState<DesignerSceneSummary | null>(null);
  const [deleting, setDeleting] = useState<DesignerSceneSummary | null>(null);
  // Deleted here: hidden at once instead of waiting for the refreshed list from the server.
  const [removed, setRemoved] = useState<ReadonlySet<number>>(new Set());

  const q = query.trim().toLowerCase();
  // All On and All Off are buttons above the list, not tiles: every client has them and they can't be changed.
  const list = scenes
    .filter((s) => !s.isDefault && !removed.has(s.sceneId))
    .filter((s) => (filter === "locked" ? s.isLocked : filter === "unassigned" ? s.clients.length === 0 : true))
    .filter((s) => !q || s.name.toLowerCase().includes(q) || s.description?.toLowerCase().includes(q))
    .sort((a, b) => a.name.localeCompare(b.name));

  /** Runs a quick action (lock, unlock, duplicate), shows its error, and refreshes the list when it worked. */
  function run(scene: DesignerSceneSummary, task: () => Promise<{ ok: boolean; error?: string }>, done: string) {
    setError(null);
    setStatus("");
    setBusyId(scene.sceneId);
    startTransition(async () => {
      try {
        const result = await task();
        if (result.ok) {
          setStatus(done);
          router.refresh();
        } else setError(result.error ?? "Something went wrong. Try again.");
      } catch {
        setError("Couldn't reach the server. Check your connection and try again.");
      } finally {
        setBusyId(null);
      }
    });
  }

  // The Assign dialog unmounts when it closes, and the More menu item that opened Delete is gone by then,
  // so the browser can't put focus back itself: return it to the opener, or to the tile's More button.
  const opener = useRef<{ el: HTMLElement | null; name: string } | null>(null);
  function restoreFocus() {
    const o = opener.current;
    opener.current = null;
    if (!o) return;
    // After the dialog has closed (React closes or unmounts it in an effect), or closing would move focus again.
    setTimeout(() => {
      // A menu item stays in the page but can't take focus once its menu closes: then use the tile's More button.
      o.el?.focus();
      if (!o.el || document.activeElement !== o.el)
        document.querySelector<HTMLElement>(`[aria-label="${CSS.escape(`More actions for ${o.name}`)}"]`)?.focus();
    }, 50);
  }

  function onAction(scene: DesignerSceneSummary, action: TileAction) {
    if (action === "assign" || action === "delete") {
      const el = document.activeElement;
      opener.current = {
        el: el instanceof HTMLElement && el !== document.body ? el : null,
        name: scene.name,
      };
      return action === "assign" ? setAssigning(scene) : setDeleting(scene);
    }
    if (action === "duplicate") return run(scene, () => duplicateScene(scene.sceneId), `Duplicated ${scene.name}.`);
    const locked = action === "lock";
    run(scene, () => setSceneLocked(scene.sceneId, locked), `${scene.name} ${locked ? "locked" : "unlocked"}.`);
  }

  const emptyText = q
    ? `No scenes match “${query.trim()}”.`
    : filter === "locked"
      ? "No locked scenes."
      : filter === "unassigned"
        ? "Every scene is assigned to a client."
        : `No scenes on ${selected.length === 1 ? "this bridge" : "these bridges"} yet. Create one to get started.`;

  const deletingClients = deleting?.clients ?? [];

  return (
    <main className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-[28px] font-bold tracking-[-0.02em]">Scenes</h1>
        <BridgeSelect />
        <SelectedBridgesStatus />
        {/* They drive real lights and add lights from the chosen bridges, so only once one is chosen. */}
        {hasBridge && (
          <div className="ml-auto flex flex-wrap items-center gap-3">
            <AllLightsButtons onError={setError} />
            <Link href="/designer/scenes/new" className={BTN_PRIMARY}>
              <Plus aria-hidden className="size-[18px]" /> New scene
            </Link>
          </div>
        )}
      </div>

      {hasBridge && (
        <div className="flex items-center gap-2">
          <label className="relative w-full min-w-0 sm:max-w-md">
            <span className="sr-only">Search scenes</span>
            <Search aria-hidden className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search scenes"
              className="h-11 w-full rounded-full bg-card pl-11 pr-4 text-[15px] ring-1 ring-white/[0.08] transition-shadow placeholder:text-muted-foreground focus-visible:outline-none focus:ring-white/25"
            />
          </label>
          <FilterMenu value={filter} onChange={setFilter} />
        </div>
      )}

      {error && <ErrorAlert>{error}</ErrorAlert>}
      <p aria-live="polite" className="sr-only">
        {status}
      </p>

      {hasBridge ? (
        <>
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
            {list.map((s) => (
              <SceneTile key={s.sceneId} scene={s} busy={busyId === s.sceneId} onAction={(a) => onAction(s, a)} />
            ))}
            {list.length === 0 && (
              <li className="col-span-full rounded-[24px] border border-dashed border-white/15 p-8 text-center text-[14px] text-muted-foreground">
                {emptyText}
              </li>
            )}
          </ul>

          <p className="flex items-start gap-2 text-[13px] text-muted-foreground">
            <Lock aria-hidden className="mt-0.5 size-3.5 shrink-0" />
            Unlock a scene before editing it.
          </p>
        </>
      ) : (
        <section className="flex flex-col items-center gap-4 rounded-[24px] border border-dashed border-white/15 px-6 py-12 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-card ring-1 ring-white/[0.08]">
            <RouterIcon aria-hidden className="size-5 text-muted-foreground" />
          </span>
          {bridges.length === 0 ? (
            <div className="flex max-w-sm flex-col gap-1.5">
              <h2 className="text-[17px] font-bold">No bridges yet</h2>
              <p className="text-[14px] leading-snug text-muted-foreground">
                Scenes are made for a client&apos;s Hue Bridge. Once a client has one, it shows up here.
              </p>
            </div>
          ) : (
            <>
              <div className="flex max-w-sm flex-col gap-1.5">
                <h2 className="text-[17px] font-bold">Choose bridges to see their scenes</h2>
                <p className="text-[14px] leading-snug text-muted-foreground">
                  Pick one or more bridges, or search by client. Their scenes show here, and you can make new ones for their lights.
                </p>
              </div>
              <button
                type="button"
                onClick={() => document.getElementById(BRIDGE_SELECT_ID)?.click()}
                className={BTN_PRIMARY}
              >
                <RouterIcon aria-hidden className="size-[18px]" /> Choose bridges
              </button>
            </>
          )}
        </section>
      )}

      <AssignDialog
        key={assigning?.sceneId ?? "closed"}
        scene={assigning}
        clients={clients}
        onClose={() => {
          setAssigning(null);
          restoreFocus();
        }}
        onSaved={(s) => {
          setAssigning(null);
          restoreFocus();
          setError(null);
          setStatus(`Saved clients for ${s.name}.`);
          router.refresh();
        }}
      />

      <ConfirmDialog
        open={deleting !== null}
        title={deleting ? `Delete “${deleting.name}”?` : "Delete scene?"}
        confirmLabel="Delete scene"
        onCancel={() => {
          setDeleting(null);
          restoreFocus();
        }}
        onConfirm={async () => {
          if (!deleting) return null;
          const result = await deleteScene(deleting.sceneId);
          if (!result.ok) return result.error;
          const { sceneId, name } = deleting;
          setRemoved((r) => new Set(r).add(sceneId));
          setStatus(`Deleted ${name}.`);
          setDeleting(null);
          opener.current = null; // the tile is gone
          return null;
        }}
      >
        {deletingClients.length === 0
          ? "This removes the scene."
          : deletingClients.length === 1
            ? `This removes the scene and its assignment to ${deletingClients[0].name}.`
            : `This removes the scene and its assignments to ${deletingClients.length} clients.`}{" "}
        The lights themselves don&apos;t change. This can&apos;t be undone.
      </ConfirmDialog>
    </main>
  );
}
