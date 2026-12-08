"use client";

import { useRef } from "react";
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
      className={cn("flex h-11 w-[60px] shrink-0 items-center justify-center rounded-full disabled:cursor-not-allowed disabled:opacity-45", className)}
    >
      <span className={cn("flex h-[30px] w-[52px] items-center rounded-full p-[3px] transition-colors", checked ? "bg-white" : "bg-white/12 ring-1 ring-white/25")}>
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

/**
 * A horizontal 0..max slider in the Transition control's style: amber fill, white handle.
 * Arrows step 1, Page Up/Down step 10, Home/End jump to the ends. Pointer drag anywhere on the track.
 */
export function Slider({
  value,
  onChange,
  label,
  labelledBy,
  min = 0,
  max = 100,
  valueText,
  disabled,
  compact,
  fill,
}: {
  value: number;
  onChange: (next: number) => void;
  label?: string;
  labelledBy?: string;
  min?: number;
  max?: number;
  valueText?: string;
  disabled?: boolean;
  compact?: boolean;
  /** CSS background for the filled part. Defaults to the app's amber. */
  fill?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const pos = (Math.min(max, Math.max(min, value)) - min) / (max - min);
  const minFill = compact ? 14 : 18;

  const set = (next: number) => {
    const v = Math.round(Math.min(max, Math.max(min, next)));
    if (v !== value) onChange(v);
  };
  const fromPointer = (clientX: number) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r || r.width <= minFill) return;
    set(min + ((clientX - r.left - minFill) / (r.width - minFill)) * (max - min));
  };

  return (
    <div
      ref={ref}
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label={label}
      aria-labelledby={labelledBy}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={valueText}
      aria-disabled={disabled || undefined}
      onKeyDown={(e) => {
        if (disabled) return;
        const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[e.key];
        if (step !== undefined) set(value + step);
        else if (e.key === "Home") set(min);
        else if (e.key === "End") set(max);
        else return;
        e.preventDefault();
      }}
      onPointerDown={(e) => {
        if (disabled) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        fromPointer(e.clientX);
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) fromPointer(e.clientX);
      }}
      className={cn(
        "relative w-full touch-none select-none overflow-hidden bg-white/10",
        compact ? "h-11 rounded-[14px]" : "h-14 rounded-[18px]",
        disabled ? "cursor-not-allowed opacity-45" : "cursor-pointer",
      )}
    >
      <div
        aria-hidden
        className={cn("absolute inset-y-0 left-0", !fill && "bg-gradient-to-r from-amber to-amber-foreground")}
        style={{ width: `calc(${minFill}px + (100% - ${minFill}px) * ${pos})`, background: fill }}
      />
      <div
        aria-hidden
        className={cn("absolute top-1/2 w-1 -translate-y-1/2 rounded-full bg-white shadow-[0_0_0_2px_rgba(0,0,0,0.25)]", compact ? "h-5" : "h-7")}
        style={{ left: `calc(${minFill}px + (100% - ${minFill}px) * ${pos} - ${compact ? 8 : 10}px)` }}
      />
    </div>
  );
}

/** A dark card section with a title and optional subtitle and action. */
export function Card({
  title,
  subtitle,
  action,
  children,
  className,
  id,
}: {
  title: string;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  id: string;
}) {
  return (
    <section aria-labelledby={id} className={cn("min-w-0 rounded-[24px] bg-card p-5", className)}>
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <h2 id={id} className="text-[17px] font-bold [overflow-wrap:anywhere]">
            {title}
          </h2>
          {subtitle && <div className="text-[13px] text-muted-foreground">{subtitle}</div>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
