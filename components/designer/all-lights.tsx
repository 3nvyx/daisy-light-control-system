"use client";

import { Moon, Sun } from "lucide-react";
import { useState } from "react";
import { useBridge } from "@/components/bridge-provider";
import { buildAllOffOps, buildAllOnOps } from "@/lib/scene";
import { cn } from "@/lib/utils";

const TRANSITION_SEC = 1;

/**
 * All On and All Off, as on the client's home screen: one press sends every light on the chosen bridge
 * (see BridgePicker) on or off. The built-in scenes themselves aren't listed: every client has them.
 */
export function AllLightsButtons({ onError }: { onError: (message: string | null) => void }) {
  const { sendOps } = useBridge();
  const [busy, setBusy] = useState<"on" | "off" | null>(null);
  const [flash, setFlash] = useState<"on" | "off" | null>(null);

  const button = (which: "on" | "off", label: string, Icon: typeof Sun) => {
    const inverted = busy === which || flash === which;
    return (
      <button
        type="button"
        disabled={busy !== null}
        onClick={async () => {
          // Hold the inverted colours briefly so the press reads even when the bridge answers instantly.
          setFlash(which);
          setTimeout(() => setFlash((f) => (f === which ? null : f)), 450);
          setBusy(which);
          onError(null);
          const ok = await sendOps(which === "on" ? buildAllOnOps(TRANSITION_SEC) : buildAllOffOps(TRANSITION_SEC));
          if (!ok) onError("The lights didn't get that. Check the bridge and try again.");
          setBusy(null);
        }}
        className={cn(
          "flex h-11 items-center gap-1.5 rounded-full px-4 text-[14px] font-semibold ring-1 transition-colors duration-150 active:bg-white active:text-black active:ring-white disabled:cursor-progress",
          inverted ? "bg-white text-black ring-white" : "bg-card text-foreground ring-white/[0.08] hover:bg-card-raised",
        )}
      >
        <Icon aria-hidden className="size-4" />
        {label}
      </button>
    );
  };

  return (
    <div role="group" aria-label="All lights" className="flex gap-1.5">
      {button("on", "All On", Sun)}
      {button("off", "All Off", Moon)}
    </div>
  );
}
