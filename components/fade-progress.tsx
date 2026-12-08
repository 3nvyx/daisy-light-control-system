"use client";

import { ChevronRight, Timer } from "lucide-react";
import Link from "next/link";
import { useNow } from "@/components/hooks";
import type { Fade } from "@/lib/current-scene";
import { formatTransition } from "@/lib/transition";

export function fadeIsRunning(fade: Fade | null, now: number): fade is Fade {
  return !!fade && (now === 0 || now < fade.startedAt + fade.durationMs);
}

/** P4: countdown + fill bar while the bridge fades. */
export function FadeProgress({ fade, href }: { fade: Fade; href?: string }) {
  const now = useNow(true, 100);
  if (now !== 0 && now >= fade.startedAt + fade.durationMs) return null;
  const elapsed = now === 0 ? 0 : now - fade.startedAt;
  const progress = Math.min(1, Math.max(0, elapsed / fade.durationMs));
  const left = Math.max(0, Math.ceil((fade.durationMs - elapsed) / 1000));
  const body = (
    <div className="rounded-[24px] bg-card p-5 ring-1 ring-amber/40">
      <div className="flex items-center gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-amber-soft">
          <Timer className="size-[18px] text-amber-foreground" />
        </span>
        <p className="min-w-0 flex-1 truncate text-[16px] font-bold">{fade.label}</p>
        <p className="shrink-0 text-[13px] font-semibold tabular-nums text-amber-foreground">{formatTransition(left)} left</p>
        {href && <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />}
      </div>
      <div
        className="mt-4 h-3 overflow-hidden rounded-full bg-white/10"
        role="progressbar"
        aria-label={fade.label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress * 100)}
      >
        <div className="h-full rounded-full bg-gradient-to-r from-amber to-amber-foreground" style={{ width: `${progress * 100}%` }} />
      </div>
      <p className="mt-3 text-[13px] leading-snug text-muted-foreground">
        Lights are changing through your Hue Bridge. You can pick another scene at any time.
      </p>
    </div>
  );
  return href ? (
    <Link href={href} className="block rounded-[24px]">
      {body}
    </Link>
  ) : (
    body
  );
}
