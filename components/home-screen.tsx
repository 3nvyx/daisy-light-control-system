"use client";

import { ChevronRight, Moon, Search, Star, Sun } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { activateScene, toggleFavorite } from "@/app/(client)/actions";
import { useBridge } from "@/components/bridge-provider";
import { BridgeErrorCard } from "@/components/bridge-status";
import { FadeProgress, fadeIsRunning } from "@/components/fade-progress";
import { useClientValue, useNow } from "@/components/hooks";
import { LightPanel } from "@/components/light-panel";
import type { SceneCard } from "@/lib/client-data";
import { cn } from "@/lib/utils";

type Props = {
  client: { firstName: string };
  bridge: { bridgeAddress: string; lightCount: number } | null;
  scenes: SceneCard[];
};

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

// Keeps white text above 4.5:1 even on the near-white swatches (Focus, All On).
// The name is 19 px bold (large text, 3:1); the light count sits in the darkest band (4.5:1).
const SCRIM = "bg-[linear-gradient(to_top,rgba(0,0,0,0.72)_0%,rgba(0,0,0,0.6)_24%,rgba(0,0,0,0.42)_46%,rgba(0,0,0,0)_72%)]";

/** P2 Home: bridge status, All On / All Off, live lights, favourites, scene tiles with search. */
export function HomeScreen({ bridge, scenes }: Props) {
  const { error, current, run } = useBridge();
  const [favorites, setFavorites] = useState(() => new Map(scenes.map((s) => [s.sceneId, s.isFavorite])));
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const now = useNow(!!current.fade, 500);
  const fade = fadeIsRunning(current.fade, now) ? current.fade : null;
  const activeAt = useClientValue(
    () => (current.activatedAt ? new Date(current.activatedAt).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }) : null),
    null,
  );

  const allOn = scenes.find((s) => s.isDefault && s.name === "All On");
  const allOff = scenes.find((s) => s.isDefault && s.name === "All Off");
  const q = query.trim().toLowerCase();
  const list = scenes
    .filter((s) => !s.isDefault && (!q || s.name.toLowerCase().includes(q) || s.description?.toLowerCase().includes(q)))
    .sort((a, b) => Number(favorites.get(b.sceneId)) - Number(favorites.get(a.sceneId)) || a.name.localeCompare(b.name));
  const favs = scenes.filter((s) => !s.isDefault && favorites.get(s.sceneId)).sort((a, b) => a.name.localeCompare(b.name));

  async function quickAction(scene: SceneCard) {
    setBusy(scene.sceneId);
    setMessage(null);
    try {
      const result = await activateScene(scene.sceneId, scene.transitionTime);
      if (!result.ok) setMessage(result.error);
      else if (!(await run({ sceneId: scene.sceneId, ...result }))) setMessage("The command didn't reach your Hue Bridge.");
    } catch {
      setMessage("Couldn't load this scene. Try again.");
    } finally {
      setBusy(null);
    }
  }

  async function star(sceneId: number) {
    const next = !favorites.get(sceneId);
    setFavorites((m) => new Map(m).set(sceneId, next));
    const ok = await toggleFavorite(sceneId, next).catch(() => false);
    if (!ok) setFavorites((m) => new Map(m).set(sceneId, !next));
  }

  const globalButton = (scene: SceneCard | undefined, label: string, busyLabel: string, Icon: typeof Sun) => {
    if (!scene) return null;
    const active = current.activeSceneId === scene.sceneId;
    return (
      <button
        type="button"
        disabled={busy !== null}
        aria-pressed={active}
        onClick={() => quickAction(scene)}
        className={cn(
          "flex h-12 items-center justify-center gap-2 rounded-[14px] text-[15px] font-bold transition-colors disabled:cursor-progress",
          active ? "bg-cta text-cta-foreground" : "text-muted-foreground hover:bg-white/6 hover:text-foreground",
        )}
      >
        <Icon className="size-[18px]" />
        {busy === scene.sceneId ? busyLabel : label}
      </button>
    );
  };

  return (
    <main className="flex flex-col gap-6 lg:gap-8">
      <header className="flex flex-col gap-5">
        <h1 className="sr-only">Your lights</h1>
        {(allOn || allOff) && (
          <div
            role="group"
            aria-label="All lights"
            inert={!!error}
            className={cn("grid grid-cols-2 gap-1 rounded-[20px] bg-card p-1.5 transition-opacity lg:w-[300px]", error && "opacity-45")}
          >
            {globalButton(allOff, "All Off", "Turning off…", Moon)}
            {globalButton(allOn, "All On", "Turning on…", Sun)}
          </div>
        )}
      </header>

      <BridgeErrorCard bridgeAddress={bridge?.bridgeAddress} />
      {/* All On / All Off show their fade on the live lights card, so no banner for them. */}
      {fade && !error && !scenes.find((s) => s.sceneId === fade.sceneId)?.isDefault && (
        <FadeProgress fade={fade} href={`/scenes/${fade.sceneId}`} />
      )}
      {message && (
        <p role="alert" className="rounded-2xl bg-danger-soft px-4 py-3 text-[14px] text-danger">
          {message}
        </p>
      )}

      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_340px] xl:gap-10">
        <section
          id="favourites"
          aria-labelledby="favourites-title"
          inert={!!error}
          className={cn("min-w-0 scroll-mt-24 transition-opacity xl:col-start-1 xl:row-start-1", error && "opacity-45")}
        >
          <h2 id="favourites-title" className="text-[20px] font-bold tracking-[-0.01em]">
            Favourites
          </h2>
          {favs.length > 0 ? (
            <ul className="no-scrollbar -mx-4 mt-3 flex gap-2.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
              {favs.map((s) => {
                const active = current.activeSceneId === s.sceneId;
                return (
                  <li key={s.sceneId} className="shrink-0">
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => quickAction(s)}
                      className={cn(
                        "flex h-14 items-center gap-3 rounded-full py-2 pl-2 pr-5 text-left transition-[background-color,transform] duration-150 active:scale-[0.97] disabled:cursor-progress",
                        active ? "bg-white/14 ring-2 ring-white" : "bg-card hover:bg-card-raised",
                      )}
                    >
                      <span aria-hidden className="size-10 shrink-0 rounded-full ring-1 ring-white/15" style={{ backgroundImage: s.swatch }} />
                      <span className="min-w-0">
                        <span className="sr-only">Activate </span>
                        <span className="block max-w-[11rem] truncate text-[15px] font-bold leading-tight">{s.name}</span>
                        <span className="block text-[12px] leading-tight text-muted-foreground">
                          {busy === s.sceneId ? "Sending…" : active ? (activeAt ? `Active since ${activeAt}` : "Active") : plural(s.lightCount, "light")}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mt-2 text-[14px] text-muted-foreground">Tap the star on a scene to pin it here.</p>
          )}
        </section>

        <LightPanel
          className="xl:sticky xl:top-24 xl:col-start-2 xl:row-span-2 xl:row-start-1 xl:self-start"
          power={
            allOn && allOff
              ? { busy: busy !== null, onToggle: (turnOn) => quickAction(turnOn ? allOn : allOff) }
              : undefined
          }
        />

        <section
          id="scenes"
          aria-labelledby="scenes-title"
          inert={!!error}
          className={cn("min-w-0 scroll-mt-24 transition-opacity xl:col-start-1 xl:row-start-2", error && "opacity-45")}
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="flex flex-1 items-baseline gap-2.5">
              <h2 id="scenes-title" className="text-[20px] font-bold tracking-[-0.01em]">
                Scenes
              </h2>
              <span className="text-[14px] text-muted-foreground">{plural(list.length, "scene")}</span>
            </div>
            <label className="relative sm:w-64">
              <span className="sr-only">Search scenes</span>
              <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search scenes"
                className="h-11 w-full rounded-full bg-card pl-11 pr-4 text-[15px] ring-1 ring-white/[0.08] placeholder:text-muted-foreground"
              />
            </label>
          </div>

          <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
            {list.map((s) => {
              const active = current.activeSceneId === s.sceneId;
              const fadingThis = fade?.sceneId === s.sceneId;
              const fav = favorites.get(s.sceneId);
              const sending = busy === s.sceneId;
              return (
                <li key={s.sceneId} className="relative">
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => quickAction(s)}
                    style={{ backgroundImage: s.swatch }}
                    className={cn(
                      "relative flex aspect-[4/5] w-full flex-col justify-end overflow-hidden rounded-[24px] p-4 text-left text-white transition-transform duration-150 ease-out active:scale-[0.97] disabled:cursor-progress sm:aspect-[4/3]",
                      active && "ring-2 ring-white ring-offset-[3px] ring-offset-background",
                    )}
                  >
                    <span aria-hidden className={cn("absolute inset-0", SCRIM)} />
                    <span className="sr-only">Activate </span>
                    <span className="relative line-clamp-2 pr-10 text-[19px] font-bold leading-[1.15] tracking-[-0.01em] [overflow-wrap:anywhere]">{s.name}</span>
                    <span className="relative mt-0.5 block truncate pr-10 text-[13px] font-medium text-white">{plural(s.lightCount, "light")}</span>
                    {active && activeAt && <span className="sr-only">, active since {activeAt}</span>}
                  </button>
                  {(active || sending) && (
                    <span
                      className="pointer-events-none absolute left-3 top-3 rounded-full bg-white px-2.5 py-1 text-[12px] font-bold text-black"
                    >
                      {sending ? "Sending…" : fadingThis ? "Fading in" : "Active"}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => star(s.sceneId)}
                    aria-pressed={fav}
                    aria-label={fav ? `Remove ${s.name} from favourites` : `Add ${s.name} to favourites`}
                    className="group absolute right-1.5 top-1.5 flex size-11 items-center justify-center rounded-full"
                  >
                    <span className="flex size-9 items-center justify-center rounded-full bg-black/60 backdrop-blur-sm transition-colors group-hover:bg-black/75">
                      <Star className={cn("size-[18px]", fav ? "fill-amber text-amber" : "text-white")} />
                    </span>
                  </button>
                  <Link
                    href={`/scenes/${s.sceneId}`}
                    aria-label={`${s.name} details`}
                    className="group absolute bottom-1.5 right-1.5 flex size-11 items-center justify-center rounded-full"
                  >
                    <span className="flex size-9 items-center justify-center rounded-full bg-black/60 backdrop-blur-sm transition-colors group-hover:bg-black/75">
                      <ChevronRight className="size-5 text-white" />
                    </span>
                  </Link>
                </li>
              );
            })}
            {list.length === 0 && (
              <li className="col-span-full rounded-[24px] border border-dashed border-white/15 p-8 text-center text-[14px] text-muted-foreground">
                {q ? `No scenes match “${query}”.` : "Your designer hasn't assigned any scenes yet."}
              </li>
            )}
          </ul>
        </section>
      </div>
    </main>
  );
}
