"use client";

import { Lightbulb, LightbulbOff, TriangleAlert } from "lucide-react";
import { useBridge } from "@/components/bridge-provider";
import { useClockUntil } from "@/components/hooks";
import { lightAt } from "@/lib/bridge/fade";
import { LIGHTS } from "@/lib/bridge/lights";
import type { LightSnapshot } from "@/lib/bridge/types";
import { hueSatToCss } from "@/lib/hue";
import { cn } from "@/lib/utils";

const WARM_WHITE = "rgb(255, 228, 186)";

function offLight(id: string, name: string, type: string): LightSnapshot {
  const s = { on: false, bri: 1 };
  return { id, name, type, state: s, target: s, fadeRemainingMs: 0, at: 0 };
}

export function ModeBadge() {
  const { mode, error } = useBridge();
  const [label, tone] = error
    ? ["Unreachable", "bg-danger-soft text-danger"]
    : mode === "live"
      ? ["Live", "bg-success-soft text-success-foreground"]
      : mode === "simulated"
        ? ["Simulated", "bg-amber-soft text-amber-foreground"]
        : ["Connecting…", "bg-muted text-muted-foreground"];
  return <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", tone)}>{label}</span>;
}

/** The 5 demo lights with their current glow, animating fades locally from state + target. */
export function LightPanel({ className }: { className?: string }) {
  const { snapshot, mode, configured, error, setDemoError } = useBridge();
  const lights = LIGHTS.map((l) => snapshot.lights[l.id] ?? offLight(l.id, l.name, l.type));
  const fadeEnd = Math.max(0, ...lights.map((l) => l.at + l.fadeRemainingMs));
  // Before the first tick, show where the fades end up.
  const now = useClockUntil(fadeEnd) || fadeEnd;

  return (
    <section aria-label="Live lights" className={cn("rounded-[28px] bg-[#0c0a09] p-5 text-white", className)}>
      <div className="mb-4 flex items-center gap-2">
        <h2 className="flex-1 text-[17px] font-semibold">Live lights</h2>
        <ModeBadge />
      </div>
      <p className="mb-4 text-[13px] leading-snug text-white/55">
        {mode === "live"
          ? "Showing the real demo bridge. Fades are animated here from its last report."
          : configured
            ? "The bridge isn't reporting, so a simulated bridge stands in. It switches back on its own."
            : "No MQTT relay is configured, so a simulated bridge runs in this browser."}
      </p>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-2">
        {lights.map((light) => {
          const now_ = lightAt(light, now);
          const isColor = light.type === "Extended color light";
          const color = isColor ? hueSatToCss(now_.hue ?? 0, now_.sat ?? 0) : WARM_WHITE;
          const pct = Math.round(now_.level * 100);
          return (
            <li
              key={light.id}
              className="relative overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] p-3"
              aria-label={`${light.name}: ${pct > 0 ? `on, ${pct} percent` : "off"}`}
            >
              <div
                aria-hidden
                className="pointer-events-none absolute -inset-6"
                style={{
                  background: `radial-gradient(circle at 50% 35%, ${color} 0%, transparent 65%)`,
                  opacity: Math.min(1, now_.level * 0.9),
                }}
              />
              <div className="relative flex flex-col items-center gap-2 py-2">
                <div
                  className="flex size-12 items-center justify-center rounded-full border border-white/15"
                  style={{
                    backgroundColor: pct > 0 ? color : "rgba(255,255,255,0.06)",
                    boxShadow: pct > 0 ? `0 0 ${12 + now_.level * 36}px ${color}` : "none",
                    opacity: pct > 0 ? 0.35 + now_.level * 0.65 : 1,
                  }}
                >
                  {pct > 0 ? <Lightbulb className="size-5 text-black/60" /> : <LightbulbOff className="size-5 text-white/40" />}
                </div>
                <div className="text-center">
                  <div className="text-sm font-semibold">{light.name}</div>
                  <div className="text-xs tabular-nums text-white/60">
                    <div>{pct > 0 ? `${pct} %` : "Off"}</div>
                    {now_.fading && <div>Fading</div>}
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        onClick={() => setDemoError(!error)}
        className="mt-4 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/10 text-[13px] text-white/60 transition-colors hover:bg-white/5 hover:text-white"
      >
        <TriangleAlert className="size-4" />
        {error ? "Clear bridge error (demo)" : "Show bridge error (demo)"}
      </button>
    </section>
  );
}
