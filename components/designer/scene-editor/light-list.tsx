"use client";

import { PencilLine, Plus, Search, X } from "lucide-react";
import { useId, useState } from "react";
import type { DesignerLight, DraftGroup, DraftLoad } from "@/lib/designer/types";
import { cn } from "@/lib/utils";
import { AddLightsDialog } from "./add-lights-dialog";
import { ModalCard, primaryButton } from "./modal-card";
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
 * Every light on the chosen bridges (and any bridge the scene already uses), under a heading per bridge:
 * in the scene (group, brightness, on/off) or not (Add). Tap a light to edit it.
 */
export function LightList({
  lights,
  loads,
  groups,
  selectedKey,
  readOnly,
  onSelect,
  onAdd,
  onAddMany,
  onToggle,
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
  onAdd: (key: string) => void;
  /** From the "Add light" picker: one or more light keys, in list order. */
  onAddMany: (keys: string[]) => void;
  onToggle: (key: string, on: boolean) => void;
  /** A bridge's live status, shown beside its heading when there are several bridges. */
  bridgeStatus?: (address: string) => { label: string; dot: string } | null;
  /** A light is what the editor on the right shows: the card gets the white ring. */
  active?: boolean;
  onActivate: () => void;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const byKey = new Map(loads.map((l) => [loadKey(l), l]));
  const groupByKey = new Map(groups.map((g) => [g.key, g]));
  const sections = sectionsOf(lights);
  const several = sections.length > 1;
  const searchable = lights.length >= SEARCH_FROM;
  const candidates = lights.filter((l) => !byKey.has(l.key));
  const allIn = lights.length > 0 && candidates.length === 0;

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
    const group = load?.groupKey ? groupByKey.get(load.groupKey) : undefined;
    const look = load && effective(load, group);
    const lit = !!load && load.isOn && (look?.brightness ?? 0) > 0;
    const selected = selectedKey === light.key;
    // Its own colour or brightness instead of its group's.
    const custom = !!load && !!group && ((light.supportsColor && load.color !== null) || load.brightness !== null);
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
            className={cn(
              "size-3.5 shrink-0 rounded-full ring-1 ring-white/20",
              !load && "bg-transparent ring-white/30",
              load && !lit && "opacity-35",
            )}
            style={look ? { backgroundColor: displayColor(light.supportsColor, look.color) } : undefined}
          />
          {/* Names and groups wrap rather than truncate: nothing is hidden behind "…" on a narrow column. */}
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold leading-snug [overflow-wrap:anywhere]">
              {light.name}
              {several && <span className="sr-only">, {light.bridgeName}</span>}
            </span>
            <span className="flex flex-wrap items-center gap-x-2 text-[13px] text-muted-foreground">
              <span className="[overflow-wrap:anywhere]">
                {!load ? "Not in scene" : group ? `${group.name.trim() || "Unnamed"} group` : "No group"}
              </span>
              {custom && (
                <span className="inline-flex items-center gap-1 font-medium text-foreground/80">
                  <PencilLine aria-hidden className="size-3" />
                  Custom
                </span>
              )}
            </span>
          </span>
          {load && (
            <span className="w-11 shrink-0 text-right text-[13px] font-medium tabular-nums text-muted-foreground">
              {lit ? `${look?.brightness}%` : "Off"}
            </span>
          )}
        </button>
        {load ? (
          <Switch
            checked={load.isOn}
            onChange={(on) => onToggle(light.key, on)}
            label={`${light.name}${several ? ` on ${light.bridgeName}` : ""} on in this scene`}
            disabled={readOnly}
          />
        ) : (
          <span className="flex w-[60px] shrink-0 justify-center">
            <button
              type="button"
              onClick={() => onAdd(light.key)}
              disabled={readOnly}
              aria-label={`Add ${light.name}${several ? ` on ${light.bridgeName}` : ""} to the scene`}
              className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white/8 transition-colors hover:bg-white/14 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Plus className="size-5" />
            </button>
          </span>
        )}
      </li>
    );
  };

  return (
    <Card
      id="lights-title"
      title="Lights in scene"
      active={active}
      onActivate={onActivate}
      subtitle={sections.length === 0 ? "No bridge chosen. Choose bridges on the Scenes page." : undefined}
      action={<AddLightButton allIn={allIn} disabled={readOnly || lights.length === 0} onOpen={() => setAdding(true)} several={several} />}
    >
      {adding && (
        <AddLightsDialog
          candidates={candidates}
          severalBridges={several}
          onClose={() => setAdding(false)}
          onAdd={(keys) => {
            setAdding(false);
            onAddMany(keys);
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
            const all = sections.find((x) => x.address === s.address)?.lights ?? s.lights;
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

/**
 * The card's + button. Opens the light picker; when every light is already in the scene it opens the same kind of
 * card saying so, over the blurred page, like every other + in the editor.
 */
function AddLightButton({ allIn, disabled, several, onOpen }: { allIn: boolean; disabled: boolean; several: boolean; onOpen: () => void }) {
  const [notice, setNotice] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => (allIn ? setNotice(true) : onOpen())}
        disabled={disabled}
        aria-label="Add light"
        className={iconButton}
      >
        <Plus className="size-5" />
      </button>
      {notice && (
        <ModalCard
          title="All lights are added"
          subtitle={`Every light on ${several ? "these bridges" : "this bridge"} is already in the scene.`}
          width="24rem"
          onClose={() => setNotice(false)}
          footer={
            <button type="button" onClick={() => setNotice(false)} className={primaryButton}>
              Done
            </button>
          }
        />
      )}
    </>
  );
}
