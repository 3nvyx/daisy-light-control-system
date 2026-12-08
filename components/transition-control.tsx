"use client";

import { Check, Minus, Pencil, Plus } from "lucide-react";
import { useRef, useState } from "react";
import { cn } from "@/lib/utils";
import {
  MAX_TRANSITION,
  MIN_TRANSITION,
  TRANSITION_PRESETS,
  clampTransition,
  formatTransition,
  stepDown,
  stepUp,
} from "@/lib/transition";

type Props = {
  value: number;
  onChange: (seconds: number) => void;
  saveState: "idle" | "saving" | "saved" | "error";
  disabled?: boolean;
};

// Slider geometry only: the first half of the track covers 0 to 2 min in 1 s steps,
// the second half 2 to 10 min in 15 s steps. Keyboard steps use stepUp/stepDown from lib.
const FINE = 120;
const COARSE = 15;
const toPos = (s: number) => (s <= FINE ? (s / FINE) * 0.5 : 0.5 + ((s - FINE) / (MAX_TRANSITION - FINE)) * 0.5);
function fromPos(p: number) {
  const x = Math.min(1, Math.max(0, p));
  if (x <= 0.5) return Math.round((x / 0.5) * FINE);
  return Math.min(MAX_TRANSITION, FINE + Math.round((((x - 0.5) / 0.5) * (MAX_TRANSITION - FINE)) / COARSE) * COARSE);
}
// The fill never shrinks below the handle, so the handle always sits inside it.
const MIN_FILL = 18;
const TICKS = [
  { label: "0 s", s: 0 },
  { label: "1 min", s: 60 },
  { label: "2 min", s: 120 },
  { label: "5 min", s: 300 },
  { label: "10 min", s: 600 },
];

function repeat(fn: (s: number) => number, s: number, times: number) {
  let v = s;
  for (let i = 0; i < times; i++) v = fn(v);
  return v;
}

/** UC-4: 0–600 s; fine 1 s steps under 2 min and 15 s steps from 2 to 10 min. */
export function TransitionControl({ value, onChange, saveState, disabled }: Props) {
  const [typing, setTyping] = useState(false);
  const [draft, setDraft] = useState(String(value));
  const trackRef = useRef<HTMLDivElement>(null);
  const pos = toPos(clampTransition(value));

  const commitDraft = () => {
    onChange(clampTransition(Number(draft)));
    setTyping(false);
  };

  function setFromPointer(clientX: number) {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= MIN_FILL) return;
    const next = fromPos((clientX - rect.left - MIN_FILL) / (rect.width - MIN_FILL));
    if (next !== value) onChange(next);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (disabled) return;
    const next =
      e.key === "ArrowRight" || e.key === "ArrowUp"
        ? stepUp(value)
        : e.key === "ArrowLeft" || e.key === "ArrowDown"
          ? stepDown(value)
          : e.key === "PageUp"
            ? repeat(stepUp, value, 10)
            : e.key === "PageDown"
              ? repeat(stepDown, value, 10)
              : e.key === "Home"
                ? MIN_TRANSITION
                : e.key === "End"
                  ? MAX_TRANSITION
                  : null;
    if (next === null) return;
    e.preventDefault();
    if (next !== value) onChange(next);
  }

  return (
    <section className="rounded-[24px] bg-card p-5" aria-labelledby="transition-title">
      <h2 id="transition-title" className="text-[17px] font-bold">
        Transition time
      </h2>
      <p className="text-[13px] text-muted-foreground">How long the lights take to fade in</p>

      <div className="mt-4 flex items-center justify-between gap-3">
        <button
          type="button"
          aria-label="Shorter"
          disabled={disabled || value <= MIN_TRANSITION}
          onClick={() => onChange(stepDown(value))}
          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white/8 hover:bg-white/14 disabled:opacity-35"
        >
          <Minus className="size-5" />
        </button>
        <div className="flex min-w-0 flex-col items-center">
          {typing ? (
            <form
              className="flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                commitDraft();
              }}
            >
              <label className="sr-only" htmlFor="exact-seconds">
                Transition time in seconds
              </label>
              <input
                id="exact-seconds"
                type="number"
                inputMode="numeric"
                min={MIN_TRANSITION}
                max={MAX_TRANSITION}
                autoFocus
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={commitDraft}
                className="h-12 w-28 rounded-2xl bg-white/8 text-center text-2xl font-bold tabular-nums ring-1 ring-white/15"
              />
              <span className="text-sm text-muted-foreground">s</span>
            </form>
          ) : (
            <output aria-live="polite" className="text-[40px] font-bold leading-none tabular-nums tracking-[-0.02em] sm:text-[44px]">
              {formatTransition(value)}
            </output>
          )}
          {!typing && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                setDraft(String(value));
                setTyping(true);
              }}
              className="mt-1 flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-[13px] font-semibold text-muted-foreground hover:text-foreground disabled:opacity-40"
            >
              <Pencil className="size-3.5" /> Type exact time
            </button>
          )}
        </div>
        <button
          type="button"
          aria-label="Longer"
          disabled={disabled || value >= MAX_TRANSITION}
          onClick={() => onChange(stepUp(value))}
          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white/8 hover:bg-white/14 disabled:opacity-35"
        >
          <Plus className="size-5" />
        </button>
      </div>

      <div className={cn("mt-3", disabled && "opacity-40")}>
        <div
          ref={trackRef}
          role="slider"
          tabIndex={disabled ? -1 : 0}
          aria-labelledby="transition-title"
          aria-valuemin={MIN_TRANSITION}
          aria-valuemax={MAX_TRANSITION}
          aria-valuenow={value}
          aria-valuetext={formatTransition(value)}
          aria-disabled={disabled || undefined}
          onKeyDown={onKeyDown}
          onPointerDown={(e) => {
            if (disabled) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            setFromPointer(e.clientX);
          }}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) setFromPointer(e.clientX);
          }}
          className={cn(
            "relative h-14 touch-none select-none overflow-hidden rounded-[18px] bg-white/10",
            disabled ? "cursor-not-allowed" : "cursor-pointer",
          )}
        >
          <div
            aria-hidden
            className="absolute inset-y-0 left-0 bg-gradient-to-r from-amber to-amber-foreground"
            style={{ width: `calc(${MIN_FILL}px + (100% - ${MIN_FILL}px) * ${pos})` }}
          />
          <div
            aria-hidden
            className="absolute top-1/2 h-7 w-1 -translate-y-1/2 rounded-full bg-white shadow-[0_0_0_2px_rgba(0,0,0,0.25)]"
            style={{ left: `calc(${MIN_FILL}px + (100% - ${MIN_FILL}px) * ${pos} - 10px)` }}
          />
        </div>
        <div aria-hidden className="relative mt-2 h-4 text-[11px] font-medium text-muted-foreground">
          {TICKS.map((t) => {
            const p = toPos(t.s) * 100;
            return (
              <span
                key={t.s}
                className="absolute top-0 whitespace-nowrap"
                style={
                  p === 0
                    ? { left: 0 }
                    : p === 100
                      ? { right: 0 }
                      : { left: `calc(${MIN_FILL}px + (100% - ${MIN_FILL}px) * ${p / 100})`, transform: "translateX(-50%)" }
                }
              >
                {t.label}
              </span>
            );
          })}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-4 gap-2" role="group" aria-label="Presets">
        {TRANSITION_PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            disabled={disabled}
            aria-pressed={value === p.seconds}
            onClick={() => onChange(p.seconds)}
            className={cn(
              "h-11 rounded-full text-[14px] font-semibold transition-colors disabled:opacity-40",
              value === p.seconds ? "bg-cta text-cta-foreground" : "bg-white/8 hover:bg-white/14",
            )}
          >
            {p.label}
          </button>
        ))}
      </div>

      <p className="mt-4 text-xs text-muted-foreground">0 s to 10 min. 1 s steps under 2 min, 15 s steps above.</p>
      <p className="mt-1.5 flex h-4 items-center gap-1.5 text-xs text-muted-foreground" aria-live="polite">
        {saveState === "saved" && (
          <>
            <Check className="size-3.5 text-success" /> Saved for this scene on your account
          </>
        )}
        {saveState === "saving" && "Saving…"}
        {saveState === "error" && <span className="text-danger">Couldn’t save. It still applies this time.</span>}
      </p>
    </section>
  );
}
