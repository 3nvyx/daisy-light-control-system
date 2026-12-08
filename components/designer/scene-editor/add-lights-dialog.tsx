"use client";

import { Search, X } from "lucide-react";
import { useId, useState } from "react";
import type { DesignerLight } from "@/lib/designer/types";
import { cn } from "@/lib/utils";
import { inputClass, softButton } from "./controls";
import { ModalCard, primaryButton } from "./modal-card";

/** Above this many candidates the picker gets a search field. */
const SEARCH_FROM = 9;

const fold = (s: string) => s.trim().toLocaleLowerCase();
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

type Section = { address: string; name: string; lights: DesignerLight[] };

function sectionsOf(lights: DesignerLight[]): Section[] {
  const sections: Section[] = [];
  for (const l of lights) {
    const s = sections.find((x) => x.address === l.bridgeAddress);
    if (s) s.lights.push(l);
    else sections.push({ address: l.bridgeAddress, name: l.bridgeName, lights: [l] });
  }
  return sections;
}

/**
 * "Add light": pick one or more of the lights not in the scene yet, grouped by bridge. Mount it to open it
 * (fresh selection every time). The editor's ModalCard: a card over the blurred page, like New group.
 */
export function AddLightsDialog({
  candidates,
  severalBridges,
  onAdd,
  onClose,
}: {
  /** Lights not in the scene, in list order (bridge, then light). */
  candidates: DesignerLight[];
  /** The editor shows more than one bridge: label lights by bridge. */
  severalBridges: boolean;
  onAdd: (keys: string[]) => void;
  onClose: () => void;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());

  const sections = sectionsOf(candidates);
  const searchable = candidates.length >= SEARCH_FROM;
  const q = searchable ? fold(query) : "";
  const shown = q
    ? sections
        .map((s) => (fold(s.name).includes(q) ? s : { ...s, lights: s.lights.filter((l) => fold(l.name).includes(q)) }))
        .filter((s) => s.lights.length > 0)
    : sections;
  const shownCount = shown.reduce((n, s) => n + s.lights.length, 0);

  const toggle = (key: string) =>
    setPicked((p) => {
      const next = new Set(p);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const setMany = (keys: string[], on: boolean) =>
    setPicked((p) => {
      const next = new Set(p);
      for (const k of keys) {
        if (on) next.add(k);
        else next.delete(k);
      }
      return next;
    });

  // Keep list order (bridge, then light), whatever order they were ticked in.
  const add = () => {
    const keys = candidates.filter((l) => picked.has(l.key)).map((l) => l.key);
    if (keys.length > 0) onAdd(keys);
  };

  const row = (l: DesignerLight) => (
    <li key={l.key}>
      <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl px-3 py-2 hover:bg-white/[0.05] has-[:checked]:bg-white/[0.08]">
        <input type="checkbox" checked={picked.has(l.key)} onChange={() => toggle(l.key)} className="size-5 shrink-0 accent-white" />
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold leading-snug [overflow-wrap:anywhere]">
            {l.name}
            {severalBridges && <span className="sr-only">, {l.bridgeName}</span>}
          </span>
          <span className="block text-[13px] text-muted-foreground">
            {l.supportsColor ? "Colour light" : "White light"}, Hue {l.hueDeviceId}
          </span>
        </span>
      </label>
    </li>
  );

  const search = searchable && (
    <div role="search" className="relative">
      <label htmlFor={`${id}-search`} className="sr-only">
        Search lights and bridges
      </label>
      <Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2 text-muted-foreground" />
      <input
        id={`${id}-search`}
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={severalBridges ? "Search lights or bridges" : "Search lights"}
        autoComplete="off"
        enterKeyHint="search"
        className={cn(inputClass, "pl-10 pr-12 [&::-webkit-search-cancel-button]:hidden")}
      />
      {query && (
        <button
          type="button"
          onClick={() => setQuery("")}
          aria-label="Clear search"
          className="absolute right-0.5 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:text-foreground"
        >
          <X className="size-[18px]" />
        </button>
      )}
    </div>
  );

  return (
    <ModalCard
      title="Add lights"
      subtitle={`${plural(candidates.length, "light")} ${candidates.length === 1 ? "isn't" : "aren't"} in the scene yet`}
      width="30rem"
      onClose={onClose}
      header={
        (search || q) && (
          <>
            {search}
            {q && (
              <p role="status" className="px-1 text-[13px] text-muted-foreground">
                {shownCount === 0 ? `No lights match “${query.trim()}”.` : `${plural(shownCount, "light")} match`}
              </p>
            )}
          </>
        )
      }
      footer={
        <>
          <button type="button" onClick={onClose} className={softButton}>
            Cancel
          </button>
          <button type="button" onClick={add} disabled={picked.size === 0} className={primaryButton}>
            {picked.size === 0 ? "Add lights" : `Add ${plural(picked.size, "light")}`}
          </button>
        </>
      }
    >
      {severalBridges ? (
        <div className="-mx-3 flex flex-col gap-3">
          {shown.map((s, i) => {
            const keys = s.lights.map((l) => l.key);
            const allPicked = keys.every((k) => picked.has(k));
            return (
              <section key={s.address} aria-labelledby={`${id}-bridge-${i}`}>
                <div className="flex items-center justify-between gap-3 pl-3">
                  <h3 id={`${id}-bridge-${i}`} className="min-w-0 text-[14px] font-bold [overflow-wrap:anywhere]">
                    {s.name}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setMany(keys, !allPicked)}
                    className="min-h-11 shrink-0 rounded-full px-3 text-[14px] font-semibold text-muted-foreground hover:bg-white/[0.06] hover:text-foreground"
                  >
                    {allPicked ? "Clear" : "Select all"}
                    <span className="sr-only"> on {s.name}</span>
                  </button>
                </div>
                <ul className="flex flex-col gap-0.5">{s.lights.map(row)}</ul>
              </section>
            );
          })}
        </div>
      ) : (
        <ul className="-mx-3 flex flex-col gap-0.5">{shown.flatMap((s) => s.lights.map(row))}</ul>
      )}
    </ModalCard>
  );
}
