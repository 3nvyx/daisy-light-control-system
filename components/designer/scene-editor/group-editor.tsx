"use client";

import { Trash2 } from "lucide-react";
import { useId } from "react";
import { LIMITS, type DraftGroup } from "@/lib/designer/types";
import { ColorPalette } from "./color-palette";
import { Slider } from "./controls";

/**
 * The selected group, in the editor card on the right (where a selected light goes): name, colour, brightness
 * and Delete. Which lights are in it is picked on the group's card on the left.
 */
export function GroupEditor({
  group,
  memberCount,
  error,
  readOnly,
  onChange,
  onDelete,
}: {
  group: DraftGroup;
  memberCount: number;
  error?: string;
  readOnly: boolean;
  onChange: (patch: Partial<DraftGroup>) => void;
  onDelete: () => void;
}) {
  const id = useId();
  const label = group.name.trim() || "Unnamed";

  return (
    <section aria-labelledby={`${id}-name`} className="flex min-w-0 flex-col gap-4 rounded-[24px] bg-card p-5">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <label htmlFor={`${id}-name`} className="sr-only">
            Group name
          </label>
          {/* The name is the panel's title, edited in place. */}
          <input
            id={`${id}-name`}
            value={group.name}
            maxLength={LIMITS.groupName}
            disabled={readOnly}
            placeholder="Group name"
            autoComplete="off"
            aria-invalid={!!error}
            aria-describedby={error ? `${id}-error` : `${id}-count`}
            onChange={(e) => onChange({ name: e.target.value })}
            className="-ml-2 h-11 w-[calc(100%+0.5rem)] min-w-0 rounded-xl bg-transparent px-2 text-[20px] font-bold tracking-[-0.01em] ring-1 ring-transparent placeholder:text-muted-foreground hover:ring-white/10 focus:bg-white/[0.06] focus-visible:outline-none focus:ring-white/25 aria-[invalid=true]:ring-danger disabled:hover:ring-transparent"
          />
          {error ? (
            <p id={`${id}-error`} role="alert" className="text-[13px] font-medium text-danger">
              {error}
            </p>
          ) : (
            <p id={`${id}-count`} className="text-[13px] text-muted-foreground">
              Group of {memberCount} {memberCount === 1 ? "light" : "lights"}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onDelete}
          disabled={readOnly}
          aria-label={`Delete ${label} group`}
          className="-mr-2 flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-white/8 hover:text-danger disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Trash2 className="size-5" />
        </button>
      </div>

      <div>
        <p className="mb-2 text-[13px] font-semibold text-muted-foreground">Colour</p>
        <ColorPalette value={group.color} onChange={(color) => onChange({ color })} label={`${label} group colour`} disabled={readOnly} />
      </div>

      <div>
        <p className="flex items-baseline justify-between text-[13px] font-semibold text-muted-foreground">
          <span id={`${id}-bri`}>Brightness</span>
          <span aria-hidden className="text-[15px] tabular-nums text-foreground">
            {group.brightness}%
          </span>
        </p>
        <Slider
          value={group.brightness}
          onChange={(brightness) => onChange({ brightness })}
          labelledBy={`${id}-bri`}
          valueText={`${group.brightness} %`}
          disabled={readOnly}
          className="mt-1"
        />
      </div>
    </section>
  );
}
