"use client";

import { Lightbulb, Search, X } from "lucide-react";
import { useId, useState } from "react";
import type { DesignerLight } from "@/lib/designer/types";
import { cn } from "@/lib/utils";
import { inputClass, softButton } from "./controls";
import { ModalCard, primaryButton } from "./modal-card";

/** Above this many lights the picker gets a search field. */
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
 * The lights card's + picker: every light on the editor's bridges, grouped by bridge. A ticked light is in the
 * scene: tick to add, untick to remove; nothing changes until the main button is pressed. Each light has a Blink
 * button to find it in the room. Mount it to open it (it starts from the scene as it is). The editor's ModalCard:
 * a card over the blurred page, like New group.
 */
export function SceneLightsDialog({
  lights,
  inScene,
  severalBridges,
  readOnly,
  canBlink,
  blinkingKey,
  bridgeError,
  onBlink,
  onApply,
  onClose,
}: {
  /** Every light the editor has, in list order (bridge, then light). */
  lights: DesignerLight[];
  /** Keys of the lights in the scene now. */
  inScene: ReadonlySet<string>;
  /** The editor shows more than one bridge: label lights by bridge. */
  severalBridges: boolean;
  /** A locked scene: the lights can be blinked, not added or removed. */
  readOnly: boolean;
  /** False when there is no bridge to send to: there is no real light to flash. */
  canBlink: boolean;
  /** The light being blinked now, if any (one at a time). */
  blinkingKey: string | null;
  /** A blink that didn't reach its bridge: shown here, since the page behind is covered. */
  bridgeError: string | null;
  onBlink: (key: string) => void;
  /** Light keys to add to and to remove from the scene, each in list order. */
  onApply: (add: string[], remove: string[]) => void;
  onClose: () => void;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<ReadonlySet<string>>(inScene);

  const sections = sectionsOf(lights);
  const searchable = lights.length >= SEARCH_FROM;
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
  const toAdd = lights.filter((l) => picked.has(l.key) && !inScene.has(l.key)).map((l) => l.key);
  const toRemove = lights.filter((l) => !picked.has(l.key) && inScene.has(l.key)).map((l) => l.key);
  const changed = toAdd.length + toRemove.length > 0;
  const applyLabel =
    toAdd.length && toRemove.length
      ? `Add ${toAdd.length}, remove ${toRemove.length}`
      : toAdd.length
        ? `Add ${plural(toAdd.length, "light")}`
        : toRemove.length
          ? `Remove ${plural(toRemove.length, "light")}`
          : "Done";

  const row = (l: DesignerLight) => {
    const blinking = blinkingKey === l.key;
    return (
      <li key={l.key} className="flex items-center gap-1 rounded-2xl pr-1 hover:bg-white/[0.05] has-[:checked]:bg-white/[0.08]">
        <label className={cn("flex min-h-12 min-w-0 flex-1 items-center gap-3 py-2 pl-3", readOnly ? "cursor-default" : "cursor-pointer")}>
          <input
            type="checkbox"
            checked={picked.has(l.key)}
            onChange={() => toggle(l.key)}
            disabled={readOnly}
            className="size-5 shrink-0 accent-white"
          />
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold leading-snug [overflow-wrap:anywhere]">
              {l.name}
              <span className="sr-only">
                {severalBridges && `, ${l.bridgeName}`}, {picked.has(l.key) ? "in the scene" : "not in the scene"}
              </span>
            </span>
            <span className="block text-[13px] text-muted-foreground">
              {l.supportsColor ? "Colour light" : "White light"}, Hue {l.hueDeviceId}
            </span>
          </span>
        </label>
        <button
          type="button"
          onClick={() => onBlink(l.key)}
          disabled={blinkingKey !== null || !canBlink}
          aria-label={`${blinking ? "Blinking" : "Blink"} ${l.name}${severalBridges ? ` on ${l.bridgeName}` : ""}`}
          className={cn(softButton, "shrink-0 px-3 text-[14px]", blinking && "disabled:cursor-progress")}
        >
          <Lightbulb aria-hidden className="size-[18px]" />
          {blinking ? "Blinking" : "Blink"}
        </button>
      </li>
    );
  };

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
      title={severalBridges ? "Lights on these bridges" : "Lights on this bridge"}
      subtitle={
        readOnly
          ? "This scene is locked. Blink a light to find it."
          : "Tick the lights this scene uses. Blink a light to find it."
      }
      width="32rem"
      onClose={onClose}
      header={
        (search || q || bridgeError) && (
          <>
            {search}
            {q && (
              <p role="status" className="px-1 text-[13px] text-muted-foreground">
                {shownCount === 0 ? `No lights match “${query.trim()}”.` : `${plural(shownCount, "light")} match`}
              </p>
            )}
            {bridgeError && (
              <p role="alert" className="px-1 text-[13px] text-danger">
                {bridgeError}
              </p>
            )}
          </>
        )
      }
      footer={
        readOnly ? (
          <button type="button" onClick={onClose} className={primaryButton}>
            Done
          </button>
        ) : (
          <>
            <button type="button" onClick={onClose} className={softButton}>
              Cancel
            </button>
            <button type="button" onClick={() => (changed ? onApply(toAdd, toRemove) : onClose())} className={primaryButton}>
              {applyLabel}
            </button>
          </>
        )
      }
    >
      {severalBridges ? (
        <div className="-mx-3 flex flex-col gap-3">
          {shown.map((s, i) => {
            const keys = s.lights.map((l) => l.key);
            const allPicked = keys.every((k) => picked.has(k));
            return (
              <section key={s.address} aria-labelledby={`${id}-bridge-${i}`}>
                <div className="flex min-h-11 items-center justify-between gap-3 pl-3">
                  <h3 id={`${id}-bridge-${i}`} className="min-w-0 text-[14px] font-bold [overflow-wrap:anywhere]">
                    {s.name}
                  </h3>
                  {!readOnly && (
                    <button
                      type="button"
                      onClick={() => setMany(keys, !allPicked)}
                      className="min-h-11 shrink-0 rounded-full px-3 text-[14px] font-semibold text-muted-foreground hover:bg-white/[0.06] hover:text-foreground"
                    >
                      {allPicked ? "Clear" : "Select all"}
                      <span className="sr-only"> on {s.name}</span>
                    </button>
                  )}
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
