"use client";

import { Check, Plus } from "lucide-react";
import { useId, useState, useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";
import { hexToHsv, hsvToHex, normalizeHex, type Hsv } from "./color";
import { Slider, inputClass, softButton } from "./controls";
import { ModalCard, primaryButton } from "./modal-card";

// Colour as a palette of swatches, the way Google Sheets and Excel do it, instead of a colour wheel.
// The first row is white light as a scale, the way Sheets starts with black to white: warm candle on the left, pure
// white in the middle, cool daylight on the right, in even steps. Then eight hues, each strong, soft and pale.
// No dark shades: how bright a light is has its own slider. Custom: the + opens the app's own picker in a dialog, and
// every colour added there is kept in the Custom row, newest first, in this browser.

type Swatch = { hex: string; name: string };

const WHITES: Swatch[] = [
  { hex: "#FFB46B", name: "Candle white, 2200 K" },
  { hex: "#FFC891", name: "Warm white, 2700 K" },
  { hex: "#FFDDB8", name: "Soft white, 3200 K" },
  { hex: "#FFEEDD", name: "Neutral white, 4000 K" },
  { hex: "#FFFFFF", name: "White, 5500 K" },
  { hex: "#EEF3FF", name: "Daylight, 6500 K" },
  { hex: "#DDE7FF", name: "Cool daylight, 8000 K" },
  { hex: "#C9D9FF", name: "Blue sky, 10000 K" },
];

const HUES: [name: string, strong: string, soft: string, pale: string][] = [
  ["red", "#FF3B30", "#FF938D", "#FFCECB"],
  ["orange", "#FF8A00", "#FFBF73", "#FFE2BF"],
  ["yellow", "#FFD60A", "#FFE878", "#FFF5C2"],
  ["green", "#34C759", "#8FE0A4", "#CCF1D6"],
  ["teal", "#00C7BE", "#73E0DB", "#BFF1EF"],
  ["blue", "#0A84FF", "#78BBFF", "#C2E0FF"],
  ["purple", "#8E5CF7", "#C1A5FB", "#E3D6FD"],
  ["pink", "#FF2D92", "#FF8CC3", "#FFCAE4"],
];

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const ROWS: Swatch[][] = [
  WHITES,
  HUES.map(([n, strong]) => ({ hex: strong, name: cap(n) })),
  HUES.map(([n, , soft]) => ({ hex: soft, name: `Soft ${n}` })),
  HUES.map(([n, , , pale]) => ({ hex: pale, name: `Pale ${n}` })),
];
const PALETTE = new Set(ROWS.flat().map((s) => s.hex));
const COLS = 8;

// ---- Custom colours: kept in localStorage, newest first ----

const KEY = "daisy.designer.customColors";
const MAX_CUSTOM = 16;
const NONE: readonly string[] = [];
const listeners = new Set<() => void>();
let cache: readonly string[] | null = null;
const HEX = /^#[0-9A-F]{6}$/;

function readCustom(): readonly string[] {
  if (cache) return cache;
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    cache = Array.isArray(parsed) ? parsed.filter((c): c is string => typeof c === "string" && HEX.test(c)).slice(0, MAX_CUSTOM) : NONE;
  } catch {
    cache = NONE;
  }
  return cache ?? NONE;
}

function saveCustom(hex: string) {
  if (PALETTE.has(hex)) return; // already a swatch
  cache = [hex, ...readCustom().filter((c) => c !== hex)].slice(0, MAX_CUSTOM);
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {}
  listeners.forEach((cb) => cb());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY || e.key === null) {
      cache = null;
      cb();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

/** Dark check on light swatches, white on strong ones. */
function isLight(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return 0.299 * r + 0.587 * g + 0.114 * b > 160;
}

export function ColorPalette({
  value,
  onChange,
  label,
  disabled,
  snapshot,
}: {
  value: string;
  onChange: (hex: string) => void;
  /** What the colour is for, e.g. "Pendant L colour". */
  label: string;
  disabled?: boolean;
  /**
   * Called as the custom picker opens; returns how to put things back if it's cancelled (the picker previews live).
   * Default: the colour it opened with. A light passes its own, so Cancel can hand it back to its group's colour.
   */
  snapshot?: () => () => void;
}) {
  const id = useId();
  // While the custom picker is open: how to undo its live preview.
  const [picking, setPicking] = useState<{ restore: () => void } | null>(null);
  const custom = useSyncExternalStore(subscribe, readCustom, () => NONE);
  const current = value.toUpperCase();
  // A colour that's neither a swatch nor saved yet (e.g. from an older scene) still shows, selected, at the front.
  const customRow = PALETTE.has(current) || custom.includes(current) ? custom : [current, ...custom];

  /**
   * A set of swatches as one radio group: one tab stop (the chosen swatch, else the first), arrow keys move and
   * choose within it, eight to a row.
   */
  const radios = (list: Swatch[], groupLabel: string, rows: Swatch[][] | null) => {
    const tabbable = Math.max(
      0,
      list.findIndex((s) => s.hex === current),
    );
    const onKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, i: number) => {
      const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: COLS, ArrowUp: -COLS }[e.key];
      const next = step !== undefined ? i + step : e.key === "Home" ? 0 : e.key === "End" ? list.length - 1 : null;
      if (next === null) return;
      e.preventDefault();
      if (next < 0 || next >= list.length) return;
      onChange(list[next].hex);
      const group = e.currentTarget.closest("[role=radiogroup]");
      group?.querySelectorAll<HTMLButtonElement>("[role=radio]")[next]?.focus();
    };
    const swatch = ({ hex, name }: Swatch, i: number) => {
      const selected = hex === current;
      return (
        <button
          key={hex}
          type="button"
          role="radio"
          aria-checked={selected}
          aria-label={name}
          tabIndex={i === tabbable ? 0 : -1}
          disabled={disabled}
          onClick={() => onChange(hex)}
          onKeyDown={(e) => onKeyDown(e, i)}
          className="group flex aspect-square min-w-0 items-center justify-center rounded-full disabled:cursor-not-allowed disabled:opacity-45"
        >
          <span
            aria-hidden
            className={cn(
              "flex size-full max-h-9 max-w-9 items-center justify-center rounded-full ring-1 ring-inset ring-white/15 transition-transform duration-150 group-hover:scale-110 group-active:scale-95 motion-reduce:transition-none",
              selected && "ring-2 ring-white ring-offset-2 ring-offset-card",
            )}
            style={{ backgroundColor: hex }}
          >
            {selected && <Check className={cn("size-4", isLight(hex) ? "text-black/75" : "text-white")} strokeWidth={3} />}
          </span>
        </button>
      );
    };
    // The palette is its rows of eight; the custom colours sit in the grid row they share with the + (display:
    // contents keeps the + out of the radio group without leaving the grid).
    return rows ? (
      <div role="radiogroup" aria-label={groupLabel} className="flex flex-col gap-1.5">
        {rows.map((row, r) => (
          <div key={r} className="grid grid-cols-8 gap-1.5">
            {row.map((s, c) => swatch(s, r * COLS + c))}
          </div>
        ))}
      </div>
    ) : (
      <div role="radiogroup" aria-label={groupLabel} className="contents">
        {list.map(swatch)}
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-1.5">
      {radios(ROWS.flat(), label, ROWS)}

      <p id={`${id}-custom`} className="mt-2 text-[12px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
        Custom
      </p>
      <div className="grid grid-cols-8 gap-1.5">
        {customRow.length > 0 &&
          radios(
            customRow.map((hex) => ({ hex, name: hex })),
            `${label}, custom`,
            null,
          )}
        <button
          type="button"
          disabled={disabled}
          onClick={() => setPicking({ restore: snapshot?.() ?? (() => onChange(current)) })}
          aria-label="Add a custom colour"
          className="group flex aspect-square min-w-0 items-center justify-center rounded-full disabled:cursor-not-allowed disabled:opacity-45"
        >
          <span className="flex size-full max-h-9 max-w-9 items-center justify-center rounded-full text-muted-foreground ring-1 ring-inset ring-white/25 transition-colors group-hover:bg-white/8 group-hover:text-foreground">
            <Plus aria-hidden className="size-4" />
          </span>
        </button>
      </div>
      {picking && (
        <CustomColorDialog
          initial={current}
          onPreview={onChange}
          onCancel={() => {
            picking.restore();
            setPicking(null);
          }}
          onAdd={(hex) => {
            saveCustom(hex);
            onChange(hex);
            setPicking(null);
          }}
        />
      )}
    </div>
  );
}

/**
 * "Custom colour" in the editor's ModalCard, like New group: a shade area, a hue bar (the app's slider on a
 * spectrum) and the hex code. The light follows as you drag; Cancel puts the colour back, Add colour keeps it and
 * saves it to the Custom row. Every button is type="button": this can open inside the New group form.
 */
function CustomColorDialog({
  initial,
  onPreview,
  onCancel,
  onAdd,
}: {
  initial: string;
  onPreview: (hex: string) => void;
  onCancel: () => void;
  onAdd: (hex: string) => void;
}) {
  const id = useId();
  // HSV kept here: hex loses the hue at white and grey, which would make the handles jump.
  const [hsv, setHsv] = useState<Hsv>(() => hexToHsv(initial));
  const [text, setText] = useState<string | null>(null);
  const hex = hsvToHex(hsv);
  const typed = text ?? hex;
  const parsed = normalizeHex(typed);

  function set(next: Hsv) {
    setHsv(next);
    setText(null);
    onPreview(hsvToHex(next));
  }
  const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
  const fromArea = (e: React.PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    set({ h: hsv.h, s: clamp01((e.clientX - r.left) / r.width), v: clamp01(1 - (e.clientY - r.top) / r.height) });
  };
  const commitText = () => {
    if (parsed) set(hexToHsv(parsed));
    else setText(null);
  };
  const pct = (n: number) => Math.round(n * 100);

  return (
    <ModalCard
      title="Custom colour"
      width="24rem"
      onClose={onCancel}
      footer={
        <>
          <button type="button" onClick={onCancel} className={softButton}>
            Cancel
          </button>
          <button type="button" disabled={!parsed} onClick={() => parsed && onAdd(parsed)} className={primaryButton}>
            Add colour
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div
          role="slider"
          tabIndex={0}
          aria-label="Saturation and shade"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct(hsv.s)}
          aria-valuetext={`Saturation ${pct(hsv.s)} %, shade ${pct(hsv.v)} %`}
          onKeyDown={(e) => {
            const d = e.shiftKey ? 0.1 : 0.01;
            const { h, s, v } = hsv;
            const next =
              e.key === "ArrowRight"
                ? { h, s: clamp01(s + d), v }
                : e.key === "ArrowLeft"
                  ? { h, s: clamp01(s - d), v }
                  : e.key === "ArrowUp"
                    ? { h, s, v: clamp01(v + d) }
                    : e.key === "ArrowDown"
                      ? { h, s, v: clamp01(v - d) }
                      : null;
            if (!next) return;
            e.preventDefault();
            set(next);
          }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            fromArea(e);
          }}
          onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && fromArea(e)}
          className="relative h-44 cursor-crosshair touch-none select-none rounded-[18px] ring-1 ring-inset ring-white/10"
          style={{
            backgroundColor: `hsl(${hsv.h} 100% 50%)`,
            backgroundImage: "linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent)",
          }}
        >
          <span
            aria-hidden
            className="pointer-events-none absolute size-5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-white shadow-[0_0_0_1px_rgba(0,0,0,0.3),0_2px_6px_rgba(0,0,0,0.4)]"
            style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, backgroundColor: hex }}
          />
        </div>

        <Slider
          value={Math.round(hsv.h)}
          onChange={(h) => set({ ...hsv, h })}
          min={0}
          max={360}
          label="Hue"
          valueText={`Hue ${Math.round(hsv.h)} degrees`}
          track="linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)"
        />

        <div className="flex items-center gap-3">
          <span
            aria-hidden
            className="size-12 shrink-0 rounded-full ring-1 ring-inset ring-white/15"
            style={{ backgroundColor: parsed ?? hex }}
          />
          <label htmlFor={`${id}-hex`} className="sr-only">
            Hex code
          </label>
          <input
            id={`${id}-hex`}
            value={typed}
            spellCheck={false}
            autoComplete="off"
            maxLength={7}
            aria-invalid={!parsed}
            onChange={(e) => setText(e.target.value)}
            onBlur={commitText}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                commitText();
              }
            }}
            className={cn(inputClass, "font-mono uppercase tabular-nums")}
          />
        </div>
      </div>
    </ModalCard>
  );
}
