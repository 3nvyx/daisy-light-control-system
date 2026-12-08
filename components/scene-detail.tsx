"use client";

import { ChevronLeft, Power, Star } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { activateScene, deactivateScene, saveTransition, toggleFavorite } from "@/app/(client)/actions";
import { useBridge } from "@/components/bridge-provider";
import { BridgeErrorCard } from "@/components/bridge-status";
import { FadeProgress, fadeIsRunning } from "@/components/fade-progress";
import { useNow } from "@/components/hooks";
import { TransitionControl } from "@/components/transition-control";
import type { SceneCard } from "@/lib/client-data";
import { cn } from "@/lib/utils";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** P3 Scene Detail; becomes P4 Transitioning while a fade runs. */
export function SceneDetail({ scene, bridgeAddress }: { scene: SceneCard; bridgeAddress?: string }) {
  const { error, current, run } = useBridge();
  const [favorite, setFavorite] = useState(scene.isFavorite);
  const [seconds, setSeconds] = useState(scene.transitionTime);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("saved");
  const [busy, setBusy] = useState<"on" | "off" | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const now = useNow(!!current.fade, 250);
  const fade = fadeIsRunning(current.fade, now) ? current.fade : null;
  const fadingInHere = fade?.sceneId === scene.sceneId && fade.label.startsWith("Fading in");

  function changeSeconds(next: number) {
    setSeconds(next);
    setSaveState("saving");
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      const ok = await saveTransition(scene.sceneId, next).catch(() => false);
      setSaveState(ok ? "saved" : "error");
    }, 600);
  }

  async function star() {
    const next = !favorite;
    setFavorite(next);
    if (!(await toggleFavorite(scene.sceneId, next).catch(() => false))) setFavorite(!next);
  }

  async function send(kind: "on" | "off") {
    setBusy(kind);
    setMessage(null);
    try {
      const result = await (kind === "on" ? activateScene : deactivateScene)(scene.sceneId, seconds);
      if (!result.ok) setMessage(result.error);
      else if (!(await run({ sceneId: scene.sceneId, ...result, turnOff: kind === "off" })))
        setMessage("The command didn't reach your Hue Bridge.");
    } catch {
      setMessage("Couldn't load this scene. Try again.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <main className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <Link
          href="/home"
          aria-label="Back to your scenes"
          className="flex size-11 items-center justify-center rounded-xl border border-border bg-background hover:bg-muted"
        >
          <ChevronLeft className="size-5" />
        </Link>
        <button
          type="button"
          onClick={star}
          aria-pressed={favorite}
          aria-label={favorite ? "Remove from favourites" : "Add to favourites"}
          className="flex size-11 items-center justify-center rounded-xl border border-border bg-background hover:bg-muted"
        >
          <Star className={cn("size-5", favorite ? "fill-amber text-amber" : "text-muted-foreground")} />
        </button>
      </div>

      <div className="relative flex h-[190px] flex-col justify-end overflow-hidden rounded-[24px] p-5 text-white sm:h-[240px] sm:p-6" style={{ backgroundImage: scene.swatch }}>
        <div aria-hidden className="absolute inset-0 bg-[radial-gradient(circle_at_75%_15%,rgba(255,255,255,0.28),transparent_55%),linear-gradient(to_top,rgba(0,0,0,0.55),transparent_70%)]" />
        {fadingInHere && (
          <span className="absolute left-5 top-5 rounded-full bg-amber-soft px-2.5 py-1 text-xs font-medium text-amber-foreground">Transitioning…</span>
        )}
        <h1 className="relative text-[28px] font-semibold leading-tight sm:text-[32px]">{scene.name}</h1>
        <p className="relative mt-1 text-[13px] text-white/85">
          {scene.isDefault ? "Every light" : `${plural(scene.lightCount, "light")}, ${plural(scene.groupCount, "group")}`}
        </p>
        <p className="relative text-[13px] text-white/85">Designed by {scene.designer}</p>
      </div>

      {scene.description && !fade && <p className="text-[15px] text-muted-foreground">{scene.description}</p>}

      <BridgeErrorCard bridgeAddress={bridgeAddress} />

      <TransitionControl value={seconds} onChange={changeSeconds} saveState={saveState} disabled={!!error} />

      {fade && <FadeProgress fade={fade} />}
      {message && (
        <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-[13px] text-danger">
          {message}
        </p>
      )}

      <div className="flex flex-col gap-3 pt-2 sm:flex-row">
        <button
          type="button"
          disabled={!!error || busy !== null || fadingInHere}
          onClick={() => send("on")}
          className="flex h-[54px] items-center justify-center gap-2 rounded-2xl bg-primary px-6 sm:flex-1 text-[16px] font-medium text-primary-foreground transition-colors hover:bg-primary/85 disabled:bg-zinc-400"
        >
          <Power className="size-[18px]" />
          {busy === "on" || fadingInHere ? "Activating…" : "Activate scene"}
        </button>
        <button
          type="button"
          disabled={!!error || busy !== null}
          onClick={() => send("off")}
          className="flex h-[54px] items-center justify-center rounded-2xl border border-border bg-background px-6 sm:flex-1 text-[16px] font-medium hover:bg-muted disabled:opacity-50"
        >
          {busy === "off" ? "Turning off…" : "Turn scene off"}
        </button>
      </div>
    </main>
  );
}
