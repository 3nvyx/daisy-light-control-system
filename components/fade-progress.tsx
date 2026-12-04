"use client";

import { Timer } from "lucide-react";
import Link from "next/link";
import { useNow } from "@/components/hooks";
import type { Fade } from "@/lib/current-scene";
import { formatTransition } from "@/lib/transition";

export function fadeIsRunning(fade: Fade | null, now: number): fade is Fade {
  return !!fade && (now === 0 || now < fade.startedAt + fade.durationMs);
}

/** P4: countdown + progress while the bridge fades. */
export function FadeProgress({ fade, href }: { fade: Fade; href?: string }) {
  const now = useNow(true, 100);
  if (now !== 0 && now >= fade.startedAt + fade.durationMs) return null;
  const elapsed = now === 0 ? 0 : now - fade.startedAt;
  const progress = Math.min(1, Math.max(0, elapsed / fade.durationMs));
  const left = Math.max(0, Math.ceil((fade.durationMs - elapsed) / 1000));
  const body = (
    <div className="rounded-[20px] border-2 border-amber bg-background p-4">
      <div className="flex items-center gap-2">
        <Timer className="size-[18px] text-amber-foreground" />
        <p className="flex-1 truncate text-[16px] font-semibold">{fade.label}</p>
        <p className="text-[13px] tabular-nums text-muted-foreground">{formatTransition(left)} left</p>
      </div>
      <div
        className="mt-3 h-2 overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-label={fade.label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress * 100)}
      >
        <div className="h-full rounded-full bg-amber" style={{ width: `${progress * 100}%` }} />
      </div>
      <p className="mt-3 text-[13px] leading-snug text-muted-foreground">
        Lights are changing through your Hue Bridge. You can pick another scene at any time.
      </p>
    </div>
  );
  return href ? (
    <Link href={href} className="block rounded-[20px] focus-visible:outline-2 focus-visible:outline-amber">
      {body}
    </Link>
  ) : (
    body
  );
}
