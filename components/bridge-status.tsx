"use client";

import { RefreshCw, TriangleAlert } from "lucide-react";
import { useBridge } from "@/components/bridge-provider";
import { cn } from "@/lib/utils";

/** The live bridge state as a label, a screen-reader sentence and colours. Also used by the designer's bridge picker. */
export function useBridgeStatus(lightCount?: number) {
  const { mode, error, retry } = useBridge();
  const lights = lightCount === undefined ? "" : ` with ${lightCount} light${lightCount === 1 ? "" : "s"}`;
  const [label, detail, tone, dot] = error
    ? ["Unreachable", "Hue Bridge unreachable", "bg-danger-soft text-danger", "bg-danger"]
    : mode === "live"
      ? ["Connected", `Hue Bridge connected${lights}`, "bg-success-soft text-success-foreground", "bg-success"]
      : mode === "simulated"
        ? ["Simulated", `Simulated Hue Bridge${lights}`, "bg-amber-soft text-amber-foreground", "bg-amber"]
        : ["Connecting", "Connecting to your Hue Bridge", "bg-muted text-muted-foreground", "bg-muted-foreground animate-pulse"];
  return { label, detail, tone, dot, error, retry };
}

/** Header chip: green Connected, amber Simulated, red Unreachable (with Reconnect, which calls `retry`). */
export function BridgeStatusChip({ lightCount, className }: { lightCount?: number; className?: string }) {
  const { label, detail, tone, dot, error, retry } = useBridgeStatus(lightCount);
  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      <div role="status" title={detail} className={cn("inline-flex h-8 items-center gap-2 rounded-full px-3 text-[13px] font-semibold", tone)}>
        <span aria-hidden className={cn("size-2 rounded-full", dot)} />
        <span aria-hidden>{label}</span>
        <span className="sr-only">{detail}</span>
      </div>
      {error && (
        <button
          type="button"
          onClick={retry}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-foreground hover:bg-white/8"
        >
          <RefreshCw className="size-3.5" /> Reconnect
        </button>
      )}
    </div>
  );
}

/** P5: bridge unreachable or a Hue command failed. No auto-retry; "Try again" reconnects. */
export function BridgeErrorCard({ bridgeAddress }: { bridgeAddress?: string }) {
  const { error, retry } = useBridge();
  if (!error) return null;
  return (
    <div role="alert" className="flex flex-col gap-4 rounded-[24px] bg-card p-5 ring-1 ring-danger/50">
      <div className="flex gap-3.5">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-danger-soft">
          <TriangleAlert className="size-5 text-danger" />
        </div>
        <div className="min-w-0">
          <p className="text-[17px] font-bold">Can’t reach your Hue Bridge</p>
          <p className="mt-1 text-[14px] leading-snug text-muted-foreground">
            The bridge{bridgeAddress ? ` at ${bridgeAddress}` : ""} didn’t respond. Check that it’s plugged in and online, then try
            again.
          </p>
          {error.demo && <p className="mt-1.5 text-xs text-muted-foreground">(Turned on from the light panel for the demo.)</p>}
        </div>
      </div>
      <button
        type="button"
        onClick={retry}
        className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-cta text-[15px] font-semibold text-cta-foreground transition-colors hover:bg-white"
      >
        <RefreshCw className="size-4" /> Try again
      </button>
    </div>
  );
}
