"use client";

import { Copy, Ellipsis, Layers, Lightbulb, Lock, LockOpen, Pencil, Trash2, UserPlus, Users } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { SceneSwitch } from "@/components/designer/scene-switch";
import { BTN_ICON, BTN_SECONDARY, plural } from "@/components/designer/ui";
import type { DesignerSceneSummary } from "@/lib/designer/types";
import { cn } from "@/lib/utils";

export type TileAction = "assign" | "lock" | "unlock" | "duplicate" | "delete";

// Same scrim as the client home tiles: keeps the white name above AA on the lightest swatches.
const SCRIM = "bg-[linear-gradient(to_top,rgba(0,0,0,0.72)_0%,rgba(0,0,0,0.6)_24%,rgba(0,0,0,0.42)_46%,rgba(0,0,0,0)_72%)]";

/** Small dark pill on the swatch (Default, Locked). */
function SwatchBadge({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex h-7 items-center gap-1 rounded-full bg-black/60 px-2.5 text-[12px] font-semibold text-white backdrop-blur-sm">
      {children}
    </span>
  );
}

/** The ⋯ menu: Lock or Unlock, Duplicate, Delete. A <details> popover that closes on outside click, Esc, or a choice. */
function MoreMenu({ scene, disabled, onAction }: { scene: DesignerSceneSummary; disabled: boolean; onAction: (a: TileAction) => void }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (ref.current?.open && !ref.current.contains(e.target as Node)) ref.current.open = false;
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, []);
  const choose = (a: TileAction) => {
    if (ref.current) ref.current.open = false;
    onAction(a);
  };
  const item = "flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-[15px] hover:bg-white/[0.06] disabled:cursor-not-allowed disabled:hover:bg-transparent";
  return (
    <details
      ref={ref}
      className="relative shrink-0"
      onKeyDown={(e) => {
        if (e.key === "Escape" && ref.current?.open) {
          e.stopPropagation();
          ref.current.open = false;
          ref.current.querySelector("summary")?.focus();
        }
      }}
    >
      <summary
        aria-label={`More actions for ${scene.name}`}
        aria-disabled={disabled || undefined}
        onClick={(e) => disabled && e.preventDefault()}
        className={cn(BTN_ICON, "cursor-pointer list-none [&::-webkit-details-marker]:hidden", disabled && "cursor-progress opacity-50")}
      >
        <Ellipsis className="size-5" />
      </summary>
      <div className="absolute bottom-full right-0 z-40 mb-2 flex w-56 flex-col rounded-[20px] bg-popover p-2 shadow-[0_12px_40px_rgba(0,0,0,0.6)] ring-1 ring-white/10">
        {scene.isLocked ? (
          <button type="button" className={item} onClick={() => choose("unlock")}>
            <LockOpen aria-hidden className="size-[18px] text-muted-foreground" /> Unlock
          </button>
        ) : (
          <button type="button" className={item} onClick={() => choose("lock")}>
            <Lock aria-hidden className="size-[18px] text-muted-foreground" /> Lock
          </button>
        )}
        <button type="button" className={item} onClick={() => choose("duplicate")}>
          <Copy aria-hidden className="size-[18px] text-muted-foreground" /> Duplicate
        </button>
        <button type="button" className={cn(item, "text-danger")} disabled={scene.isLocked} onClick={() => choose("delete")}>
          <Trash2 aria-hidden className="size-[18px]" />
          <span className="flex flex-col py-1.5">
            Delete
            {scene.isLocked && <span className="text-[13px] text-muted-foreground">Unlock to delete</span>}
          </span>
        </button>
      </div>
    </details>
  );
}

/**
 * One scene on the designer's list (M2): swatch with name and badges, description, light and group counts, clients,
 * then Assign, Edit (or Unlock when locked) and a ⋯ menu. Built-in scenes only offer Assign.
 * Tapping the swatch of a scene the designer made opens the editor.
 */
export function SceneTile({
  scene,
  busy,
  onAction,
  onError,
}: {
  scene: DesignerSceneSummary;
  busy: boolean;
  onAction: (a: TileAction) => void;
  /** Errors from the on/off switch, shown in the page's alert. */
  onError: (message: string | null) => void;
}) {
  const editHref = `/designer/scenes/${scene.sceneId}`;
  const swatchInner = (
    <>
      <span aria-hidden className={cn("absolute inset-0", SCRIM)} />
      <span className="absolute left-3 top-3 flex gap-1.5">
        {scene.isDefault && <SwatchBadge>Default</SwatchBadge>}
        {scene.isLocked && !scene.isDefault && (
          <SwatchBadge>
            <Lock aria-hidden className="size-3" /> Locked
          </SwatchBadge>
        )}
      </span>
      <span className="relative line-clamp-2 pr-14 text-[19px] font-bold leading-[1.15] tracking-[-0.01em] [overflow-wrap:anywhere]">
        {scene.name}
        {scene.isLocked && !scene.isDefault && <span className="sr-only">, locked</span>}
      </span>
    </>
  );
  // The banner is oversized so its glows can drift slowly toward the far corner while the tile is hovered.
  const swatchClass =
    "relative flex h-32 flex-col justify-end overflow-hidden rounded-[20px] p-4 text-white bg-[length:135%_135%] bg-[position:0%_0%] transition-[background-position,scale] duration-[1200ms,150ms] ease-out group-hover/tile:bg-[position:100%_100%] motion-reduce:transition-none";

  return (
    <li aria-busy={busy || undefined} className="group/tile flex min-w-0 flex-col rounded-[24px] bg-card p-2 ring-1 ring-white/[0.06]">
      {/* The switch sits on the banner but outside the link, so tapping it never opens the editor. */}
      <div className="relative">
        {scene.isDefault ? (
          <div style={{ backgroundImage: scene.banner }} className={swatchClass}>
            {swatchInner}
          </div>
        ) : (
          <Link href={editHref} style={{ backgroundImage: scene.banner }} className={cn(swatchClass, "active:scale-[0.98]")}>
            {swatchInner}
          </Link>
        )}
        <SceneSwitch scene={scene} onError={onError} className="absolute bottom-2 right-2" />
      </div>

      <div className="flex flex-1 flex-col px-2 pb-1 pt-3">
        {scene.description && <p className="line-clamp-2 text-[14px] leading-snug text-muted-foreground">{scene.description}</p>}
        <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <Lightbulb aria-hidden className="size-3.5" />
            {plural(scene.lightCount, "light")}
          </span>
          {scene.groupCount > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <Layers aria-hidden className="size-3.5" />
              {plural(scene.groupCount, "group")}
            </span>
          )}
        </div>
        <p className="mt-1 flex min-w-0 items-start gap-1.5 text-[13px] text-muted-foreground">
          <Users aria-hidden className="mt-0.5 size-3.5 shrink-0" />
          <span className="sr-only">Clients: </span>
          <span className={cn("min-w-0 [overflow-wrap:anywhere]", scene.clients.length > 0 && "text-foreground")}>
            {scene.clients.length > 0 ? scene.clients.map((c) => c.name).join(", ") : "Not assigned"}
          </span>
        </p>

        <div className="mt-auto flex gap-2 pt-4">
          <button type="button" disabled={busy} onClick={() => onAction("assign")} className={cn(BTN_SECONDARY, "flex-1")}>
            <UserPlus aria-hidden className="size-[18px]" /> Assign
            <span className="sr-only"> {scene.name}</span>
          </button>
          {!scene.isDefault &&
            (scene.isLocked ? (
              <button type="button" disabled={busy} onClick={() => onAction("unlock")} aria-label={`Unlock ${scene.name}`} className={BTN_ICON}>
                <LockOpen className="size-[18px]" />
              </button>
            ) : (
              <Link href={editHref} aria-label={`Edit ${scene.name}`} className={BTN_ICON}>
                <Pencil className="size-[18px]" />
              </Link>
            ))}
          {!scene.isDefault && <MoreMenu scene={scene} disabled={busy} onAction={onAction} />}
        </div>
      </div>
    </li>
  );
}
