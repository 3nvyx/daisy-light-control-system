"use client";

import { useId, useState } from "react";
import { cn } from "@/lib/utils";
import { hexToHsv, hsvToHex, normalizeHex, type Hsv } from "./color";
import { inputClass } from "./controls";

const pct = (n: number) => Math.round(n * 100);
const HUE_TRACK = "linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)";

/**
 * Saturation and shade area, hue slider and hex field. Both sliders work from the keyboard:
 * in the area, Left/Right change saturation and Up/Down the shade (Shift for steps of 10).
 */
export function ColorPicker({
  value,
  onChange,
  label,
  disabled,
}: {
  value: string;
  onChange: (hex: string) => void;
  /** What the colour is for, e.g. "Pendant L colour". */
  label: string;
  disabled?: boolean;
}) {
  const id = useId();
  // Keep HSV locally: hex loses the hue at grey and black, which would make the handles jump.
  const [state, setState] = useState(() => ({ hex: value, hsv: hexToHsv(value) }));
  const [text, setText] = useState<{ for: string; value: string } | null>(null);
  if (state.hex !== value) setState({ hex: value, hsv: hexToHsv(value) });
  const { h, s, v } = state.hsv;

  function commit(hsv: Hsv) {
    const hex = hsvToHex(hsv);
    setState({ hex, hsv });
    if (hex !== value) onChange(hex);
  }

  const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
  // Pointer handlers measure the element they're on, so no refs are needed.
  const fromArea = (e: React.PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    commit({ h, s: clamp01((e.clientX - r.left) / r.width), v: clamp01(1 - (e.clientY - r.top) / r.height) });
  };
  const fromHue = (e: React.PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    commit({ h: clamp01((e.clientX - r.left) / r.width) * 360, s, v });
  };
  const start = (move: (e: React.PointerEvent<HTMLElement>) => void) => (e: React.PointerEvent<HTMLElement>) => {
    if (disabled) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    move(e);
  };
  const follow = (move: (e: React.PointerEvent<HTMLElement>) => void) => (e: React.PointerEvent<HTMLElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) move(e);
  };

  const hexText = text?.for === value ? text.value : value;
  const parsed = normalizeHex(hexText);
  const commitText = () => {
    if (parsed && parsed !== value) onChange(parsed);
    setText(null);
  };

  return (
    <div className={cn("flex flex-col gap-3", disabled && "opacity-45")}>
      <div
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={`${label}, saturation and shade`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct(s)}
        aria-valuetext={`Saturation ${pct(s)} %, shade ${pct(v)} %`}
        aria-disabled={disabled || undefined}
        onKeyDown={(e) => {
          if (disabled) return;
          const d = e.shiftKey ? 0.1 : 0.01;
          const next =
            e.key === "ArrowRight" ? { h, s: clamp01(s + d), v }
            : e.key === "ArrowLeft" ? { h, s: clamp01(s - d), v }
            : e.key === "ArrowUp" ? { h, s, v: clamp01(v + d) }
            : e.key === "ArrowDown" ? { h, s, v: clamp01(v - d) }
            : null;
          if (!next) return;
          e.preventDefault();
          commit(next);
        }}
        onPointerDown={start(fromArea)}
        onPointerMove={follow(fromArea)}
        className={cn("relative h-40 touch-none select-none rounded-[18px]", disabled ? "cursor-not-allowed" : "cursor-crosshair")}
        style={{
          backgroundColor: `hsl(${h} 100% 50%)`,
          backgroundImage: "linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent)",
        }}
      >
        <span
          aria-hidden
          className="pointer-events-none absolute size-5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-[3px] ring-white shadow-[0_0_0_1px_rgba(0,0,0,0.35),0_2px_6px_rgba(0,0,0,0.5)]"
          style={{ left: `${s * 100}%`, top: `${(1 - v) * 100}%`, backgroundColor: value }}
        />
      </div>

      <div
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={`${label}, hue`}
        aria-valuemin={0}
        aria-valuemax={360}
        aria-valuenow={Math.round(h)}
        aria-valuetext={`Hue ${Math.round(h)} degrees`}
        aria-disabled={disabled || undefined}
        onKeyDown={(e) => {
          if (disabled) return;
          const d = e.shiftKey || e.key.startsWith("Page") ? 10 : 1;
          const step = { ArrowRight: d, ArrowUp: d, PageUp: d, ArrowLeft: -d, ArrowDown: -d, PageDown: -d }[e.key];
          const next = step !== undefined ? Math.min(360, Math.max(0, h + step)) : e.key === "Home" ? 0 : e.key === "End" ? 360 : null;
          if (next === null) return;
          e.preventDefault();
          commit({ h: next, s, v });
        }}
        onPointerDown={start(fromHue)}
        onPointerMove={follow(fromHue)}
        className={cn("relative flex h-11 touch-none select-none items-center", disabled ? "cursor-not-allowed" : "cursor-pointer")}
      >
        <div aria-hidden className="h-3 w-full rounded-full" style={{ backgroundImage: HUE_TRACK }} />
        <span
          aria-hidden
          className="pointer-events-none absolute top-1/2 size-6 -translate-x-1/2 -translate-y-1/2 rounded-full ring-[3px] ring-white shadow-[0_0_0_1px_rgba(0,0,0,0.35),0_2px_6px_rgba(0,0,0,0.5)]"
          style={{ left: `clamp(12px, ${(h / 360) * 100}%, calc(100% - 12px))`, backgroundColor: `hsl(${h} 100% 50%)` }}
        />
      </div>

      <div className="flex items-center gap-3">
        <span aria-hidden className="size-12 shrink-0 rounded-2xl ring-1 ring-white/15" style={{ backgroundColor: value }} />
        <label htmlFor={`${id}-hex`} className="sr-only">
          {label}, hex code
        </label>
        <input
          id={`${id}-hex`}
          value={hexText}
          disabled={disabled}
          spellCheck={false}
          autoComplete="off"
          maxLength={7}
          aria-invalid={!parsed}
          aria-describedby={!parsed ? `${id}-hex-error` : undefined}
          onChange={(e) => setText({ for: value, value: e.target.value })}
          onBlur={commitText}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commitText();
            } else if (e.key === "Escape") setText(null);
          }}
          className={cn(inputClass, "font-mono uppercase tabular-nums")}
        />
      </div>
      {!parsed && (
        <p id={`${id}-hex-error`} className="text-[13px] text-danger">
          Use a hex code like #FB923C.
        </p>
      )}
    </div>
  );
}
