"use client";

import { cn } from "@/lib/utils";

/** Secondary pill button on the page background (header actions). */
export const pillButton =
  "inline-flex h-11 items-center justify-center gap-2 rounded-full bg-card px-4 text-[15px] font-semibold ring-1 ring-white/[0.08] transition-colors hover:bg-card-raised disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-card";

/** Quiet button inside a card. */
export const softButton =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-white/8 px-4 text-[15px] font-semibold transition-colors hover:bg-white/14 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-white/8";

/** Round 44px icon button on a card (the cards' + buttons). Give it an aria-label. */
export const iconButton =
  "flex size-11 shrink-0 items-center justify-center rounded-full bg-white/8 transition-colors hover:bg-white/14 disabled:cursor-not-allowed disabled:opacity-40";

export const inputClass =
  "h-12 w-full rounded-2xl bg-white/[0.06] px-4 text-[15px] ring-1 ring-white/[0.12] placeholder:text-muted-foreground aria-[invalid=true]:ring-danger disabled:opacity-60";

/** The app's on/off switch (Home, Scene Detail), sized for cards: 44 px target. */
export function Switch({
  checked,
  onChange,
  label,
  disabled,
  className,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "flex h-11 w-[60px] shrink-0 items-center justify-center rounded-full disabled:cursor-not-allowed disabled:opacity-45",
        className,
      )}
    >
      <span
        className={cn(
          "flex h-[30px] w-[52px] items-center rounded-full p-[3px] transition-colors",
          checked ? "bg-white" : "bg-white/12 ring-1 ring-white/25",
        )}
      >
        <span
          className={cn(
            "size-6 rounded-full shadow transition-transform duration-200 motion-reduce:transition-none",
            checked ? "translate-x-[22px] bg-black" : "translate-x-0 bg-white",
          )}
        />
      </span>
    </button>
  );
}

/** The app's slider (components/slider.tsx), re-exported for the editor. */
export { Slider } from "@/components/slider";

/** A dark card section with a title and optional subtitle and action. */
export function Card({
  title,
  subtitle,
  action,
  children,
  className,
  id,
  active,
  onActivate,
}: {
  title: string;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  id: string;
  /** Its selection is what the editor card on the right shows: drawn with a white ring. */
  active?: boolean;
  /** A tap anywhere on the card (not its action button or a dialog opened from it) makes it the active card. */
  onActivate?: () => void;
}) {
  return (
    <section
      aria-labelledby={id}
      // Not from a dialog opened from the card, nor from the card's own + (it opens a dialog of its own).
      onClick={onActivate && ((e) => !(e.target as Element).closest("dialog, [data-card-action]") && onActivate())}
      className={cn(
        "min-w-0 rounded-[24px] bg-card p-5 ring-white transition-shadow duration-200 motion-reduce:transition-none",
        active ? "ring-2" : "ring-0",
        className,
      )}
    >
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <h2 id={id} className="text-[17px] font-bold [overflow-wrap:anywhere]">
            {title}
          </h2>
          {subtitle && <div className="text-[13px] text-muted-foreground">{subtitle}</div>}
        </div>
        {action && <div data-card-action>{action}</div>}
      </div>
      {children}
    </section>
  );
}
