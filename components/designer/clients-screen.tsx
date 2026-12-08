"use client";

import { CalendarDays, ChevronLeft, Lightbulb, Search, Star, UserRound, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { assignScenes, unassignScene } from "@/app/designer/actions";
import {
  BTN_PRIMARY,
  Badge,
  CHECK_ROW,
  CheckBox,
  ClientAvatar,
  ErrorAlert,
  SwatchDots,
  formatDate,
  plural,
} from "@/components/designer/ui";
import type { DesignerClient, DesignerSceneSummary } from "@/lib/designer/types";
import { formatTransition } from "@/lib/transition";
import { cn } from "@/lib/utils";

const byDefaultThenName = <T extends { isDefault: boolean; name: string }>(a: T, b: T) =>
  Number(b.isDefault) - Number(a.isDefault) || a.name.localeCompare(b.name);

const CARD = "rounded-[24px] bg-card ring-1 ring-white/[0.06]";
const CHIP = "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold";

function BridgeChip({ status }: { status: DesignerClient["bridgeStatus"] }) {
  const [label, tone, dot] =
    status === "Connected"
      ? ["Bridge connected", "bg-success-soft text-success-foreground", "bg-success"]
      : status === "Unreachable"
        ? ["Bridge unreachable", "bg-danger-soft text-danger", "bg-danger"]
        : status === "Connecting"
          ? ["Bridge connecting", "bg-white/[0.06] text-muted-foreground", "bg-muted-foreground animate-pulse motion-reduce:animate-none"]
          : ["No bridge yet", "bg-white/[0.06] text-muted-foreground", "bg-muted-foreground"];
  return (
    <span className={cn(CHIP, tone)}>
      <span aria-hidden className={cn("size-2 rounded-full", dot)} />
      {label}
    </span>
  );
}

/** The selected client: details, their assigned scenes (with Remove), and a checklist to add more. */
function ClientDetail({ client, scenes }: { client: DesignerClient; scenes: DesignerSceneSummary[] }) {
  const router = useRouter();
  const [removing, setRemoving] = useState<number | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [assigning, setAssigning] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [status, setStatus] = useState("");

  const assigned = client.scenes; // already ordered by the server: All On, All Off, then by name
  const assignedIds = new Set(client.scenes.map((s) => s.sceneId));
  const available = scenes.filter((s) => !assignedIds.has(s.sceneId)).sort(byDefaultThenName);
  // Drop picks that are no longer offered (assigned meanwhile, or deleted).
  const pickedIds = available.filter((s) => picked.has(s.sceneId)).map((s) => s.sceneId);

  async function remove(sceneId: number, name: string) {
    setRemoving(sceneId);
    setRemoveError(null);
    setStatus("");
    try {
      const result = await unassignScene(client.clientId, sceneId);
      if (result.ok) {
        setStatus(`Removed ${name}.`);
        router.refresh();
      } else setRemoveError(result.error);
    } catch {
      setRemoveError("Couldn't reach the server. Check your connection and try again.");
    } finally {
      setRemoving(null);
    }
  }

  async function assign() {
    if (pickedIds.length === 0) return;
    setAssigning(true);
    setAddError(null);
    setStatus("");
    try {
      const result = await assignScenes(client.clientId, pickedIds);
      if (result.ok) {
        setPicked(new Set());
        setStatus(`Assigned ${plural(pickedIds.length, "scene")}.`);
        router.refresh();
      } else setAddError(result.error);
    } catch {
      setAddError("Couldn't reach the server. Check your connection and try again.");
    } finally {
      setAssigning(false);
    }
  }

  const toggle = (id: number, on: boolean) =>
    setPicked((s) => {
      const next = new Set(s);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  return (
    <div className="flex flex-col gap-4">
      <Link
        href="/designer/clients"
        className="-ml-2 inline-flex h-11 w-fit items-center gap-1 rounded-full pl-1 pr-3 text-[15px] font-semibold hover:bg-white/[0.06] lg:hidden"
      >
        <ChevronLeft aria-hidden className="size-5" /> Clients
      </Link>

      <header className="flex items-start gap-4">
        <ClientAvatar first={client.firstName} last={client.lastName} className="size-14 text-[17px]" />
        <div className="min-w-0 flex-1">
          <h2 className="text-[24px] font-bold leading-tight tracking-[-0.02em] [overflow-wrap:anywhere]">
            {client.firstName} {client.lastName}
          </h2>
          <p className="truncate text-[14px] text-muted-foreground">{client.email}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <BridgeChip status={client.bridgeStatus} />
            {client.bridgeStatus !== null && (
              <span className={cn(CHIP, "bg-white/[0.06] text-muted-foreground")}>
                <Lightbulb aria-hidden className="size-3.5" />
                {plural(client.lightCount, "light")}
              </span>
            )}
            <span className={cn(CHIP, "bg-white/[0.06] text-muted-foreground")}>
              <CalendarDays aria-hidden className="size-3.5" />
              Client since {formatDate(client.createdDate)}
            </span>
          </div>
        </div>
      </header>

      <p aria-live="polite" className="sr-only">
        {status}
      </p>

      <section aria-labelledby="assigned-title" className={CARD}>
        <h3 id="assigned-title" className="px-5 pb-2 pt-5 text-[17px] font-bold">
          Assigned to {client.firstName}
        </h3>
        {removeError && <ErrorAlert className="mx-5 mb-2">{removeError}</ErrorAlert>}
        {assigned.length === 0 ? (
          <p className="px-5 pb-5 text-[14px] text-muted-foreground">No scenes yet.</p>
        ) : (
          <ul className="divide-y divide-white/[0.06] px-2 pb-2">
            {assigned.map((s) => (
              <li key={s.sceneId} className="flex min-h-16 items-center gap-3 px-3 py-2">
                <SwatchDots swatch={s.swatch} className="w-14" />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 text-[15px] font-semibold">
                    <span className="truncate">{s.name}</span>
                    {s.isFavorite && (
                      <Star aria-label="Favourite" role="img" className="size-3.5 shrink-0 fill-amber text-amber" />
                    )}
                  </p>
                  <p className="text-[13px] text-muted-foreground">Transition {formatTransition(s.transitionTime)}</p>
                </div>
                {s.isDefault ? (
                  <Badge className="text-muted-foreground">Default</Badge>
                ) : (
                  <button
                    type="button"
                    onClick={() => remove(s.sceneId, s.name)}
                    disabled={removing !== null}
                    className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-[14px] font-semibold text-foreground hover:bg-white/[0.06] disabled:cursor-progress disabled:opacity-50"
                  >
                    <X aria-hidden className="size-4" />
                    {removing === s.sceneId ? "Removing…" : "Remove"}
                    <span className="sr-only"> {s.name}</span>
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="add-title" className={CARD}>
        <h3 id="add-title" className="px-5 pb-2 pt-5 text-[17px] font-bold">
          Add scenes
        </h3>
        {available.length === 0 ? (
          <p className="px-5 pb-5 text-[14px] text-muted-foreground">Every scene is assigned to {client.firstName}.</p>
        ) : (
          <>
            <fieldset className="px-2">
              <legend className="sr-only">Scenes to assign to {client.firstName}</legend>
              {available.map((s) => (
                <label key={s.sceneId} className={CHECK_ROW}>
                  <CheckBox checked={picked.has(s.sceneId)} disabled={assigning} onChange={(on) => toggle(s.sceneId, on)} />
                  <SwatchDots swatch={s.swatch} className="w-14" />
                  <span className="min-w-0">
                    <span className="block truncate text-[15px] font-semibold">{s.name}</span>
                    <span className="flex gap-3 text-[13px] text-muted-foreground">
                      <span>{plural(s.lightCount, "light")}</span>
                      {s.groupCount > 0 && <span>{plural(s.groupCount, "group")}</span>}
                    </span>
                  </span>
                </label>
              ))}
            </fieldset>
            <div className="mt-2 flex flex-col gap-3 border-t border-white/[0.06] px-5 py-4 sm:flex-row sm:items-center">
              <p className="text-[13px] text-muted-foreground sm:mr-auto">New assignments start with a 2 second transition. A scene they had before keeps its old settings.</p>
              <button type="button" onClick={assign} disabled={assigning || pickedIds.length === 0} className={BTN_PRIMARY}>
                {assigning
                  ? "Assigning…"
                  : pickedIds.length === 0
                    ? "Assign scenes"
                    : `Assign ${plural(pickedIds.length, "scene")}`}
              </button>
            </div>
            {addError && <ErrorAlert className="mx-5 mb-4">{addError}</ErrorAlert>}
          </>
        )}
      </section>
    </div>
  );
}

/**
 * M4: the designer's clients and what each can switch on. ?client=<id> picks one.
 * Phone: the list, or the selected client with a back link. Wide: list and detail side by side.
 */
export function ClientsScreen({
  clients,
  scenes,
  selectedId,
}: {
  clients: DesignerClient[];
  scenes: DesignerSceneSummary[];
  selectedId: number | null;
}) {
  const [query, setQuery] = useState("");
  const selected = selectedId === null ? null : (clients.find((c) => c.clientId === selectedId) ?? null);
  const q = query.trim().toLowerCase();
  const list = clients
    .filter((c) => !q || `${c.firstName} ${c.lastName}`.toLowerCase().includes(q) || c.email.toLowerCase().includes(q))
    .sort((a, b) => a.firstName.localeCompare(b.firstName) || a.lastName.localeCompare(b.lastName));
  const showDetail = selectedId !== null;

  return (
    <main className="grid gap-6 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] lg:items-start lg:gap-8">
      <section aria-labelledby="clients-title" className={cn("flex flex-col gap-3", showDetail && "hidden lg:flex")}>
        <h1 id="clients-title" className="text-[28px] font-bold tracking-[-0.02em]">
          Clients
        </h1>
        <label className="relative">
          <span className="sr-only">Find a client by name or email</span>
          <Search aria-hidden className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Name or email"
            className="h-11 w-full rounded-full bg-card pl-11 pr-4 text-[15px] ring-1 ring-white/[0.08] transition-shadow placeholder:text-muted-foreground focus-visible:outline-none focus:ring-white/25"
          />
        </label>

        <ul className="flex flex-col gap-1">
          {list.map((c) => {
            const current = c.clientId === selectedId;
            return (
              <li key={c.clientId}>
                <Link
                  href={`/designer/clients?client=${c.clientId}`}
                  aria-current={current ? "page" : undefined}
                  className={cn(
                    "flex min-h-16 items-center gap-3 rounded-2xl px-3 py-2 transition-colors",
                    current ? "bg-card-raised ring-1 ring-white/[0.08]" : "hover:bg-white/[0.04]",
                  )}
                >
                  <ClientAvatar first={c.firstName} last={c.lastName} />
                  <span className="min-w-0">
                    <span className="block truncate text-[15px] font-semibold">
                      {c.firstName} {c.lastName}
                    </span>
                    <span className="block truncate text-[13px] text-muted-foreground">{c.email}</span>
                  </span>
                </Link>
              </li>
            );
          })}
          {list.length === 0 && (
            <li className="rounded-2xl border border-dashed border-white/15 px-4 py-6 text-center text-[14px] text-muted-foreground">
              {q ? `No clients match “${query.trim()}”.` : "No clients yet."}
            </li>
          )}
        </ul>

        <div className="mt-2 rounded-[20px] bg-card px-4 py-3.5">
          <p className="text-[14px] font-semibold">New client?</p>
          <p className="mt-0.5 text-[13px] leading-snug text-muted-foreground">They appear here after their first sign-in.</p>
        </div>
      </section>

      <section aria-label="Client details" className={cn("min-w-0", !showDetail && "hidden lg:block")}>
        {showDetail && <h1 className="sr-only lg:hidden">Clients</h1>}
        {selected ? (
          <ClientDetail key={selected.clientId} client={selected} scenes={scenes} />
        ) : showDetail ? (
          <div className="flex flex-col gap-4">
            <Link
              href="/designer/clients"
              className="-ml-2 inline-flex h-11 w-fit items-center gap-1 rounded-full pl-1 pr-3 text-[15px] font-semibold hover:bg-white/[0.06] lg:hidden"
            >
              <ChevronLeft aria-hidden className="size-5" /> Clients
            </Link>
            <p className={cn(CARD, "p-8 text-center text-[14px] text-muted-foreground")}>This client doesn&apos;t exist anymore.</p>
          </div>
        ) : (
          <div className={cn(CARD, "flex flex-col items-center gap-3 p-10 text-center text-[14px] text-muted-foreground")}>
            <UserRound aria-hidden className="size-6" />
            Choose a client to see their scenes.
          </div>
        )}
      </section>
    </main>
  );
}
