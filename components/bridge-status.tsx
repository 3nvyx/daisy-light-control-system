"use client";

import { RefreshCw, TriangleAlert } from "lucide-react";
import { useBridge } from "@/components/bridge-provider";
import type { ControllerState } from "@/lib/bridge/controller";
import { cn } from "@/lib/utils";

export type BridgeStatus = {
  /** Short label: Connected, Emulator (ESP32), Unreachable or Connecting. */
  label: string;
  /** A sentence for screen readers and tooltips. */
  detail: string;
  /** Chip background and text classes. */
  tone: string;
  /** Status dot classes. */
  dot: string;
};

/** A bridge's state as a label, a screen-reader sentence and colours. Pure: works for any controller state. */
export function bridgeStatusOf({ mode, error }: Pick<ControllerState, "mode" | "error">, lightCount?: number): BridgeStatus {
  const lights = lightCount === undefined ? "" : ` with ${lightCount} light${lightCount === 1 ? "" : "s"}`;
  const [label, detail, tone, dot] = error
    ? ["Unreachable", "Hue Bridge unreachable", "bg-danger-soft text-danger", "bg-danger"]
    : mode === "live"
      ? ["Connected", `Hue Bridge connected${lights}`, "bg-success-soft text-success-foreground", "bg-success"]
      : mode === "simulated"
        ? ["Emulator (ESP32)", `Hue Bridge emulator (ESP32)${lights}`, "bg-amber-soft text-amber-foreground", "bg-amber"]
        : ["Connecting", "Connecting to your Hue Bridge", "bg-muted text-muted-foreground", "bg-muted-foreground animate-pulse"];
  return { label, detail, tone, dot };
}

/** The live state of the BridgeProvider's bridge (client app) as a label, a screen-reader sentence and colours. */
export function useBridgeStatus(lightCount?: number) {
  const { mode, error, retry } = useBridge();
  return { ...bridgeStatusOf({ mode, error }, lightCount), error, retry };
}

/** The chip itself: a coloured pill, plus Reconnect when `onRetry` is given. */
export function StatusPill({
  status,
  onRetry,
  retryLabel = "Reconnect",
  className,
}: {
  status: BridgeStatus;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      <div role="status" title={status.detail} className={cn("inline-flex h-8 items-center gap-2 rounded-full px-3 text-[13px] font-semibold", status.tone)}>
        <span aria-hidden className={cn("size-2 shrink-0 rounded-full", status.dot)} />
        <span aria-hidden>{status.label}</span>
        <span className="sr-only">{status.detail}</span>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-foreground hover:bg-white/8 focus-visible:outline-2 focus-visible:outline-ring"
        >
          <RefreshCw aria-hidden className="size-3.5" /> {retryLabel}
        </button>
      )}
    </div>
  );
}

/** Header chip for the BridgeProvider's bridge: green Connected, amber Emulator (ESP32), red Unreachable (with Reconnect). */
export function BridgeStatusChip({ lightCount, className }: { lightCount?: number; className?: string }) {
  const { error, retry, ...status } = useBridgeStatus(lightCount);
  return <StatusPill status={status} onRetry={error ? retry : undefined} className={className} />;
}

/**
 * Client header chip: "Hue Bridge" plus its live state (Connected, Emulator (ESP32), Unreachable, Connecting).
 * No Reconnect here: every client screen shows BridgeErrorCard with Try again when the bridge is down.
 */
export function HeaderBridgeStatus({ lightCount }: { lightCount?: number }) {
  const { label, detail, tone, dot } = useBridgeStatus(lightCount);
  return (
    <div
      role="status"
      title={detail}
      className={cn(
        "inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-[12px] font-semibold sm:gap-2 sm:px-3 sm:text-[13px]",
        tone,
      )}
    >
      <span aria-hidden className={cn("size-2 shrink-0 rounded-full", dot)} />
      <span aria-hidden>
        {/* The longest label is "Hue Bridge Emulator (ESP32)": on the narrowest phones drop "Hue Bridge" rather than wrap. */}
        <span className="max-[374px]:hidden">Hue Bridge </span>
        <span className="font-medium opacity-90">{label}</span>
      </span>
      <span className="sr-only">{detail}</span>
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
