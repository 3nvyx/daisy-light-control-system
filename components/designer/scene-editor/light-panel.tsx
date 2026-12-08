"use client";

import { ChevronDown, Lightbulb, Plus, RotateCcw, Trash2 } from "lucide-react";
import { useId } from "react";
import type { DesignerLight, DraftGroup, DraftLoad } from "@/lib/designer/types";
import { cn } from "@/lib/utils";
import { ColorPalette } from "./color-palette";
import { Slider, Switch, softButton } from "./controls";
import { effective } from "./draft";

/** The selected light: colour (colour lights only), brightness, on/off, group, Blink and Remove. */
export function LightPanel({
  light,
  load,
  groups,
  readOnly,
  blinking,
  canBlink,
  onChange,
  onAdd,
  onRemove,
  onBlink,
}: {
  light: DesignerLight | null;
  load: DraftLoad | null;
  groups: DraftGroup[];
  readOnly: boolean;
  blinking: boolean;
  /** False when there is no bridge to send to: there is no real light to flash. */
  canBlink: boolean;
  onChange: (patch: Partial<DraftLoad>) => void;
  onAdd: () => void;
  onRemove: () => void;
  onBlink: () => void;
}) {
  const id = useId();

  if (!light) {
    return (
      <section aria-label="Selected light" className="rounded-[24px] bg-card p-5">
        <p className="py-8 text-center text-[14px] text-muted-foreground">Select a light to set its colour and brightness.</p>
      </section>
    );
  }

  const group = load?.groupKey ? groups.find((g) => g.key === load.groupKey) : undefined;
  const look = load ? effective(load, group) : null;
  const overridesColor = !!group && !!load && light.supportsColor && load.color !== null;
  const overridesBrightness = !!group && !!load && load.brightness !== null;
  const overrideWhat = overridesColor && overridesBrightness ? "colour and brightness" : overridesColor ? "colour" : "brightness";

  const blink = (
    <button
      type="button"
      onClick={onBlink}
      disabled={blinking || !canBlink}
      aria-describedby={`${id}-blink`}
      className={cn(softButton, "w-full", blinking && "disabled:cursor-progress")}
    >
      <Lightbulb className="size-[18px]" />
      {blinking ? "Blinking" : "Blink"}
    </button>
  );
  const blinkHint = (
    <p id={`${id}-blink`} className="sr-only">
      Flashes the light twice so you can find it, then puts it back.
    </p>
  );

  return (
    <section aria-labelledby={`${id}-title`} className="flex min-w-0 flex-col gap-4 rounded-[24px] bg-card p-5">
      {/* Name first, with the scene's on/off for this light beside it, so the most used control never scrolls away. */}
      <div className="flex items-center gap-3">
        <h2 id={`${id}-title`} className="min-w-0 flex-1 text-[20px] font-bold leading-tight tracking-[-0.01em] [overflow-wrap:anywhere]">
          {light.name}
          <span className="sr-only">, on {light.bridgeName}</span>
        </h2>
        {load && (
          <span className="-mr-2 shrink-0">
            <Switch checked={load.isOn} onChange={(isOn) => onChange({ isOn })} label="Light on in this scene" disabled={readOnly} />
          </span>
        )}
      </div>

      {!load || !look ? (
        <div className="flex flex-col gap-3">
          <p className="text-[14px] text-muted-foreground">Not in this scene. The scene turns it off.</p>
          <button type="button" onClick={onAdd} disabled={readOnly} className={softButton}>
            <Plus className="size-[18px]" /> Add to scene
          </button>
          {blink}
          {blinkHint}
        </div>
      ) : (
        <>
          <div className="flex items-center gap-3">
            <label htmlFor={`${id}-group`} className="shrink-0 text-[13px] font-semibold text-muted-foreground">
              Group
            </label>
            {/* Own chevron: the native arrow sits flush against the edge. */}
            <div className="relative min-w-0 flex-1">
              <select
                id={`${id}-group`}
                value={load.groupKey ?? ""}
                disabled={readOnly}
                onChange={(e) => onChange({ groupKey: e.target.value || null })}
                className="h-12 w-full min-w-0 appearance-none rounded-2xl bg-white/[0.06] pl-3 pr-10 text-[15px] ring-1 ring-white/[0.12] disabled:opacity-60"
              >
                <option value="">No group</option>
                {groups.map((g) => (
                  <option key={g.key} value={g.key}>
                    {g.name.trim() || "Unnamed group"}
                  </option>
                ))}
              </select>
              <ChevronDown
                aria-hidden
                className="pointer-events-none absolute right-3.5 top-1/2 size-[18px] -translate-y-1/2 text-muted-foreground"
              />
            </div>
          </div>

          {light.supportsColor && (
            <div>
              <p className="mb-2 text-[13px] font-semibold text-muted-foreground">Colour</p>
              <ColorPalette
                value={look.color}
                onChange={(color) => onChange({ color })}
                // Cancelling the custom picker hands the light back its own colour, or its group's (null).
                snapshot={() => {
                  const before = load?.color ?? null;
                  return () => onChange({ color: before });
                }}
                label={`${light.name} colour`}
                disabled={readOnly}
              />
            </div>
          )}

          {(overridesColor || overridesBrightness) && group && (
            <div role="note" className="flex items-center gap-3 rounded-2xl bg-white/[0.04] py-2 pl-4 pr-2 ring-1 ring-white/[0.08]">
              <p className="min-w-0 flex-1 py-1 [overflow-wrap:anywhere]">
                <span className="block text-[14px] font-semibold">Own {overrideWhat}</span>
                <span className="block text-[13px] text-muted-foreground">
                  Instead of the {group.name.trim() || "Unnamed"} group&apos;s
                </span>
              </p>
              <button
                type="button"
                disabled={readOnly}
                onClick={() => onChange({ color: null, brightness: null })}
                aria-label={`Reset to the ${group.name.trim() || "Unnamed"} group's ${overrideWhat}`}
                className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-white/8 px-4 text-[14px] font-semibold transition-colors hover:bg-white/14 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <RotateCcw aria-hidden className="size-4" /> Reset
              </button>
            </div>
          )}

          <div>
            <p className="flex items-baseline justify-between text-[13px] font-semibold text-muted-foreground">
              <span id={`${id}-bri`}>Brightness</span>
              <span aria-hidden className="text-[15px] tabular-nums text-foreground">
                {look.brightness}%
              </span>
            </p>
            <div className="mt-2">
              <Slider
                value={look.brightness}
                onChange={(brightness) => onChange({ brightness })}
                labelledBy={`${id}-bri`}
                valueText={`${look.brightness} %`}
                disabled={readOnly}
              />
            </div>
          </div>

          {/* Wraps to two rows on a narrow panel instead of squeezing the labels. */}
          <div className="flex flex-wrap gap-2 *:grow *:basis-[7rem]">
            {blink}
            <button
              type="button"
              onClick={onRemove}
              disabled={readOnly}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-3 text-[15px] font-semibold text-danger transition-colors hover:bg-danger-soft disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Trash2 className="size-[18px] shrink-0" /> Remove<span className="sr-only"> from scene</span>
            </button>
            {blinkHint}
          </div>
        </>
      )}
    </section>
  );
}
