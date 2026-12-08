"use client";

import { Moon, Search, Star, Sun } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { activateScene, toggleFavorite } from "@/app/(client)/actions";
import { useBridge } from "@/components/bridge-provider";
import { BridgeErrorCard, BridgeStatusPill } from "@/components/bridge-status";
import { FadeProgress, fadeIsRunning } from "@/components/fade-progress";
import { useClientValue, useNow } from "@/components/hooks";
import type { SceneCard } from "@/lib/client-data";
import { cn } from "@/lib/utils";

type Props = {
  client: { firstName: string };
  bridge: { bridgeAddress: string; lightCount: number } | null;
  scenes: SceneCard[];
};

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

const today = () => new Date().toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** P2 Home: bridge status, All On / All Off, assigned scenes (favourites first), search. */
export function HomeScreen({ client, bridge, scenes }: Props) {
  const { error, current, run } = useBridge();
  const [favorites, setFavorites] = useState(() => new Map(scenes.map((s) => [s.sceneId, s.isFavorite])));
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const now = useNow(!!current.fade, 500);
  const fade = fadeIsRunning(current.fade, now) ? current.fade : null;
  const hello = useClientValue(greeting, "Hello");
  const date = useClientValue(today, "");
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

  return (
    <main className="flex flex-col gap-[18px]">
      <header>
        <p className="h-4 text-[13px] font-medium text-muted-foreground">{date}</p>
        <h1 className="mt-1 text-[26px] font-semibold tracking-[-0.01em] sm:text-[30px]">
          {hello}, {client.firstName}
        </h1>
      </header>

      <BridgeStatusPill lightCount={bridge?.lightCount ?? 0} />
      <BridgeErrorCard bridgeAddress={bridge?.bridgeAddress} />
      {fade && !error && <FadeProgress fade={fade} href={`/scenes/${fade.sceneId}`} />}
      {message && (
        <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-[13px] text-danger">
          {message}
        </p>
      )}

      <div inert={!!error} className={cn("flex flex-col gap-[18px] transition-opacity", error && "opacity-45")}>
        <div className="grid grid-cols-2 gap-3">
          {allOn && (
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => quickAction(allOn)}
              className={cn(
                "flex flex-col items-start gap-3.5 rounded-[22px] border border-border bg-background p-4 text-left transition-transform active:scale-[0.98]",
                current.activeSceneId === allOn.sceneId && "border-2 border-amber",
              )}
            >
              <span className="flex size-10 items-center justify-center rounded-full bg-amber-soft">
                <Sun className="size-5 text-amber-foreground" />
              </span>
              <span>
                <span className="block text-[17px] font-semibold">{busy === allOn.sceneId ? "Turning on…" : "All On"}</span>
                <span className="block text-xs text-muted-foreground">Every light, full brightness</span>
              </span>
            </button>
          )}
          {allOff && (
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => quickAction(allOff)}
              className={cn(
                "flex flex-col items-start gap-3.5 rounded-[22px] bg-primary p-4 text-left text-primary-foreground transition-transform active:scale-[0.98]",
                current.activeSceneId === allOff.sceneId && "ring-2 ring-amber ring-offset-2",
              )}
            >
              <span className="flex size-10 items-center justify-center rounded-full bg-white/12">
                <Moon className="size-5" />
              </span>
              <span>
                <span className="block text-[17px] font-semibold">{busy === allOff.sceneId ? "Turning off…" : "All Off"}</span>
                <span className="block text-xs opacity-70">Every light off</span>
              </span>
            </button>
          )}
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex flex-1 items-baseline gap-2">
            <h2 className="flex-1 text-[18px] font-semibold sm:flex-none">Your scenes</h2>
            <span className="text-[13px] text-muted-foreground">{plural(list.length, "scene")}</span>
          </div>
          <label className="relative sm:w-64">
            <span className="sr-only">Search scenes</span>
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search scenes"
              className="h-11 w-full rounded-2xl border border-border bg-background pl-10 pr-3 text-[15px] outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
            />
          </label>
        </div>

        <ul className="grid gap-3 xl:grid-cols-2">
          {list.map((s) => {
            const active = current.activeSceneId === s.sceneId;
            const fadingThis = fade?.sceneId === s.sceneId;
            const fav = favorites.get(s.sceneId);
            return (
              <li
                key={s.sceneId}
                className={cn(
                  "relative flex items-center gap-3.5 rounded-[20px] border border-border bg-background py-3 pl-3 pr-2",
                  active && "border-2 border-amber",
                )}
              >
                <div className="size-14 shrink-0 rounded-2xl border border-border" style={{ backgroundImage: s.swatch }} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <Link
                      href={`/scenes/${s.sceneId}`}
                      className="truncate text-[16px] font-semibold after:absolute after:inset-0 after:rounded-[20px] focus-visible:outline-none"
                    >
                      {s.name}
                    </Link>
                    {active && (
                      <span
                        className={cn(
                          "shrink-0 rounded-full px-2 py-0.5 text-xs font-medium",
                          fadingThis ? "bg-amber-soft text-amber-foreground" : "bg-success-soft text-success-foreground",
                        )}
                      >
                        {fadingThis ? "Fading…" : "Active"}
                      </span>
                    )}
                  </div>
                  <p className="truncate text-[13px] text-muted-foreground">
                    {active && activeAt ? `Active since ${activeAt}` : `${plural(s.lightCount, "light")}, ${plural(s.groupCount, "group")}`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => star(s.sceneId)}
                  aria-pressed={fav}
                  aria-label={fav ? `Remove ${s.name} from favourites` : `Add ${s.name} to favourites`}
                  className="relative z-10 flex size-11 shrink-0 items-center justify-center rounded-xl hover:bg-muted"
                >
                  <Star className={cn("size-5", fav ? "fill-amber text-amber" : "text-muted-foreground")} />
                </button>
              </li>
            );
          })}
          {list.length === 0 && (
            <li className="rounded-[20px] border border-dashed border-border p-6 text-center text-sm text-muted-foreground xl:col-span-2">
              {q ? `No scenes match “${query}”.` : "Your designer hasn't assigned any scenes yet."}
            </li>
          )}
        </ul>
      </div>
    </main>
  );
}
