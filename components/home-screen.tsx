"use client";

import { Check, Moon, Search, SlidersHorizontal, Star, Sun } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { activateScene, deactivateScene, toggleFavorite } from "@/app/(client)/actions";
import { useBridge } from "@/components/bridge-provider";
import { BridgeErrorCard } from "@/components/bridge-status";
import { fadeIsRunning } from "@/components/fade-progress";
import { useClientValue, useNow } from "@/components/hooks";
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

type Show = "all" | "favourites";
type Sort = "favourites" | "name";

const SHOW_OPTIONS: { value: Show; label: string }[] = [
  { value: "all", label: "All scenes" },
  { value: "favourites", label: "Favourites" },
];
const SORT_OPTIONS: { value: Sort; label: string }[] = [
  { value: "favourites", label: "Favourites first" },
  { value: "name", label: "Name" },
];

/** Filter button left of search: a small menu to show only favourites and change the sort. */
function FilterMenu({ show, sort, onShow, onSort }: { show: Show; sort: Sort; onShow: (v: Show) => void; onSort: (v: Sort) => void }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    // Close when clicking anywhere outside the menu.
    const close = (e: PointerEvent) => {
      if (ref.current?.open && !ref.current.contains(e.target as Node)) ref.current.open = false;
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);
  const changed = show !== "all" || sort !== "favourites";
  const group = <T extends string>(legend: string, name: string, options: { value: T; label: string }[], value: T, onChange: (v: T) => void) => (
    <fieldset>
      <legend className="px-2 pb-1 text-[12px] font-semibold uppercase tracking-wide text-muted-foreground">{legend}</legend>
      {options.map((o) => (
        <label key={o.value} className="flex h-11 cursor-pointer items-center justify-between gap-3 rounded-xl px-2 text-[15px] hover:bg-white/[0.06]">
          {o.label}
          <input type="radio" name={name} checked={value === o.value} onChange={() => onChange(o.value)} className="peer sr-only" />
          <Check aria-hidden className="size-4 opacity-0 peer-checked:opacity-100" />
        </label>
      ))}
    </fieldset>
  );
  return (
    <details ref={ref} className="relative shrink-0">
      <summary
        aria-label={changed ? "Filter scenes, filter on" : "Filter scenes"}
        className={cn(
          "flex size-11 cursor-pointer list-none items-center justify-center rounded-full ring-1 transition-colors [&::-webkit-details-marker]:hidden",
          changed ? "bg-white text-black ring-white" : "bg-card text-foreground ring-white/[0.08] hover:bg-card-raised",
        )}
      >
        <SlidersHorizontal className="size-[18px]" />
      </summary>
      <div className="absolute left-0 top-full z-40 mt-2 flex w-60 flex-col gap-2 rounded-[20px] bg-popover p-2 shadow-[0_12px_40px_rgba(0,0,0,0.6)] ring-1 ring-white/10 md:left-auto md:right-0">
        {group("Show", "scene-show", SHOW_OPTIONS, show, onShow)}
        {group("Sort", "scene-sort", SORT_OPTIONS, sort, onSort)}
      </div>
    </details>
  );
}

/** P2 Home: scene tiles (tap for details, switch for on and off) with All On / All Off and search. Favourites sort first. */
export function HomeScreen({ bridge, scenes }: Props) {
  const { error, current, run } = useBridge();
  const [favorites, setFavorites] = useState(() => new Map(scenes.map((s) => [s.sceneId, s.isFavorite])));
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [flash, setFlash] = useState<number | null>(null);
  const [show, setShow] = useState<Show>("all");
  const [sort, setSort] = useState<Sort>("favourites");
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
    .filter((s) => !s.isDefault && (show === "all" || favorites.get(s.sceneId)))
    .filter((s) => !q || s.name.toLowerCase().includes(q) || s.description?.toLowerCase().includes(q))
    .sort(
      (a, b) =>
        (sort === "favourites" ? Number(favorites.get(b.sceneId)) - Number(favorites.get(a.sceneId)) : 0) || a.name.localeCompare(b.name),
    );

  /** Turns a scene on (with its saved fade) or off. All On / All Off only ever turn on. */
  async function setSceneOn(scene: SceneCard, on: boolean) {
    setBusy(scene.sceneId);
    setMessage(null);
    try {
      const result = await (on ? activateScene : deactivateScene)(scene.sceneId, scene.transitionTime);
      if (!result.ok) setMessage(result.error);
      else if (!(await run({ sceneId: scene.sceneId, ...result, turnOff: !on }))) setMessage("The command didn't reach your Hue Bridge.");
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

  /** One press, one command: All On turns every light on, All Off turns every light off. Pressing inverts the colours. */
  const allButton = (scene: SceneCard | undefined, label: string, Icon: typeof Sun) => {
    if (!scene) return null;
    const inverted = busy === scene.sceneId || flash === scene.sceneId;
    return (
      <button
        type="button"
        disabled={busy !== null}
        onClick={() => {
          // Hold the inverted colours briefly so the press reads even when the bridge answers instantly.
          setFlash(scene.sceneId);
          setTimeout(() => setFlash((f) => (f === scene.sceneId ? null : f)), 450);
          setSceneOn(scene, true);
        }}
        className={cn(
          "flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold ring-1 transition-colors duration-150 active:bg-white active:text-black active:ring-white disabled:cursor-progress",
          inverted ? "bg-white text-black ring-white" : "bg-card text-foreground ring-white/[0.08] hover:bg-card-raised",
        )}
      >
        <Icon className="size-4" />
        {label}
      </button>
    );
  };

  return (
    <main className="flex flex-col gap-6">
      <h1 className="sr-only">Your scenes</h1>

      <BridgeErrorCard bridgeAddress={bridge?.bridgeAddress} />
      {message && (
        <p role="alert" className="rounded-2xl bg-danger-soft px-4 py-3 text-[14px] text-danger">
          {message}
        </p>
      )}

      <section aria-labelledby="scenes-title" inert={!!error} className={cn("min-w-0 transition-opacity", error && "opacity-45")}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-3">
          <h2 id="scenes-title" className="mr-auto text-[22px] font-bold tracking-[-0.01em]">
            Scenes
          </h2>
          {(allOn || allOff) && (
            <div role="group" aria-label="All lights" className="flex gap-1.5">
              {allButton(allOn, "All On", Sun)}
              {allButton(allOff, "All Off", Moon)}
            </div>
          )}
          <div className="flex w-full gap-2 md:w-auto">
            <FilterMenu show={show} sort={sort} onShow={setShow} onSort={setSort} />
            <label className="relative min-w-0 flex-1 md:w-60 md:flex-none">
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
        </div>

        <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4">
          {list.map((s) => {
            const active = current.activeSceneId === s.sceneId;
            const fadingThis = fade?.sceneId === s.sceneId;
            const fav = favorites.get(s.sceneId);
            const sending = busy === s.sceneId;
            return (
              <li key={s.sceneId} className="relative">
                <Link
                  href={`/scenes/${s.sceneId}`}
                  style={{ backgroundImage: s.swatch }}
                  className={cn(
                    "relative flex aspect-[4/5] w-full flex-col justify-end overflow-hidden rounded-[24px] p-4 text-white transition-transform duration-150 ease-out active:scale-[0.98] sm:aspect-[4/3]",
                    active && "ring-2 ring-white ring-offset-[3px] ring-offset-background",
                  )}
                >
                  <span aria-hidden className={cn("absolute inset-0", SCRIM)} />
                  <span className="relative line-clamp-2 pr-14 text-[19px] font-bold leading-[1.15] tracking-[-0.01em] [overflow-wrap:anywhere]">{s.name}</span>
                  <span className="relative mt-0.5 block truncate pr-14 text-[13px] font-medium text-white">{plural(s.lightCount, "light")}</span>
                  {active && activeAt && <span className="sr-only">, active since {activeAt}</span>}
                </Link>
                {(active || sending) && (
                  <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-white px-2.5 py-1 text-[12px] font-bold text-black">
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
                <button
                  type="button"
                  role="switch"
                  aria-checked={active}
                  aria-label={`${s.name} ${active ? "on" : "off"}`}
                  disabled={busy !== null}
                  onClick={() => setSceneOn(s, !active)}
                  className="group absolute bottom-2 right-2 flex h-11 w-[60px] items-center justify-center rounded-full disabled:cursor-progress"
                >
                  <span
                    className={cn(
                      "flex h-[30px] w-[52px] items-center rounded-full p-[3px] transition-colors",
                      active ? "bg-white" : "bg-black/55 ring-1 ring-white/40 backdrop-blur-sm",
                    )}
                  >
                    <span
                      className={cn(
                        "size-6 rounded-full shadow transition-transform duration-200 motion-reduce:transition-none",
                        active ? "translate-x-[22px] bg-black" : "translate-x-0 bg-white",
                      )}
                    />
                  </span>
                </button>
              </li>
            );
          })}
          {list.length === 0 && (
            <li className="col-span-full rounded-[24px] border border-dashed border-white/15 p-8 text-center text-[14px] text-muted-foreground">
              {q
                ? `No scenes match “${query}”.`
                : show === "favourites"
                  ? "No favourite scenes yet. Tap a star to add one."
                  : "Your designer hasn't assigned any scenes yet."}
            </li>
          )}
        </ul>
      </section>
    </main>
  );
}
