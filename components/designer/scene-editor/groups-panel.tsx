"use client";

import { Check, Palette, Plus, Sun, Trash2 } from "lucide-react";
import { useId, useState } from "react";
import { LIMITS, type DesignerLight, type DraftGroup, type DraftLoad } from "@/lib/designer/types";
import { cn } from "@/lib/utils";
import { ColorPicker } from "./color-picker";
import { Card, Slider, inputClass, softButton } from "./controls";
import { GROUP_PRESETS, loadKey } from "./draft";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** One colour and brightness for several lights: create, rename, recolour, dim, delete, and pick members. */
export function GroupsPanel({
  groups,
  loads,
  lights,
  errors,
  readOnly,
  onCreate,
  onChange,
  onDelete,
  onToggleMember,
}: {
  groups: DraftGroup[];
  loads: DraftLoad[];
  lights: DesignerLight[];
  errors: Record<string, string>;
  readOnly: boolean;
  onCreate: (name: string, color: string, brightness: number) => void;
  onChange: (key: string, patch: Partial<DraftGroup>) => void;
  onDelete: (group: DraftGroup) => void;
  /** (group key, light key) */
  onToggleMember: (key: string, lightKey: string) => void;
}) {
  const [creating, setCreating] = useState(false);

  return (
    <Card
      id="groups-title"
      title="Light groups"
      subtitle="One colour and brightness for several lights"
      action={
        !creating && (
          <button type="button" onClick={() => setCreating(true)} disabled={readOnly} className={cn(softButton, "shrink-0 px-4")}>
            <Plus className="size-4" /> New group
          </button>
        )
      }
    >
      <div className="mt-4 flex flex-col gap-3">
        {creating && (
          <NewGroupForm
            taken={groups.map((g) => g.name)}
            onCancel={() => setCreating(false)}
            onCreate={(name, color, brightness) => {
              onCreate(name, color, brightness);
              setCreating(false);
            }}
          />
        )}
        {groups.map((g) => (
          <GroupCard
            key={g.key}
            group={g}
            members={loads.filter((l) => l.groupKey === g.key).map(loadKey)}
            lights={lights}
            error={errors[g.key]}
            readOnly={readOnly}
            onChange={(patch) => onChange(g.key, patch)}
            onDelete={() => onDelete(g)}
            onToggleMember={(id) => onToggleMember(g.key, id)}
          />
        ))}
        {groups.length === 0 && !creating && (
          <p className="rounded-[20px] border border-dashed border-white/15 px-4 py-6 text-center text-[14px] text-muted-foreground">
            No groups yet. Lights without a group keep their own colour and brightness.
          </p>
        )}
      </div>
    </Card>
  );
}

function GroupCard({
  group,
  members,
  lights,
  error,
  readOnly,
  onChange,
  onDelete,
  onToggleMember,
}: {
  group: DraftGroup;
  /** Light keys. */
  members: string[];
  lights: DesignerLight[];
  error?: string;
  readOnly: boolean;
  onChange: (patch: Partial<DraftGroup>) => void;
  onDelete: () => void;
  onToggleMember: (lightKey: string) => void;
}) {
  const id = useId();
  const [picking, setPicking] = useState(false);
  const label = group.name.trim() || "Unnamed";
  const bridges: { address: string; name: string; lights: DesignerLight[] }[] = [];
  for (const l of lights) {
    const b = bridges.find((x) => x.address === l.bridgeAddress);
    if (b) b.lights.push(l);
    else bridges.push({ address: l.bridgeAddress, name: l.bridgeName, lights: [l] });
  }
  const chip = (l: DesignerLight) => {
    const on = members.includes(l.key);
    return (
      <button
        key={l.key}
        type="button"
        aria-pressed={on}
        disabled={readOnly}
        onClick={() => onToggleMember(l.key)}
        className={cn(
          "inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 text-left text-[14px] font-semibold transition-colors [overflow-wrap:anywhere] disabled:cursor-not-allowed disabled:opacity-45",
          on ? "bg-white text-black" : "bg-white/8 text-foreground hover:bg-white/14",
        )}
      >
        {on && <Check aria-hidden className="size-4 shrink-0" />}
        {l.name}
      </button>
    );
  };

  return (
    <div className="rounded-[20px] bg-white/[0.04] p-4 ring-1 ring-white/[0.06]">
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-expanded={picking}
          aria-controls={`${id}-picker`}
          aria-label={`${label} group colour, ${group.color}`}
          onClick={() => setPicking((p) => !p)}
          className={cn(
            "relative size-12 shrink-0 rounded-2xl ring-1 ring-white/15 transition-transform active:scale-95 motion-reduce:transition-none",
            picking && "ring-2 ring-white",
          )}
          style={{ backgroundColor: group.color }}
        >
          {/* A visible cue that the swatch opens the colour picker (it isn't obvious on touch, where there's no hover). */}
          <span aria-hidden className="absolute -bottom-1 -right-1 flex size-6 items-center justify-center rounded-full bg-black/75 ring-1 ring-white/25">
            <Palette className="size-3.5 text-white" />
          </span>
        </button>
        <div className="min-w-0 flex-1">
          <label htmlFor={`${id}-name`} className="sr-only">
            Group name
          </label>
          <input
            id={`${id}-name`}
            value={group.name}
            maxLength={LIMITS.groupName}
            disabled={readOnly}
            aria-invalid={!!error}
            aria-describedby={error ? `${id}-error` : undefined}
            onChange={(e) => onChange({ name: e.target.value })}
            className="h-11 w-full min-w-0 rounded-xl bg-transparent px-2 text-[16px] font-bold ring-1 ring-transparent hover:ring-white/10 focus:bg-white/[0.06] aria-[invalid=true]:ring-danger disabled:hover:ring-transparent"
          />
          <p className="px-2 text-[13px] text-muted-foreground">{plural(members.length, "light")}</p>
        </div>
        <button
          type="button"
          onClick={onDelete}
          disabled={readOnly}
          aria-label={`Delete ${label} group`}
          className="flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-white/8 hover:text-danger disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Trash2 className="size-5" />
        </button>
      </div>
      {error && (
        <p id={`${id}-error`} className="mt-1 px-2 text-[13px] text-danger">
          {error}
        </p>
      )}

      {picking && (
        <div id={`${id}-picker`} className="mt-3">
          <ColorPicker value={group.color} onChange={(color) => onChange({ color })} label={`${label} group colour`} disabled={readOnly} />
        </div>
      )}

      <div className="mt-3 flex items-center gap-3">
        <Sun aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        <Slider
          compact
          value={group.brightness}
          onChange={(brightness) => onChange({ brightness })}
          label={`${label} group brightness`}
          valueText={`${group.brightness} %`}
          disabled={readOnly}
        />
        <span className="w-11 shrink-0 text-right text-[14px] font-semibold tabular-nums">{group.brightness}%</span>
      </div>

      <fieldset className="mt-3">
        <legend className="sr-only">Lights in the {label} group</legend>
        {/* HueDeviceIDs and names can repeat across bridges: with several bridges, chips sit under their bridge's name. */}
        {bridges.length > 1 ? (
          <div className="flex flex-col gap-2.5">
            {bridges.map((b) => (
              <div key={b.address} role="group" aria-label={b.name}>
                <p className="mb-1.5 px-1 text-[12px] font-semibold text-muted-foreground [overflow-wrap:anywhere]">{b.name}</p>
                <div className="flex flex-wrap gap-2">{b.lights.map(chip)}</div>
              </div>
            ))}
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">{lights.map(chip)}</div>
        )}
      </fieldset>
    </div>
  );
}

function NewGroupForm({
  taken,
  onCreate,
  onCancel,
}: {
  taken: string[];
  onCreate: (name: string, color: string, brightness: number) => void;
  onCancel: () => void;
}) {
  const id = useId();
  const [name, setName] = useState("");
  const [color, setColor] = useState<string>(GROUP_PRESETS[1]);
  const [brightness, setBrightness] = useState(100);
  const [tried, setTried] = useState(false);
  const trimmed = name.trim();
  const error = !trimmed
    ? "Give this group a name."
    : taken.some((t) => t.trim().toLowerCase() === trimmed.toLowerCase())
      ? "Another group in this scene has this name."
      : null;

  return (
    <form
      aria-labelledby={`${id}-title`}
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        if (!error) onCreate(trimmed, color, brightness);
      }}
      className="flex flex-col gap-4 rounded-[20px] bg-white/[0.04] p-4 ring-1 ring-white/15"
    >
      <h3 id={`${id}-title`} className="text-[15px] font-bold">
        New group
      </h3>
      <div>
        <label htmlFor={`${id}-name`} className="text-[13px] font-semibold text-muted-foreground">
          Name
        </label>
        <input
          id={`${id}-name`}
          autoFocus
          value={name}
          maxLength={LIMITS.groupName}
          placeholder="Pendants"
          aria-invalid={tried && !!error}
          aria-describedby={tried && error ? `${id}-error` : undefined}
          onChange={(e) => setName(e.target.value)}
          className={cn(inputClass, "mt-1.5")}
        />
        {tried && error && (
          <p id={`${id}-error`} className="mt-1.5 text-[13px] text-danger">
            {error}
          </p>
        )}
      </div>
      <fieldset>
        <legend className="text-[13px] font-semibold text-muted-foreground">Colour</legend>
        <div className="mt-1.5 flex flex-wrap gap-1">
          {GROUP_PRESETS.map((c) => (
            <label key={c} className="relative flex size-11 cursor-pointer items-center justify-center rounded-full">
              <input type="radio" name={`${id}-color`} checked={color === c} onChange={() => setColor(c)} className="peer sr-only" />
              <span className="sr-only">{c}</span>
              <span
                aria-hidden
                className="size-9 rounded-full ring-1 ring-white/15 peer-checked:ring-[3px] peer-checked:ring-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring"
                style={{ backgroundColor: c }}
              />
            </label>
          ))}
        </div>
        <p className="mt-1 text-[12px] text-muted-foreground">Fine tune it on the group afterwards.</p>
      </fieldset>
      <div>
        <p aria-hidden className="flex justify-between text-[13px] font-semibold text-muted-foreground">
          Brightness <span className="tabular-nums text-foreground">{brightness}%</span>
        </p>
        <div className="mt-1.5">
          <Slider compact value={brightness} onChange={setBrightness} label="New group brightness" valueText={`${brightness} %`} />
        </div>
      </div>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" onClick={onCancel} className={softButton}>
          Cancel
        </button>
        <button type="submit" className="inline-flex min-h-11 items-center justify-center rounded-full bg-cta px-5 text-[15px] font-semibold text-cta-foreground hover:bg-white">
          Create group
        </button>
      </div>
    </form>
  );
}
