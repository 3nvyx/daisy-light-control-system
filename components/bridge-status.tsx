"use client";

import { RefreshCw, TriangleAlert } from "lucide-react";
import { useBridge } from "@/components/bridge-provider";
import { cn } from "@/lib/utils";

export function BridgeStatusPill({ lightCount }: { lightCount: number }) {
  const { mode, error } = useBridge();
  const lights = `${lightCount} light${lightCount === 1 ? "" : "s"}`;
  const [text, tone, dot] = error
    ? ["Hue Bridge unreachable", "bg-danger-soft text-danger", "bg-danger"]
    : mode === "live"
      ? [`Hue Bridge connected with ${lights}`, "bg-success-soft text-success-foreground", "bg-success"]
      : mode === "simulated"
        ? [`Simulated Hue Bridge with ${lights}`, "bg-amber-soft text-amber-foreground", "bg-amber"]
        : ["Connecting to your Hue Bridge…", "bg-muted text-muted-foreground", "bg-muted-foreground animate-pulse"];
  return (
    <div role="status" className={cn("inline-flex items-center gap-2 self-start rounded-full px-3 py-2 text-[13px] font-medium", tone)}>
      <span aria-hidden className={cn("size-2 rounded-full", dot)} />
      {text}
    </div>
  );
}

/** P5: bridge unreachable or a Hue command failed. No auto-retry; "Try again" reconnects. */
export function BridgeErrorCard({ bridgeAddress }: { bridgeAddress?: string }) {
  const { error, retry } = useBridge();
  if (!error) return null;
  return (
    <div role="alert" className="flex flex-col gap-3 rounded-[22px] border-2 border-danger bg-background p-4">
      <div className="flex gap-3">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-danger-soft">
          <TriangleAlert className="size-[18px] text-danger" />
        </div>
        <div>
          <p className="text-[16px] font-semibold">Can’t reach your Hue Bridge</p>
          <p className="mt-1 text-[13px] leading-snug text-muted-foreground">
            The bridge{bridgeAddress ? ` at ${bridgeAddress}` : ""} didn’t respond. Check that it’s plugged in and online, then try
            again.
          </p>
          {error.demo && <p className="mt-1 text-xs text-muted-foreground">(Turned on from the light panel for the demo.)</p>}
        </div>
      </div>
      <button
        type="button"
        onClick={retry}
        className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary text-[15px] font-medium text-primary-foreground transition-colors hover:bg-primary/85"
      >
        <RefreshCw className="size-4" /> Try again
      </button>
    </div>
  );
}
