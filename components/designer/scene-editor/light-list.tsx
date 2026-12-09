"use client";

import { PencilLine, Plus, Search, X } from "lucide-react";
import { useId, useState } from "react";
import type { DesignerLight, DraftGroup, DraftLoad } from "@/lib/designer/types";
import { cn } from "@/lib/utils";
import { SceneLightsDialog } from "./scene-lights-dialog";
import { Card, Switch, iconButton, inputClass } from "./controls";
import { displayColor, effective, loadKey } from "./draft";

/** Above this many lights the list gets a search field. */
const SEARCH_FROM = 9;

const fold = (s: string) => s.trim().toLocaleLowerCase();
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

type Section = { address: string; name: string; lights: DesignerLight[] };

/** Lights grouped by bridge, in the order given (the server orders them by bridge, then light). */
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
 * The lights in the scene (group, brightness, on/off), under a heading per bridge when there are several.
 * Tap a light to edit it. Lights that aren't in the scene are not listed: the + button opens a picker with every
 * light on the bridges, to add, remove and blink them.
 */
export function LightList({
  lights,
  loads,
  groups,
  selectedKey,
  readOnly,
  onSelect,
  onSetLights,
  onToggle,
  canBlink,
  blinkingKey,
  bridgeError,
  onBlink,
  bridgeStatus,
  active,
  onActivate,
}: {
  lights: DesignerLight[];
  loads: DraftLoad[];
  groups: DraftGroup[];
  selectedKey: string | null;
  readOnly: boolean;
  onSelect: (key: string) => void;
  /** From the + picker: light keys to add to and to remove from the scene, each in list order. */
  onSetLights: (add: string[], remove: string[]) => void;
  onToggle: (key: string, on: boolean) => void;
  /** For the picker's Blink buttons: whether there is a bridge to send to, the light blinking now, a failed send. */
  canBlink: boolean;
  blinkingKey: string | null;
  bridgeError: string | null;
  onBlink: (key: string) => void;
  /** A bridge's live status, shown beside its heading when there are several bridges. */
  bridgeStatus?: (address: string) => { label: string; dot: string } | null;
  /** A light is what the editor on the right shows: the card gets the white ring. */
  active?: boolean;
  onActivate: () => void;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [picking, setPicking] = useState(false);
  const byKey = new Map(loads.map((l) => [loadKey(l), l]));
  const groupByKey = new Map(groups.map((g) => [g.key, g]));
  // Every light the editor has, by bridge: for the "n of m in scene" counts and to know there are several bridges.
  const allSections = sectionsOf(lights);
  const several = allSections.length > 1;
  const inScene = lights.filter((l) => byKey.has(l.key));
  const sections = sectionsOf(inScene);
  const searchable = inScene.length >= SEARCH_FROM;

  // A bridge whose name matches shows all its lights; otherwise only the lights whose name matches.
  const q = searchable ? fold(query) : "";
  const shown = q
    ? sections
        .map((s) => (fold(s.name).includes(q) ? s : { ...s, lights: s.lights.filter((l) => fold(l.name).includes(q)) }))
        .filter((s) => s.lights.length > 0)
    : sections;
  const shownCount = shown.reduce((n, s) => n + s.lights.length, 0);

  const row = (light: DesignerLight) => {
    const load = byKey.get(light.key);
    if (!load) return null; // only lights in the scene are listed
    const group = load.groupKey ? groupByKey.get(load.groupKey) : undefined;
    const look = effective(load, group);
    const lit = load.isOn && look.brightness > 0;
    const selected = selectedKey === light.key;
    // Its own colour or brightness instead of its group's.
    const custom = !!group && ((light.supportsColor && load.color !== null) || load.brightness !== null);
    return (
      // Tapping anywhere on the row selects the light, its switch included.
      <li
        key={light.key}
        onClick={() => onSelect(light.key)}
        className={cn("flex items-center gap-1 rounded-2xl pr-1 transition-colors", selected ? "bg-card-raised" : "hover:bg-white/[0.04]")}
      >
        <button
          type="button"
          aria-pressed={selected}
          className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-2xl py-2 pl-3 text-left"
        >
          <span
            aria-hidden
            className={cn("size-3.5 shrink-0 rounded-full ring-1 ring-white/20", !lit && "opacity-35")}
            style={{ backgroundColor: displayColor(light.supportsColor, look.color) }}
          />
          {/* Names and groups wrap rather than truncate: nothing is hidden behind "…" on a narrow column. */}
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold leading-snug [overflow-wrap:anywhere]">
              {light.name}
              {several && <span className="sr-only">, {light.bridgeName}</span>}
            </span>
            <span className="flex flex-wrap items-center gap-x-2 text-[13px] text-muted-foreground">
              <span className="[overflow-wrap:anywhere]">
                {group ? `${group.name.trim() || "Unnamed"} group` : "No group"}
              </span>
              {custom && (
                <span className="inline-flex items-center gap-1 font-medium text-foreground/80">
                  <PencilLine aria-hidden className="size-3" />
                  Custom
                </span>
              )}
            </span>
          </span>
          <span className="w-11 shrink-0 text-right text-[13px] font-medium tabular-nums text-muted-foreground">
            {lit ? `${look.brightness}%` : "Off"}
          </span>
        </button>
        <Switch
          checked={load.isOn}
          onChange={(on) => onToggle(light.key, on)}
          label={`${light.name}${several ? ` on ${light.bridgeName}` : ""} on in this scene`}
          disabled={readOnly}
        />
      </li>
    );
  };

  return (
    <Card
      id="lights-title"
      title="Lights in scene"
      active={active}
      onActivate={onActivate}
      subtitle={
        lights.length === 0
          ? "No bridge chosen. Choose bridges on the Scenes page."
          : inScene.length === 0
            ? readOnly
              ? "No lights in this scene. The + button shows every light on the bridge."
              : "No lights in this scene yet. Add them with the + button."
            : undefined
      }
      action={
        // Open on a locked scene too: its lights can still be blinked.
        <button
          type="button"
          onClick={() => setPicking(true)}
          disabled={lights.length === 0}
          aria-label={readOnly ? "Show all lights" : "Add or remove lights"}
          className={iconButton}
        >
          <Plus className="size-5" />
        </button>
      }
    >
      {picking && (
        <SceneLightsDialog
          lights={lights}
          inScene={new Set(byKey.keys())}
          severalBridges={several}
          readOnly={readOnly}
          canBlink={canBlink}
          blinkingKey={blinkingKey}
          bridgeError={bridgeError}
          onBlink={onBlink}
          onClose={() => setPicking(false)}
          onApply={(add, remove) => {
            setPicking(false);
            if (add.length > 0) setQuery(""); // the first new light is selected: don't leave a search hiding it
            onSetLights(add, remove);
          }}
        />
      )}
      {searchable && (
        <div role="search" className="relative mt-3">
          <label htmlFor={`${id}-search`} className="sr-only">
            Search lights and bridges
          </label>
          <Search
            aria-hidden
            className="pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2 text-muted-foreground"
          />
          <input
            id={`${id}-search`}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={several ? "Search lights or bridges" : "Search lights"}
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
        <p role="status" className="mt-2 px-1 text-[13px] text-muted-foreground">
          {shownCount === 0 ? `No lights match “${query.trim()}”.` : `${plural(shownCount, "light")} match`}
        </p>
      )}

      {several ? (
        <div className="mt-3 flex flex-col gap-4">
          {shown.map((s, i) => {
            const all = allSections.find((x) => x.address === s.address)?.lights ?? s.lights;
            const count = all.filter((l) => byKey.has(l.key)).length;
            const status = bridgeStatus?.(s.address);
            return (
              <section key={s.address} aria-labelledby={`${id}-bridge-${i}`}>
                <h3 id={`${id}-bridge-${i}`} className="flex flex-wrap items-baseline justify-between gap-x-3 px-1 pb-1">
                  <span className="flex min-w-0 items-baseline gap-2 text-[14px] font-bold [overflow-wrap:anywhere]">
                    {status && (
                      <span aria-hidden className={cn("size-2 shrink-0 translate-y-[-1px] self-center rounded-full", status.dot)} />
                    )}
                    <span className="min-w-0">
                      {s.name}
                      {status && <span className="sr-only">, {status.label.toLowerCase()}</span>}
                    </span>
                  </span>
                  <span className="text-[13px] tabular-nums text-muted-foreground">
                    {count} of {all.length} in scene
                  </span>
                </h3>
                <ul className="-mx-2 flex flex-col gap-1">{s.lights.map(row)}</ul>
              </section>
            );
          })}
        </div>
      ) : (
        <ul className="-mx-2 mt-3 flex flex-col gap-1">{shown.flatMap((s) => s.lights.map(row))}</ul>
      )}
    </Card>
  );
}
