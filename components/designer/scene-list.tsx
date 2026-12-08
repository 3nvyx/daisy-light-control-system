"use client";

import { Lock, Plus, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteScene, duplicateScene, setSceneLocked } from "@/app/designer/actions";
import { ConfirmDialog } from "@/components/designer/confirm-dialog";
import { AssignDialog, type ClientOption } from "@/components/designer/assign-dialog";
import { SceneTile, type TileAction } from "@/components/designer/scene-tile";
import { BTN_PRIMARY, ErrorAlert } from "@/components/designer/ui";
import type { DesignerSceneSummary } from "@/lib/designer/types";
import { cn } from "@/lib/utils";

type Filter = "all" | "locked" | "unassigned";
const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "locked", label: "Locked" },
  { value: "unassigned", label: "Not assigned" },
];

/** M2: every scene the designer can assign, with search, a filter, and per-scene actions. */
export function SceneList({ scenes, clients }: { scenes: DesignerSceneSummary[]; clients: ClientOption[] }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [, startTransition] = useTransition();
  const [assigning, setAssigning] = useState<DesignerSceneSummary | null>(null);
  const [deleting, setDeleting] = useState<DesignerSceneSummary | null>(null);

  const q = query.trim().toLowerCase();
  const list = scenes
    .filter((s) => (filter === "locked" ? s.isLocked && !s.isDefault : filter === "unassigned" ? s.clients.length === 0 : true))
    .filter((s) => !q || s.name.toLowerCase().includes(q) || s.description?.toLowerCase().includes(q))
    .sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || a.name.localeCompare(b.name));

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

  function onAction(scene: DesignerSceneSummary, action: TileAction) {
    if (action === "assign") return setAssigning(scene);
    if (action === "delete") return setDeleting(scene);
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
        : "No scenes yet. Create one to get started.";

  const deletingClients = deleting?.clients ?? [];

  return (
    <main className="flex flex-col gap-5">
      <div className="flex items-center gap-3">
        <h1 className="mr-auto text-[28px] font-bold tracking-[-0.02em]">Scenes</h1>
        <Link href="/designer/scenes/new" className={BTN_PRIMARY}>
          <Plus aria-hidden className="size-[18px]" /> New scene
        </Link>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div role="radiogroup" aria-label="Show" className="flex h-11 rounded-full bg-card ring-1 ring-white/[0.08]">
          {FILTERS.map((f) => (
            <label
              key={f.value}
              className={cn(
                "flex flex-1 cursor-pointer items-center justify-center whitespace-nowrap rounded-full px-4 text-[14px] font-semibold transition-colors sm:flex-none",
                "has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-ring",
                filter === f.value ? "bg-white text-black" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <input type="radio" name="scene-filter" checked={filter === f.value} onChange={() => setFilter(f.value)} className="sr-only" />
              {f.label}
            </label>
          ))}
        </div>
        <label className="relative min-w-0 sm:w-64">
          <span className="sr-only">Search scenes</span>
          <Search aria-hidden className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search scenes"
            className="h-11 w-full rounded-full bg-card pl-11 pr-4 text-[15px] ring-1 ring-white/[0.08] placeholder:text-muted-foreground"
          />
        </label>
      </div>

      {error && <ErrorAlert>{error}</ErrorAlert>}
      <p aria-live="polite" className="sr-only">
        {status}
      </p>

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
        Unlock a scene before editing it. Built-in scenes can be assigned but not edited or deleted.
      </p>

      <AssignDialog
        key={assigning?.sceneId ?? "closed"}
        scene={assigning}
        clients={clients}
        onClose={() => setAssigning(null)}
        onSaved={(s) => {
          setAssigning(null);
          setError(null);
          setStatus(`Saved clients for ${s.name}.`);
          router.refresh();
        }}
      />

      <ConfirmDialog
        open={deleting !== null}
        title={deleting ? `Delete “${deleting.name}”?` : "Delete scene?"}
        confirmLabel="Delete scene"
        onCancel={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return null;
          const result = await deleteScene(deleting.sceneId);
          if (!result.ok) return result.error;
          setStatus(`Deleted ${deleting.name}.`);
          setDeleting(null);
          router.refresh();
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
