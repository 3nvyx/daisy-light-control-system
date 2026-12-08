"use client";

import { Search, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import type { DesignerLight } from "@/lib/designer/types";
import { cn } from "@/lib/utils";
import { inputClass } from "./controls";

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
 * (fresh selection every time). Native <dialog>: focus trap and Esc for free.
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
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    return () => d?.close();
  }, []);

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

  return (
    <dialog
      ref={ref}
      aria-labelledby={`${id}-title`}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className="m-auto max-h-[min(44rem,calc(100dvh-2rem))] w-[min(30rem,calc(100vw-2rem))] rounded-[28px] bg-popover p-0 text-foreground shadow-[0_24px_80px_rgba(0,0,0,0.7)] ring-1 ring-white/10 backdrop:bg-black/60"
    >
      <div className="flex max-h-[min(44rem,calc(100dvh-2rem))] flex-col">
        <div className="flex flex-col gap-3 px-6 pt-6">
          <div>
            <h2 id={`${id}-title`} className="text-[20px] font-bold tracking-[-0.01em]">
              Add lights
            </h2>
            <p className="text-[14px] text-muted-foreground">
              {plural(candidates.length, "light")} {candidates.length === 1 ? "isn't" : "aren't"} in the scene yet
            </p>
          </div>
          {searchable && (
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
          )}
          {q && (
            <p role="status" className="px-1 text-[13px] text-muted-foreground">
              {shownCount === 0 ? `No lights match “${query.trim()}”.` : `${plural(shownCount, "light")} match`}
            </p>
          )}
        </div>

        {/* Only the list scrolls: the title, search and buttons stay put. */}
        <div className="mt-3 min-h-0 flex-1 overflow-y-auto overscroll-contain px-4">
          {severalBridges ? (
            <div className="flex flex-col gap-3 pb-2">
              {shown.map((s, i) => {
                const keys = s.lights.map((l) => l.key);
                const allPicked = keys.every((k) => picked.has(k));
                return (
                  <section key={s.address} aria-labelledby={`${id}-bridge-${i}`}>
                    <div className="flex items-center justify-between gap-3 pl-2">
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
            <ul className="flex flex-col gap-0.5 pb-2">{shown.flatMap((s) => s.lights.map(row))}</ul>
          )}
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-white/[0.08] px-6 py-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className="h-11 rounded-full bg-card px-5 text-[15px] font-semibold ring-1 ring-white/[0.08] hover:bg-card-raised"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={add}
            disabled={picked.size === 0}
            className="h-11 rounded-full bg-white px-5 text-[15px] font-semibold text-black hover:bg-white/90 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {picked.size === 0 ? "Add lights" : `Add ${plural(picked.size, "light")}`}
          </button>
        </div>
      </div>
    </dialog>
  );
}
