import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

// Small shared pieces for the designer screens (scene list, assign dialog, clients). No state, safe on server or client.

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

// UTC so the server render and the browser agree (no hydration mismatch across time zones).
const DATE = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
export const formatDate = (iso: string) => DATE.format(new Date(iso));

export const initials = (first: string, last: string) => `${first[0] ?? ""}${last[0] ?? ""}`.toUpperCase() || "?";

/** The colour stops of a sceneSwatch gradient (up to 3), split at top-level commas. Falls back to the whole gradient. */
export function swatchStops(swatch: string): string[] {
  const open = swatch.indexOf("(");
  const close = swatch.lastIndexOf(")");
  if (open < 0 || close <= open) return [swatch];
  const parts: string[] = [];
  let depth = 0;
  let start = open + 1;
  for (let i = open + 1; i < close; i++) {
    const c = swatch[i];
    if (c === "(") depth++;
    else if (c === ")") depth--;
    else if (c === "," && depth === 0) {
      parts.push(swatch.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(swatch.slice(start, close).trim());
  // Drop the angle or direction ("135deg", "to right").
  const stops = parts.filter((p) => p && !/^(-?[\d.]+(deg|turn|rad|grad)\b|to\s)/.test(p));
  return stops.length ? stops.slice(0, 3) : [swatch];
}

/** A scene's colours as overlapping dots. `ring` matches the surface behind them so the overlap reads. */
export function SwatchDots({ swatch, ring = "ring-card", className }: { swatch: string; ring?: string; className?: string }) {
  return (
    <span aria-hidden className={cn("flex shrink-0 items-center", className)}>
      {swatchStops(swatch).map((stop, i) => (
        <span key={i} style={{ background: stop }} className={cn("size-6 rounded-full shadow-[inset_0_0_0_1px_rgba(255,255,255,0.14)] ring-2", ring, i > 0 && "-ml-2")} />
      ))}
    </span>
  );
}

/** Round initials badge for a client (soft amber, so it reads apart from the designer's own solid amber avatar). */
export function ClientAvatar({ first, last, className }: { first: string; last: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-10 shrink-0 items-center justify-center rounded-full bg-amber-soft text-[13px] font-bold text-amber-foreground",
        className,
      )}
    >
      {initials(first, last)}
    </span>
  );
}

export function Badge({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex h-6 shrink-0 items-center gap-1 rounded-full bg-white/[0.08] px-2.5 text-[12px] font-semibold", className)}>
      {children}
    </span>
  );
}

/**
 * A checkbox row's box: a real (visually hidden) checkbox plus a drawn box. Put it inside a <label>.
 * The label shows the focus ring through `has-[input:focus-visible]` (see CHECK_ROW).
 */
export function CheckBox({
  checked,
  disabled,
  onChange,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <span className="relative flex size-6 shrink-0 items-center justify-center">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="peer absolute inset-0 m-0 cursor-pointer appearance-none rounded-lg ring-1 ring-white/30 transition-colors checked:bg-white checked:ring-white disabled:cursor-not-allowed disabled:opacity-50"
      />
      <Check aria-hidden strokeWidth={3} className="pointer-events-none relative size-4 text-black opacity-0 peer-checked:opacity-100" />
    </span>
  );
}

/** Row styles for a <label> holding a CheckBox: 56 px tall, visible focus ring when the hidden input has keyboard focus. */
export const CHECK_ROW =
  "flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl px-3 py-2 hover:bg-white/[0.04] has-[input:disabled]:cursor-default has-[input:disabled]:hover:bg-transparent has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-ring";

/** A result or error the screen reader hears at once. */
export function ErrorAlert({ children, className }: { children: React.ReactNode; className?: string }) {
  return <p role="alert" className={cn("rounded-2xl bg-danger-soft px-4 py-3 text-[14px] text-danger", className)}>{children}</p>;
}

/** Pill buttons shared by the screens. 44 px tall. */
export const BTN_PRIMARY =
  "inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-white px-5 text-[15px] font-semibold text-black transition-colors hover:bg-white/90 disabled:cursor-not-allowed disabled:opacity-50";
export const BTN_SECONDARY =
  "inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-card-raised px-4 text-[15px] font-semibold text-foreground ring-1 ring-white/[0.08] transition-colors hover:bg-white/[0.12] disabled:cursor-not-allowed disabled:opacity-50";
export const BTN_ICON =
  "inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-card-raised text-foreground ring-1 ring-white/[0.08] transition-colors hover:bg-white/[0.12] disabled:cursor-not-allowed disabled:opacity-50";
