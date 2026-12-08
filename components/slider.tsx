"use client";

import { useRef } from "react";
import { cn } from "@/lib/utils";

// The app's one slider, in the shadcn / Linear style: a hairline track, a white fill and a small white dot, on a
// 44px touch row so it's still easy to grab on iPad. Plain on purpose. Used for brightness and transition time.

/** Thumb diameter in px. The thumb stays inside the row, so its centre runs from THUMB/2 to 100% - THUMB/2. */
const THUMB = 16;

/** CSS `left` for something lined up with the thumb's centre at position p (0 to 1), e.g. tick labels. */
export const sliderOffset = (p: number) => `calc(${THUMB / 2}px + (100% - ${THUMB}px) * ${p})`;

export function Slider({
  value,
  onChange,
  min = 0,
  max = 100,
  label,
  labelledBy,
  valueText,
  disabled,
  toPosition,
  fromPosition,
  onKeyDown,
  track,
  className,
}: {
  value: number;
  onChange: (next: number) => void;
  min?: number;
  max?: number;
  label?: string;
  labelledBy?: string;
  valueText?: string;
  disabled?: boolean;
  /** A non-linear track: value to position (0 to 1) and back. Defaults to linear between min and max. */
  toPosition?: (value: number) => number;
  fromPosition?: (position: number) => number;
  /** Replaces the default keys (arrows ±1, Page ±10, Home, End). Call preventDefault for keys it handles. */
  onKeyDown?: (e: React.KeyboardEvent) => void;
  /** A CSS background for the track (e.g. the hue spectrum) instead of the white fill. */
  track?: string;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const clamp = (v: number) => Math.min(max, Math.max(min, v));
  const pos = Math.min(1, Math.max(0, toPosition ? toPosition(value) : (clamp(value) - min) / (max - min)));

  const set = (next: number) => {
    const v = Math.round(clamp(next));
    if (v !== value) onChange(v);
  };
  const fromPointer = (clientX: number) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r || r.width <= THUMB) return;
    const p = Math.min(1, Math.max(0, (clientX - r.left - THUMB / 2) / (r.width - THUMB)));
    set(fromPosition ? fromPosition(p) : min + p * (max - min));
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
        if (onKeyDown) return onKeyDown(e);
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
        "group/slider relative h-11 w-full touch-none select-none rounded-full",
        disabled ? "cursor-not-allowed opacity-40" : "cursor-pointer",
        className,
      )}
    >
      <div
        aria-hidden
        className={cn("absolute inset-x-0 top-1/2 -translate-y-1/2 overflow-hidden rounded-full", track ? "h-2" : "h-1 bg-white/12")}
        style={track ? { backgroundImage: track } : undefined}
      >
        {!track && <div className="h-full rounded-full bg-white" style={{ width: sliderOffset(pos) }} />}
      </div>
      <div
        aria-hidden
        className="absolute top-1/2 size-4 -translate-y-1/2 rounded-full bg-white shadow-[0_0_0_4px_rgba(255,255,255,0.08)] transition-transform duration-150 group-hover/slider:scale-110 group-active/slider:scale-125 motion-reduce:transition-none"
        style={{ left: `calc((100% - ${THUMB}px) * ${pos})` }}
      />
    </div>
  );
}
