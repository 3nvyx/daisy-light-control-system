"use client";

import { Lightbulb, Plus, Trash2, TriangleAlert } from "lucide-react";
import { useId } from "react";
import type { DesignerLight, DraftGroup, DraftLoad } from "@/lib/designer/types";
import { cn } from "@/lib/utils";
import { ColorPicker } from "./color-picker";
import { Slider, Switch, softButton } from "./controls";
import { effective } from "./draft";

/** The selected light: colour (colour lights only), brightness, on/off, group, Blink and Remove. */
export function LightPanel({
  light,
  load,
  groups,
  readOnly,
  blinking,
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
    <button type="button" onClick={onBlink} disabled={blinking} aria-describedby={`${id}-blink`} className={cn(softButton, "w-full disabled:cursor-progress")}>
      <Lightbulb className="size-[18px]" />
      {blinking ? "Blinking" : "Blink this light"}
    </button>
  );

  return (
    <section aria-labelledby={`${id}-title`} className="flex min-w-0 flex-col gap-5 rounded-[24px] bg-card p-5">
      <div>
        <h2 id={`${id}-title`} className="text-[20px] font-bold tracking-[-0.01em] [overflow-wrap:anywhere]">
          {light.name}
        </h2>
        <p className="text-[13px] text-muted-foreground">Hue light {light.hueDeviceId}</p>
        <p className="text-[13px] text-muted-foreground">{light.supportsColor ? "Colour and brightness" : "White only, brightness"}</p>
      </div>

      {!load || !look ? (
        <div className="flex flex-col gap-3">
          <p className="text-[14px] text-muted-foreground">Not in this scene. The scene turns it off.</p>
          <button type="button" onClick={onAdd} disabled={readOnly} className={softButton}>
            <Plus className="size-[18px]" /> Add to scene
          </button>
          {blink}
          <p id={`${id}-blink`} className="sr-only">
            Flashes the light twice so you can find it, then puts it back.
          </p>
        </div>
      ) : (
        <>
          <div>
            <label htmlFor={`${id}-group`} className="text-[13px] font-semibold text-muted-foreground">
              Group
            </label>
            <select
              id={`${id}-group`}
              value={load.groupKey ?? ""}
              disabled={readOnly}
              onChange={(e) => onChange({ groupKey: e.target.value || null })}
              className="mt-1.5 h-12 w-full rounded-2xl bg-white/[0.06] px-3 text-[15px] ring-1 ring-white/[0.12] disabled:opacity-60"
            >
              <option value="">No group</option>
              {groups.map((g) => (
                <option key={g.key} value={g.key}>
                  {g.name.trim() || "Unnamed group"}
                </option>
              ))}
            </select>
          </div>

          {light.supportsColor && (
            <div>
              <p className="mb-2 text-[13px] font-semibold text-muted-foreground">Colour</p>
              <ColorPicker value={look.color} onChange={(color) => onChange({ color })} label={`${light.name} colour`} disabled={readOnly} />
            </div>
          )}

          {(overridesColor || overridesBrightness) && group && (
            <div role="note" className="flex gap-3 rounded-2xl bg-amber-soft p-3.5">
              <TriangleAlert aria-hidden className="mt-0.5 size-[18px] shrink-0 text-amber-foreground" />
              <div className="min-w-0">
                <p className="text-[14px] text-amber-foreground [overflow-wrap:anywhere]">
                  Overrides the {group.name.trim() || "Unnamed"} group {overrideWhat}
                </p>
                <button
                  type="button"
                  disabled={readOnly}
                  onClick={() => onChange({ color: null, brightness: null })}
                  className="-ml-2 mt-0.5 min-h-11 rounded-xl px-2 text-[14px] font-semibold text-foreground underline-offset-4 hover:underline disabled:opacity-45"
                >
                  Reset to group
                </button>
              </div>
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

          <div className="flex items-center justify-between gap-3">
            <span aria-hidden className="text-[15px] font-semibold">
              Light on in this scene
            </span>
            <Switch checked={load.isOn} onChange={(isOn) => onChange({ isOn })} label="Light on in this scene" disabled={readOnly} />
          </div>

          <div>
            {blink}
            <p id={`${id}-blink`} className="mt-1.5 text-center text-[12px] text-muted-foreground">
              Flashes it twice so you can find it, then puts it back.
            </p>
          </div>

          <button
            type="button"
            onClick={onRemove}
            disabled={readOnly}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full text-[15px] font-semibold text-danger transition-colors hover:bg-danger-soft disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Trash2 className="size-[18px]" /> Remove from scene
          </button>
        </>
      )}
    </section>
  );
}
