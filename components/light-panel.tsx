"use client";

import { Sofa, TriangleAlert } from "lucide-react";
import { useBridge } from "@/components/bridge-provider";
import { useClockUntil } from "@/components/hooks";
import { lightAt } from "@/lib/bridge/fade";
import { COLOR_LIGHT_IDS, LIGHTS } from "@/lib/bridge/lights";
import type { LightSnapshot } from "@/lib/bridge/types";
import { hueSatToCss } from "@/lib/hue";
import { cn } from "@/lib/utils";

const WARM_WHITE = "rgb(255, 228, 186)";

function offLight(id: string, name: string, type: string): LightSnapshot {
  const s = { on: false, bri: 1 };
  return { id, name, type, state: s, target: s, fadeRemainingMs: 0, at: 0 };
}

/** Optional room switch. On Home it runs All On / All Off; elsewhere the card only shows state. */
export type RoomPower = { onToggle: (turnOn: boolean) => void; busy: boolean };

/**
 * The 5 demo lights as one room card: tinted by the lights' live colours, a dot per light,
 * and a fill bar for the average level. Fades animate locally from state + target.
 */
export function LightPanel({ className, power }: { className?: string; power?: RoomPower }) {
  const { snapshot, mode, configured, error, setDemoError } = useBridge();
  // Names come from LIGHTS, not the bridge, so a board still running older firmware shows the current names.
  const lights = LIGHTS.map((l) => ({ ...(snapshot.lights[l.id] ?? offLight(l.id, l.name, l.type)), name: l.name }));
  const fadeEnd = Math.max(0, ...lights.map((l) => l.at + l.fadeRemainingMs));
  // Before the first tick, show where the fades end up.
  const now = useClockUntil(fadeEnd) || fadeEnd;

  const live = lights.map((light) => {
    const now_ = lightAt(light, now);
    // The ESP32 reports lights 3 to 5 without hue/sat (its LEDs are one colour): show those warm white, not cold white.
    const isColor = (COLOR_LIGHT_IDS.has(light.id) || light.type === "Extended color light") && (light.state.hue ?? light.target.hue) !== undefined;
    const color = isColor ? hueSatToCss(now_.hue ?? 0, now_.sat ?? 0) : WARM_WHITE;
    return { light, now_, color, pct: Math.round(now_.level * 100) };
  });
  const lit = live.filter((l) => l.pct > 0);
  const avg = live.reduce((sum, l) => sum + l.now_.level, 0) / live.length;
  const avgPct = Math.round(avg * 100);
  const anyOn = lit.length > 0;
  const status = !anyOn ? "All lights off" : lit.length === live.length ? "All lights on" : `${lit.length} of ${live.length} lights on`;
  const tint =
    lit.length === 0 ? null : lit.length === 1 ? `linear-gradient(115deg, ${lit[0].color}, transparent)` : `linear-gradient(115deg, ${lit.map((l) => l.color).join(", ")})`;

  return (
    <section aria-labelledby="live-lights-title" className={cn("flex flex-col gap-3", className)}>
      <h2 id="live-lights-title" className="text-[20px] font-bold tracking-[-0.01em]">
        Live lights
      </h2>

      <div className="relative overflow-hidden rounded-[28px] bg-card p-5 ring-1 ring-white/[0.06]">
        {/* Tint from the lit lights, capped and scrimmed so white text stays above 4.5:1. */}
        {tint && (
          <div aria-hidden className="pointer-events-none absolute inset-0" style={{ backgroundImage: tint, opacity: 0.25 + avg * 0.3 }} />
        )}
        {tint && <div aria-hidden className="pointer-events-none absolute inset-0 bg-black/30" />}

        <div className="relative flex items-center gap-3">
          <span
            className={cn(
              "flex size-11 shrink-0 items-center justify-center rounded-full",
              anyOn ? "bg-white/90 text-black" : "bg-white/10 text-white/70",
            )}
          >
            <Sofa className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[19px] font-bold leading-tight">Living room</p>
            <p className="text-[13px] text-white/85">{status}</p>
          </div>
          {power ? (
            <button
              type="button"
              role="switch"
              aria-checked={anyOn}
              aria-label="Living room lights"
              disabled={!!error || power.busy}
              onClick={() => power.onToggle(!anyOn)}
              className="group flex h-11 w-[60px] shrink-0 items-center justify-center rounded-full disabled:opacity-40"
            >
              <span
                className={cn(
                  "relative h-[31px] w-[51px] rounded-full transition-colors duration-200",
                  anyOn ? "bg-white" : "bg-white/20",
                )}
              >
                <span
                  className={cn(
                    "absolute top-[3px] size-[25px] rounded-full shadow-sm transition-[left,background-color] duration-200 ease-out",
                    anyOn ? "left-[23px] bg-[#0b0b0c]" : "left-[3px] bg-white",
                  )}
                />
              </span>
            </button>
          ) : (
            <span className={cn("rounded-full px-2.5 py-1 text-xs font-semibold", anyOn ? "bg-white text-black" : "bg-white/10 text-white/80")}>
              {anyOn ? "On" : "Off"}
            </span>
          )}
        </div>

        <ul className="relative mt-5 grid grid-cols-5 gap-1.5">
          {live.map(({ light, now_, color, pct }) => (
            <li key={light.id} className="flex min-w-0 flex-col items-center gap-1.5 text-center" aria-label={`${light.name}: ${pct > 0 ? `on, ${pct} percent` : "off"}`}>
              <span
                aria-hidden
                className="size-10 rounded-full ring-1 ring-white/15"
                style={{
                  backgroundColor: pct > 0 ? color : "rgba(255,255,255,0.06)",
                  boxShadow: pct > 0 ? `0 0 ${8 + now_.level * 22}px ${color}` : "none",
                  opacity: pct > 0 ? 0.4 + now_.level * 0.6 : 1,
                }}
              />
              <span aria-hidden className="w-full truncate text-[11px] font-semibold leading-tight">
                {light.name}
              </span>
              <span aria-hidden className="text-[11px] leading-none tabular-nums text-white/80">
                {pct > 0 ? `${pct} %` : "Off"}
              </span>
              {now_.fading && (
                <span aria-hidden className="text-[10px] font-semibold leading-none text-amber-foreground">
                  Fading
                </span>
              )}
            </li>
          ))}
        </ul>

        <div className="relative mt-5">
          <div className="mb-2 flex items-baseline justify-between text-[13px]">
            <span className="font-semibold">Brightness</span>
            <span className="tabular-nums text-white/85">{anyOn ? `${avgPct} %` : "Off"}</span>
          </div>
          <div
            role="meter"
            aria-label="Average brightness"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={avgPct}
            className="h-10 overflow-hidden rounded-[14px] bg-white/10"
          >
            <div className="h-full rounded-[14px] bg-white/90" style={{ width: `${avgPct}%` }} />
          </div>
        </div>
      </div>

      <p className="px-1 text-[12px] leading-snug text-muted-foreground">
        {mode === "live"
          ? "Showing the real demo bridge. Fades are animated here from its last report."
          : configured
            ? "The bridge isn't reporting, so a simulated bridge stands in. It switches back on its own."
            : "No MQTT relay is configured, so a simulated bridge runs in this browser."}
      </p>
      <button
        type="button"
        onClick={() => setDemoError(!error)}
        className="-mt-1 flex min-h-11 items-center gap-2 self-start rounded-xl px-1 text-[13px] text-muted-foreground transition-colors hover:text-foreground"
      >
        <TriangleAlert className="size-4" />
        {error ? "Clear bridge error (demo)" : "Show bridge error (demo)"}
      </button>
    </section>
  );
}
