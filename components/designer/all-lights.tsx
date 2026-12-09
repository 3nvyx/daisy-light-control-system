"use client";

import { Moon, Sun } from "lucide-react";
import { useState } from "react";
import { liveBridgeKey } from "@/components/bridge-provider";
import { useBridgeTarget, useLiveBridges } from "@/components/designer/bridge-target";
import { forgetSceneOn } from "@/components/designer/scene-switch";
import { buildAllOffOps, buildAllOnOps } from "@/lib/scene";
import { cn } from "@/lib/utils";

const TRANSITION_SEC = 1;

/**
 * All On and All Off, as on the client's home screen: one press turns every light on every chosen bridge on or
 * off (Hue group 0 on each bridge, so it doesn't depend on which lights a bridge has). Each bridge gets its own
 * command. The built-in scenes themselves aren't listed: every client has them.
 */
export function AllLightsButtons({ onError }: { onError: (message: string | null) => void }) {
  const { selected } = useBridgeTarget();
  const { sendTo } = useLiveBridges(selected.map((b) => b.address));
  const [busy, setBusy] = useState<"on" | "off" | null>(null);
  const [flash, setFlash] = useState<"on" | "off" | null>(null);

  const button = (which: "on" | "off", label: string, Icon: typeof Sun) => {
    const inverted = busy === which || flash === which;
    return (
      <button
        type="button"
        disabled={busy !== null || selected.length === 0}
        onClick={async () => {
          // Hold the inverted colours briefly so the press reads even when the bridge answers instantly.
          setFlash(which);
          setTimeout(() => setFlash((f) => (f === which ? null : f)), 450);
          setBusy(which);
          onError(null);
          const ops = which === "on" ? buildAllOnOps(TRANSITION_SEC) : buildAllOffOps(TRANSITION_SEC);
          // One command per real bridge (bridges that resolve to the same connection, e.g. a local test board, get one).
          const targets = [...new Map(selected.map((b) => [liveBridgeKey(b.address), b])).values()];
          const results = await Promise.all(targets.map((b) => sendTo(b.address, ops)));
          const failed = targets.filter((_, i) => !results[i]);
          const reached = new Set(targets.filter((_, i) => results[i]).map((b) => liveBridgeKey(b.address)));
          forgetSceneOn(selected.map((b) => b.address).filter((a) => reached.has(liveBridgeKey(a))));
          if (failed.length === targets.length)
            onError(`The lights didn't get that. Check the bridge${targets.length === 1 ? "" : "s"} and try again.`);
          else if (failed.length > 0)
            onError(`The lights on ${failed.map((b) => b.name).join(", ")} didn't get that. Check ${failed.length === 1 ? "that bridge" : "those bridges"} and try again.`);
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
    <div role="group" aria-label={selected.length > 1 ? `All lights on ${selected.length} bridges` : "All lights"} className="flex gap-1.5">
      {button("on", "All On", Sun)}
      {button("off", "All Off", Moon)}
    </div>
  );
}
