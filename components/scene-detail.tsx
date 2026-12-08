"use client";

import { ChevronLeft, Power, Star } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { activateScene, deactivateScene, saveTransition, toggleFavorite } from "@/app/(client)/actions";
import { useBridge } from "@/components/bridge-provider";
import { BridgeErrorCard } from "@/components/bridge-status";
import { FadeProgress, fadeIsRunning } from "@/components/fade-progress";
import { useNow } from "@/components/hooks";
import { LightPanel } from "@/components/light-panel";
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
    <main className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_340px] xl:gap-10">
      <div className="flex min-w-0 flex-col gap-5">
        <div
          className="relative -mx-4 -mt-4 flex h-[290px] flex-col justify-end overflow-hidden rounded-b-[32px] px-5 pb-6 text-white sm:-mx-6 sm:h-[300px] lg:h-[280px] sm:px-8 sm:pb-8 lg:mx-0 lg:mt-0 lg:rounded-[32px]"
          style={{ backgroundImage: scene.swatch }}
        >
          {/* Scrim keeps the title and meta lines above AA on the lightest swatches. */}
          <div
            aria-hidden
            className="absolute inset-0 bg-[linear-gradient(to_top,rgba(0,0,0,0.78)_0%,rgba(0,0,0,0.5)_42%,rgba(0,0,0,0.12)_78%,rgba(0,0,0,0.25)_100%)]"
          />
          <div className="absolute inset-x-3 top-3 flex items-center justify-between sm:inset-x-5 sm:top-5">
            <Link
              href="/home"
              aria-label="Back to your scenes"
              className="flex size-11 items-center justify-center rounded-full bg-black/55 backdrop-blur-md transition-colors hover:bg-black/70"
            >
              <ChevronLeft className="size-6" />
            </Link>
            <button
              type="button"
              onClick={star}
              aria-pressed={favorite}
              aria-label={favorite ? "Remove from favourites" : "Add to favourites"}
              className="flex size-11 items-center justify-center rounded-full bg-black/55 backdrop-blur-md transition-colors hover:bg-black/70"
            >
              <Star className={cn("size-5", favorite ? "fill-amber text-amber" : "text-white")} />
            </button>
          </div>
          {fadingInHere && (
            <span className="relative mb-3 self-start rounded-full bg-white px-3 py-1 text-xs font-bold text-black">Transitioning…</span>
          )}
          <h1 className="relative text-[34px] font-bold leading-[1.05] tracking-[-0.02em] sm:text-[44px]">{scene.name}</h1>
          <p className="relative mt-2 text-[14px] font-medium text-white/90">
            {scene.isDefault ? "Every light" : `${plural(scene.lightCount, "light")}, ${plural(scene.groupCount, "group")}`}
          </p>
          <p className="relative text-[14px] text-white/90">Designed by {scene.designer}</p>
        </div>

        {scene.description && !fade && <p className="text-[16px] leading-relaxed text-muted-foreground">{scene.description}</p>}

        <BridgeErrorCard bridgeAddress={bridgeAddress} />

        <TransitionControl value={seconds} onChange={changeSeconds} saveState={saveState} disabled={!!error} />

        {fade && <FadeProgress fade={fade} />}
        {message && (
          <p role="alert" className="rounded-2xl bg-danger-soft px-4 py-3 text-[14px] text-danger">
            {message}
          </p>
        )}

        <div className="flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            disabled={!!error || busy !== null || fadingInHere}
            onClick={() => send("on")}
            className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-cta px-6 text-[17px] font-bold text-cta-foreground transition-[background-color,transform] duration-150 hover:bg-white active:scale-[0.98] disabled:bg-white/15 disabled:text-white/55 sm:flex-[2]"
          >
            <Power className="size-5" />
            {busy === "on" || fadingInHere ? "Activating…" : "Activate scene"}
          </button>
          <button
            type="button"
            disabled={!!error || busy !== null}
            onClick={() => send("off")}
            className="flex h-14 items-center justify-center rounded-2xl bg-card px-6 text-[16px] font-semibold ring-1 ring-white/10 transition-colors hover:bg-card-raised disabled:opacity-45 sm:flex-1"
          >
            {busy === "off" ? "Turning off…" : "Turn scene off"}
          </button>
        </div>
      </div>

      <LightPanel className="xl:sticky xl:top-24 xl:self-start" />
    </main>
  );
}
