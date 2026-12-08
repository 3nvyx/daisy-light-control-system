"use client";

import { Check, Minus, Pencil, Plus, Timer } from "lucide-react";
import { useState } from "react";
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

/** UC-4: 0–600 s; −/+ use 1 s steps under 2 min and 15 s steps from 2 to 10 min. */
export function TransitionControl({ value, onChange, saveState, disabled }: Props) {
  const [typing, setTyping] = useState(false);
  const [draft, setDraft] = useState(String(value));

  const commitDraft = () => {
    onChange(clampTransition(Number(draft)));
    setTyping(false);
  };

  return (
    <section className="rounded-[20px] border border-border bg-background p-4" aria-labelledby="transition-title">
      <div className="flex gap-3">
        <Timer className="mt-0.5 size-5 shrink-0" />
        <div>
          <h2 id="transition-title" className="text-[16px] font-semibold">
            Transition time
          </h2>
          <p className="text-[13px] text-muted-foreground">How long the lights take to fade in</p>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between gap-3">
        <button
          type="button"
          aria-label="Shorter"
          disabled={disabled || value <= MIN_TRANSITION}
          onClick={() => onChange(stepDown(value))}
          className="flex size-11 items-center justify-center rounded-full border border-border hover:bg-muted disabled:opacity-40"
        >
          <Minus className="size-5" />
        </button>
        <div className="flex flex-col items-center">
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
                className="h-11 w-24 rounded-xl border border-border text-center text-2xl font-semibold tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              <span className="text-sm text-muted-foreground">s</span>
            </form>
          ) : (
            <output aria-live="polite" className="text-[40px] font-semibold leading-none tabular-nums tracking-tight">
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
              className="mt-1.5 flex min-h-8 items-center gap-1 text-[13px] font-medium underline underline-offset-2"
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
          className="flex size-11 items-center justify-center rounded-full border border-border hover:bg-muted disabled:opacity-40"
        >
          <Plus className="size-5" />
        </button>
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
              "h-10 rounded-xl text-[14px] font-medium transition-colors",
              value === p.seconds ? "bg-primary text-primary-foreground" : "bg-muted hover:bg-zinc-200",
            )}
          >
            {p.label}
          </button>
        ))}
      </div>

      <p className="mt-3 text-xs text-muted-foreground">0 s to 10 min. 1 s steps under 2 min, 15 s steps above.</p>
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
