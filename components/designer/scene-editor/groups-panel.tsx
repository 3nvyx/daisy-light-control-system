"use client";

import { Plus } from "lucide-react";
import { useId, useState } from "react";
import { LIMITS, type DesignerLight, type DraftGroup, type DraftLoad } from "@/lib/designer/types";
import { cn } from "@/lib/utils";
import { ColorPalette } from "./color-palette";
import { Card, Slider, iconButton, inputClass, softButton } from "./controls";
import { DEFAULT_GROUP_COLOR, loadKey } from "./draft";
import { ModalCard, primaryButton } from "./modal-card";

/**
 * The scene's groups. Tap a group to edit its name, colour and brightness in the editor card on the right;
 * pick which lights are in it with the chips under it. New group opens a card of its own.
 */
export function GroupsPanel({
  groups,
  loads,
  lights,
  errors,
  readOnly,
  selectedKey,
  active,
  onActivate,
  onSelect,
  onCreate,
  onToggleMember,
}: {
  groups: DraftGroup[];
  loads: DraftLoad[];
  lights: DesignerLight[];
  errors: Record<string, string>;
  readOnly: boolean;
  /** The group open in the editor on the right, if any. */
  selectedKey: string | null;
  /** A group is what the editor on the right shows: the card gets the white ring. */
  active: boolean;
  onActivate: () => void;
  onSelect: (key: string) => void;
  /** members: light keys to put in the new group. */
  onCreate: (name: string, color: string, brightness: number, members: string[]) => void;
  /** (group key, light key) */
  onToggleMember: (key: string, lightKey: string) => void;
}) {
  const [creating, setCreating] = useState(false);

  return (
    <Card
      id="groups-title"
      title="Light groups"
      active={active}
      onActivate={onActivate}
      action={
        <button type="button" onClick={() => setCreating(true)} disabled={readOnly} aria-label="New group" className={iconButton}>
          <Plus className="size-5" />
        </button>
      }
    >
      <div className="-mx-2 mt-3 flex flex-col gap-1">
        {creating && (
          <NewGroupDialog
            taken={groups.map((g) => g.name)}
            lights={lights}
            onCancel={() => setCreating(false)}
            onCreate={(name, color, brightness, members) => {
              onCreate(name, color, brightness, members);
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
            selected={selectedKey === g.key}
            onSelect={() => onSelect(g.key)}
            onToggleMember={(id) => onToggleMember(g.key, id)}
          />
        ))}
        {groups.length === 0 && (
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
  selected,
  onSelect,
  onToggleMember,
}: {
  group: DraftGroup;
  /** Light keys. */
  members: string[];
  lights: DesignerLight[];
  error?: string;
  readOnly: boolean;
  selected: boolean;
  onSelect: () => void;
  onToggleMember: (lightKey: string) => void;
}) {
  const label = group.name.trim() || "Unnamed";

  return (
    // Tapping anywhere on the group's card opens it on the right, member chips included.
    <div
      onClick={onSelect}
      className={cn("rounded-[20px] p-2 pb-3 transition-colors", selected ? "bg-card-raised" : "hover:bg-white/[0.04]")}
    >
      {/* The button (no handler: its click reaches the card's) is how keyboards and screen readers open the group. */}
      <button type="button" aria-pressed={selected} className="flex min-h-14 w-full min-w-0 items-center gap-3 rounded-2xl p-2 text-left">
        <span aria-hidden className="size-10 shrink-0 rounded-xl ring-1 ring-white/15" style={{ backgroundColor: group.color }} />
        <span className="min-w-0 flex-1">
          <span className="block text-[16px] font-bold leading-snug [overflow-wrap:anywhere]">{label}</span>
          {error ? (
            <span className="block text-[13px] font-medium text-danger">{error}</span>
          ) : (
            <span className="block text-[13px] tabular-nums text-muted-foreground">{group.brightness}%</span>
          )}
        </span>
      </button>

      <LightChips
        lights={lights}
        chosen={members}
        disabled={readOnly}
        legend={`Lights in the ${label} group`}
        onToggle={onToggleMember}
        className="mt-1 px-2"
      />
    </div>
  );
}

/** The lights as chips, white when chosen. With several bridges, chips sit under their bridge's name. */
function LightChips({
  lights,
  chosen,
  disabled,
  legend,
  onToggle,
  className,
}: {
  lights: DesignerLight[];
  /** Light keys. */
  chosen: string[];
  disabled?: boolean;
  legend: string;
  onToggle: (lightKey: string) => void;
  className?: string;
}) {
  const bridges: { address: string; name: string; lights: DesignerLight[] }[] = [];
  for (const l of lights) {
    const b = bridges.find((x) => x.address === l.bridgeAddress);
    if (b) b.lights.push(l);
    else bridges.push({ address: l.bridgeAddress, name: l.bridgeName, lights: [l] });
  }
  const chip = (l: DesignerLight) => {
    const on = chosen.includes(l.key);
    return (
      <button
        key={l.key}
        type="button"
        aria-pressed={on}
        disabled={disabled}
        onClick={() => onToggle(l.key)}
        className={cn(
          "inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 text-left text-[14px] font-semibold transition-colors [overflow-wrap:anywhere] disabled:cursor-not-allowed disabled:opacity-45",
          on ? "bg-white text-black" : "bg-white/8 text-foreground hover:bg-white/14",
        )}
      >
        {l.name}
      </button>
    );
  };
  return (
    <fieldset className={className}>
      <legend className="sr-only">{legend}</legend>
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
  );
}

/**
 * "New group" as a card on its own over the blurred page (the editor's ModalCard, like Add lights).
 * Name, which lights are in it, colour (the same palette as a light's), brightness, then Create.
 */
function NewGroupDialog({
  taken,
  lights,
  onCreate,
  onCancel,
}: {
  taken: string[];
  lights: DesignerLight[];
  onCreate: (name: string, color: string, brightness: number, members: string[]) => void;
  onCancel: () => void;
}) {
  const id = useId();
  const [name, setName] = useState("");
  const [color, setColor] = useState<string>(DEFAULT_GROUP_COLOR);
  const [brightness, setBrightness] = useState(100);
  const [members, setMembers] = useState<string[]>([]);
  const [tried, setTried] = useState(false);
  const trimmed = name.trim();
  const error = !trimmed
    ? "Give this group a name."
    : taken.some((t) => t.trim().toLowerCase() === trimmed.toLowerCase())
      ? "Another group in this scene has this name."
      : null;

  return (
    <ModalCard
      title="New group"
      focusFirstField
      onClose={onCancel}
      onSubmit={() => {
        setTried(true);
        if (!error) onCreate(trimmed, color, brightness, members);
      }}
      footer={
        <>
          <button type="button" onClick={onCancel} className={softButton}>
            Cancel
          </button>
          <button type="submit" className={primaryButton}>
            Create group
          </button>
        </>
      }
    >
      <div>
        <label htmlFor={`${id}-name`} className="text-[13px] font-semibold text-muted-foreground">
          Name
        </label>
        <input
          id={`${id}-name`}
          value={name}
          maxLength={LIMITS.groupName}
          placeholder="Pendants"
          autoComplete="off"
          enterKeyHint="done"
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
      {lights.length > 0 && (
        <div>
          <p aria-hidden className="mb-2 text-[13px] font-semibold text-muted-foreground">
            Lights
          </p>
          <LightChips
            lights={lights}
            chosen={members}
            legend="Lights in the new group"
            onToggle={(key) => setMembers((m) => (m.includes(key) ? m.filter((k) => k !== key) : [...m, key]))}
          />
        </div>
      )}
      <div>
        <p className="mb-2 text-[13px] font-semibold text-muted-foreground">Colour</p>
        <ColorPalette value={color} onChange={setColor} label="New group colour" />
      </div>
      <div>
        <p className="flex items-baseline justify-between text-[13px] font-semibold text-muted-foreground">
          <span id={`${id}-bri`}>Brightness</span>
          <span aria-hidden className="text-[15px] tabular-nums text-foreground">
            {brightness}%
          </span>
        </p>
        <Slider value={brightness} onChange={setBrightness} labelledBy={`${id}-bri`} valueText={`${brightness} %`} className="mt-1" />
      </div>
    </ModalCard>
  );
}
