"use client";

import { ChevronLeft, Star } from "lucide-react";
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

  const isOn = current.activeSceneId === scene.sceneId;
  const switchLabel = busy === "on" || fadingInHere ? "Turning on" : busy === "off" ? "Turning off" : isOn ? "On" : "Off";

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <div
        className="relative -mx-4 -mt-5 flex h-[290px] flex-col justify-end overflow-hidden rounded-b-[32px] px-5 pb-6 text-white sm:-mx-6 sm:h-[300px] sm:px-8 sm:pb-8 lg:mx-0 lg:mt-0 lg:rounded-[32px]"
        style={{ backgroundImage: scene.swatch }}
      >
        {/* Scrim keeps the title and description above AA on the lightest swatches. */}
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
        <div className="relative flex items-end gap-4">
          <div className="min-w-0 flex-1">
            <h1 className="text-[34px] font-bold leading-[1.05] tracking-[-0.02em] [overflow-wrap:anywhere] sm:text-[44px]">{scene.name}</h1>
            {scene.description && <p className="mt-2 text-[15px] leading-snug text-white/90">{scene.description}</p>}
          </div>
          {/* Same switch as the scene cards on Home: on turns the scene on with the fade below, off turns its lights off. */}
          <div className="flex shrink-0 flex-col items-center gap-1">
            <button
              type="button"
              role="switch"
              aria-checked={isOn}
              aria-label={`${scene.name} ${isOn ? "on" : "off"}`}
              disabled={!!error || busy !== null}
              onClick={() => send(isOn ? "off" : "on")}
              className="flex h-11 w-[72px] items-center justify-center rounded-full disabled:cursor-progress disabled:opacity-60"
            >
              <span
                className={cn(
                  "flex h-[36px] w-[64px] items-center rounded-full p-[3px] transition-colors",
                  isOn ? "bg-white" : "bg-black/55 ring-1 ring-white/40 backdrop-blur-sm",
                )}
              >
                <span
                  className={cn(
                    "size-[30px] rounded-full shadow transition-transform duration-200 motion-reduce:transition-none",
                    isOn ? "translate-x-[28px] bg-black" : "translate-x-0 bg-white",
                  )}
                />
              </span>
            </button>
            <span aria-hidden className="text-[12px] font-semibold text-white/90">
              {switchLabel}
            </span>
          </div>
        </div>
      </div>

      <BridgeErrorCard bridgeAddress={bridgeAddress} />

      <TransitionControl value={seconds} onChange={changeSeconds} saveState={saveState} disabled={!!error} />

      {fade && <FadeProgress fade={fade} />}
      {message && (
        <p role="alert" className="rounded-2xl bg-danger-soft px-4 py-3 text-[14px] text-danger">
          {message}
        </p>
      )}
    </main>
  );
}
