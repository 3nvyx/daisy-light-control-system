"use client";

import { Plus } from "lucide-react";
import type { DesignerLight, DraftGroup, DraftLoad } from "@/lib/designer/types";
import { cn } from "@/lib/utils";
import { Card, Switch } from "./controls";
import { displayColor, effective } from "./draft";

/** Every light on the bridge: in the scene (group, brightness, on/off) or not (Add). Tap a light to edit it. */
export function LightList({
  lights,
  loads,
  groups,
  selectedId,
  readOnly,
  onSelect,
  onAdd,
  onToggle,
}: {
  lights: DesignerLight[];
  loads: DraftLoad[];
  groups: DraftGroup[];
  selectedId: string | null;
  readOnly: boolean;
  onSelect: (id: string) => void;
  onAdd: (id: string) => void;
  onToggle: (id: string, on: boolean) => void;
}) {
  const byId = new Map(loads.map((l) => [l.hueDeviceId, l]));
  const groupByKey = new Map(groups.map((g) => [g.key, g]));
  const inScene = lights.filter((l) => byId.has(l.hueDeviceId)).length;

  return (
    <Card id="lights-title" title="Lights in scene" subtitle={`${inScene} of ${lights.length} lights on the bridge`}>
      <ul className="-mx-2 mt-3 flex flex-col gap-1">
        {lights.map((light) => {
          const load = byId.get(light.hueDeviceId);
          const group = load?.groupKey ? groupByKey.get(load.groupKey) : undefined;
          const look = load && effective(load, group);
          const lit = !!load && load.isOn && (look?.brightness ?? 0) > 0;
          const custom = !!load && !!group && ((light.supportsColor && load.color !== null) || load.brightness !== null);
          const selected = selectedId === light.hueDeviceId;
          return (
            <li
              key={light.hueDeviceId}
              className={cn("flex items-center gap-1 rounded-2xl pr-1 transition-colors", selected ? "bg-card-raised ring-1 ring-white/15" : "hover:bg-white/[0.04]")}
            >
              <button
                type="button"
                aria-pressed={selected}
                onClick={() => onSelect(light.hueDeviceId)}
                className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-2xl py-2 pl-3 text-left"
              >
                <span
                  aria-hidden
                  className={cn("size-3.5 shrink-0 rounded-full ring-1 ring-white/20", !load && "bg-transparent ring-white/30", load && !lit && "opacity-35")}
                  style={look ? { backgroundColor: displayColor(light.supportsColor, look.color) } : undefined}
                />
                {/* Names and groups wrap rather than truncate: nothing is hidden behind "…" on a narrow column. */}
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold leading-snug [overflow-wrap:anywhere]">{light.name}</span>
                  <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-muted-foreground">
                    <span className="[overflow-wrap:anywhere]">{!load ? "Not in scene" : group ? `${group.name.trim() || "Unnamed"} group` : "No group"}</span>
                    {custom && (
                      <span className="shrink-0 rounded-full bg-amber-soft px-2 text-[11px] font-semibold leading-[18px] text-amber-foreground">Custom</span>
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
                  onChange={(on) => onToggle(light.hueDeviceId, on)}
                  label={`${light.name} on in this scene`}
                  disabled={readOnly}
                />
              ) : (
                <span className="flex w-[60px] shrink-0 justify-center">
                  <button
                  type="button"
                  onClick={() => onAdd(light.hueDeviceId)}
                  disabled={readOnly}
                  aria-label={`Add ${light.name} to the scene`}
                  className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white/8 transition-colors hover:bg-white/14 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Plus className="size-5" />
                </button>
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
