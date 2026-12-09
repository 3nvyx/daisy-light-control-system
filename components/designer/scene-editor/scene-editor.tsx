"use client";

import { Check, ChevronLeft, Lock, LockOpen, RotateCcw, Save } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { createScene, saveScene, setSceneLocked } from "@/app/designer/actions";
import { liveBridgeKey } from "@/components/bridge-provider";
import { useLiveBridges } from "@/components/designer/bridge-target";
import { ConfirmDialog } from "@/components/designer/confirm-dialog";
import { blinkSteps, draftLightOp, draftOpsByBridge, restoreOp } from "@/lib/designer/preview";
import type { HueOp } from "@/lib/bridge/types";
import type { DesignerLight, DraftGroup, DraftLoad, SceneDraft, SceneForEditor } from "@/lib/designer/types";
import { cn } from "@/lib/utils";
import { pillButton } from "./controls";
import { hasErrors, loadKey, newGroup, newLoad, sameDraft, toDraft, validateDraft } from "./draft";
import { GroupsPanel } from "./groups-panel";
import { LightList } from "./light-list";
import { GroupEditor } from "./group-editor";
import { LightPanel } from "./light-panel";
import { SceneDescription, SceneTitle } from "./scene-details";

const PREVIEW_DEBOUNCE_MS = 150;
const BLINK_STEP_MS = 400;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The key of the first light, in list order, that is in the scene; null when the scene has no lights. */
function firstInScene(lights: DesignerLight[], loads: DraftLoad[]): string | null {
  const inScene = new Set(loads.map(loadKey));
  return lights.find((l) => inScene.has(l.key))?.key ?? null;
}

/** What gets sent to the server: trimmed text. */
const forSave = (d: SceneDraft): SceneDraft => ({
  ...d,
  name: d.name.trim(),
  description: d.description.trim(),
  groups: d.groups.map((g) => ({ ...g, name: g.name.trim() })),
});

type Confirm = { kind: "leave" } | { kind: "group"; group: DraftGroup } | null;

/**
 * M3 Scene editor, for a new scene (`scene` null) or a saved one. Edits stay in the browser until Save;
 * "Preview on lights" sends the whole draft to the lights as it changes.
 */
export function SceneEditor({
  scene,
  initialDraft,
  lights,
  otherSceneNames,
}: {
  scene: SceneForEditor | null;
  initialDraft: SceneDraft;
  /** The lights of the chosen bridges and of any bridge the scene uses, ordered by bridge then light. */
  lights: DesignerLight[];
  /** Names of the designer's other scenes, for the unique-name check. */
  otherSceneNames: string[];
}) {
  const router = useRouter();
  // Every bridge with a light in the editor. None (no bridge chosen, scene uses none): Preview and Blink are off.
  const addresses = useMemo(() => [...new Set(lights.map((l) => l.bridgeAddress))], [lights]);
  const lightByKey = useMemo(() => new Map(lights.map((l) => [l.key, l])), [lights]);
  const live = useLiveBridges(addresses);
  const { sendTo } = live; // stable identity
  const hasBridge = addresses.length > 0;
  const sceneId = scene?.sceneId ?? null;

  const [baseline, setBaseline] = useState(initialDraft);
  const [draft, setDraft] = useState(initialDraft);
  const [locked, setLocked] = useState(scene?.isLocked ?? false);
  // The saved version this editor is based on; a save is refused if someone saved a newer one.
  const [version, setVersion] = useState(scene?.lastModified);
  // Selection, loads and group members are keyed by light key (bridge address + HueDeviceID), never a bare HueDeviceID.
  // Only a light in the scene can be selected. Starts on the first one, in list order (bridge, then light).
  const [selectedKey, setSelectedKey] = useState<string | null>(() => firstInScene(lights, initialDraft.loads));
  // A group open in the editor card on the right instead of the selected light. Null: the light is shown.
  const [selectedGroup, setSelectedGroup] = useState<string | null>(null);
  // The group last opened, shown again when the groups card is tapped after a light.
  const lastGroup = useRef<string | null>(null);
  // Changes go to the lights live, from the first edit on: just opening a scene leaves the room as it is.
  const [preview, setPreview] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [blinking, setBlinking] = useState<string | null>(null);
  const [busy, setBusy] = useState<"save" | "lock" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [confirm, setConfirm] = useState<Confirm>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const headerRef = useRef<HTMLElement>(null);

  // The sticky light panel sits below the sticky header, whose height changes as it wraps: publish it as a CSS variable.
  useEffect(() => {
    const header = headerRef.current;
    const main = mainRef.current;
    if (!header || !main) return;
    const ro = new ResizeObserver(() => main.style.setProperty("--editor-header-h", `${header.offsetHeight}px`));
    ro.observe(header);
    return () => ro.disconnect();
  }, []);

  const dirty = !sameDraft(draft, baseline);
  const errors = validateDraft(draft, otherSceneNames);
  const valid = !hasErrors(errors);
  const readOnly = locked || busy === "save";
  // A new scene can be saved as soon as it's valid; a saved one only when something changed.
  const canSave = !locked && busy === null && valid && (sceneId === null || dirty);

  // The live bridges change on every light update; read snapshots through a ref so effects don't re-run.
  const liveRef = useRef(live);
  // The draft and whether it is previewed, as of the last render: a blink in flight ends on these, not on the
  // ones it started with.
  const sceneRef = useRef({ draft, preview });
  useEffect(() => {
    liveRef.current = live;
    sceneRef.current = { draft, preview };
  });

  // Preview on lights: the whole draft, debounced, no fade. Each bridge gets only its own lights' ops.
  useEffect(() => {
    if (!preview || !hasBridge) return;
    let stale = false;
    const t = setTimeout(async () => {
      // In local mode every address is the same board: send it one bridge's lights, not each bridge's in turn.
      const seen = new Set<string>();
      const byBridge = [...draftOpsByBridge(draft, lights)].filter(([address]) => {
        const key = liveBridgeKey(address);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      const results = await Promise.all(byBridge.map(([address, ops]) => sendTo(address, ops)));
      if (stale) return; // a newer change (or Preview off) has taken over
      const failed = byBridge
        .filter((_, i) => !results[i])
        .map(([address]) => lights.find((l) => l.bridgeAddress === address)?.bridgeName ?? address);
      setPreviewError(
        failed.length === 0
          ? null
          : byBridge.length === 1
            ? "The preview didn't reach the lights. It tries again on your next change."
            : `The preview didn't reach ${failed.join(", ")}. It tries again on your next change.`,
      );
    }, PREVIEW_DEBOUNCE_MS);
    return () => {
      stale = true;
      clearTimeout(t);
    };
  }, [preview, draft, lights, hasBridge, sendTo]);

  // Warn before closing the tab or reloading with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // ---- draft updates ----
  const edit = (fn: (d: SceneDraft) => SceneDraft) => {
    setDraft(fn);
    setPreview(true);
    setError(null);
    setStatus("");
  };
  const updateLoad = (key: string, patch: Partial<DraftLoad>) =>
    edit((d) => ({ ...d, loads: d.loads.map((l) => (loadKey(l) === key ? { ...l, ...patch } : l)) }));
  /** Lights from `lights` join the scene, without a group (keys already in it, or with no known light, are skipped). */
  const addLoads = (keys: string[]) =>
    edit((d) => {
      const have = new Set(d.loads.map(loadKey));
      const added = keys.flatMap((k) => {
        const light = lightByKey.get(k);
        if (!light || have.has(k)) return [];
        have.add(k);
        return [newLoad(light.bridgeAddress, light.hueDeviceId)];
      });
      return added.length ? { ...d, loads: [...d.loads, ...added] } : d;
    });
  const removeLoad = (key: string) => edit((d) => ({ ...d, loads: d.loads.filter((l) => loadKey(l) !== key) }));
  /** The + picker's result, as one edit: these lights leave the scene and these join it (as addLoads). */
  function setSceneLights(add: string[], remove: string[]) {
    const gone = new Set(remove);
    if (gone.size > 0) {
      edit((d) => ({ ...d, loads: d.loads.filter((l) => !gone.has(loadKey(l))) }));
      // The selected light left the list: fall back to the first one still in it (a light being added wins below).
      if (selectedKey && gone.has(selectedKey)) setSelectedKey(firstInScene(lights, draft.loads.filter((l) => !gone.has(loadKey(l)))));
    }
    if (add.length > 0) {
      addLoads(add);
      select(add[0]);
    }
  }
  const updateGroup = (key: string, patch: Partial<DraftGroup>) =>
    edit((d) => ({ ...d, groups: d.groups.map((g) => (g.key === key ? { ...g, ...patch } : g)) }));
  const deleteGroup = (key: string) =>
    edit((d) => ({
      ...d,
      groups: d.groups.filter((g) => g.key !== key),
      loads: d.loads.map((l) => (l.groupKey === key ? { ...l, groupKey: null } : l)),
    }));
  /** A light is in at most one group: joining this one leaves any other. Not in the scene yet → adds it. */
  const toggleMember = (groupKey: string, key: string) =>
    edit((d) => {
      if (!d.loads.some((l) => loadKey(l) === key)) {
        const light = lightByKey.get(key);
        return light ? { ...d, loads: [...d.loads, newLoad(light.bridgeAddress, light.hueDeviceId, groupKey)] } : d;
      }
      return { ...d, loads: d.loads.map((l) => (loadKey(l) === key ? { ...l, groupKey: l.groupKey === groupKey ? null : groupKey } : l)) };
    });

  function select(key: string) {
    setSelectedKey(key);
    setSelectedGroup(null);
    revealPanel();
  }
  function selectGroup(key: string) {
    lastGroup.current = key;
    setSelectedGroup(key);
    revealPanel();
  }
  // A tap anywhere on a card puts its selection on the right. Functional updates: a tap on a row selected that row
  // first, and it wins over these fallbacks.
  function activateLights() {
    setSelectedGroup(null);
    setSelectedKey((k) => k ?? firstInScene(lights, draft.loads));
  }
  function activateGroups() {
    const has = (key: string | null) => !!key && draft.groups.some((g) => g.key === key);
    const fallback = has(lastGroup.current) ? lastGroup.current : (draft.groups[0]?.key ?? null);
    // A group a row tap just picked wins; a key left from a group that's gone (Revert, Save) doesn't.
    setSelectedGroup((g) => (g && (has(g) || g === lastGroup.current) ? g : fallback));
  }
  function revealPanel() {
    // Phones stack the panel under the list: bring it into view if it's below the fold.
    const panel = panelRef.current;
    if (panel && window.matchMedia("(max-width: 767px)").matches && panel.getBoundingClientRect().top > window.innerHeight * 0.6) {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      requestAnimationFrame(() => panel.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" }));
    }
  }

  // ---- actions ----
  /** Saves the draft. With `leave`, goes back to the scene list once saved. Returns the error, or null. */
  async function save({ leave = false } = {}): Promise<string | null> {
    if (!canSave) return valid ? "The scene can't be saved right now." : "Fix the highlighted fields first.";
    setBusy("save");
    setError(null);
    const payload = forSave(draft);
    const fail = (message: string) => {
      if (!leave) setError(message); // when leaving, the dialog shows it
      return message;
    };
    try {
      if (sceneId === null) {
        const r = await createScene(payload);
        if (!r.ok) return fail(r.error);
        setBaseline(draft); // nothing unsaved while the next page loads
        setStatus("Scene created");
        if (leave) router.push("/designer");
        else router.replace(`/designer/scenes/${r.value.sceneId}`);
      } else {
        const r = await saveScene(sceneId, payload, version);
        if (!r.ok) return fail(r.error);
        // Saving re-creates groups, so their keys change: the saved scene is the new draft.
        const saved = toDraft(r.value);
        // Saving gives groups new keys: keep the same group open (groups keep their order).
        const remap = (key: string | null) => {
          const i = draft.groups.findIndex((g) => g.key === key);
          return i >= 0 ? (saved.groups[i]?.key ?? null) : null;
        };
        setSelectedGroup(remap(selectedGroup));
        lastGroup.current = remap(lastGroup.current);
        setBaseline(saved);
        setDraft(saved);
        setLocked(r.value.isLocked);
        setVersion(r.value.lastModified);
        setStatus("Changes saved");
        if (leave) router.push("/designer");
      }
      return null;
    } catch {
      return fail("Couldn't save the scene. Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  }

  async function toggleLock() {
    if (sceneId === null || busy) return;
    const next = !locked;
    if (next && dirty) return setError("Save or revert your changes before locking the scene.");
    setBusy("lock");
    setError(null);
    try {
      const r = await setSceneLocked(sceneId, next);
      if (!r.ok) return setError(r.error);
      setLocked(next);
      setStatus(next ? "Scene locked" : "Scene unlocked");
    } catch {
      setError(`Couldn't ${next ? "lock" : "unlock"} the scene. Try again.`);
    } finally {
      setBusy(null);
    }
  }

  function revert() {
    setDraft(baseline);
    // A group made since the last save is gone: show the light again.
    if (selectedGroup && !baseline.groups.some((g) => g.key === selectedGroup)) setSelectedGroup(null);
    // So is a light added since: it's no longer in the list, so select the first one that is.
    if (selectedKey && !baseline.loads.some((l) => loadKey(l) === selectedKey)) setSelectedKey(firstInScene(lights, baseline.loads));
    setError(null);
    setStatus("Changes reverted");
  }

  /** Off and back twice on the light's own bridge (the simulator ignores Hue's alert), ending where it started. */
  async function blink(key: string) {
    const light = lightByKey.get(key);
    if (blinking || !light) return;
    setBlinking(key);
    setPreviewError(null);
    const { bridgeAddress: address, hueDeviceId: id } = light;
    const send = (ops: HueOp[]) => sendTo(address, ops);
    const snap = liveRef.current.snapshotOf(address);
    const restore = preview ? draftLightOp(draft, lights, key) : restoreOp(id, snap.lights[id]?.target ?? snap.lights[id]?.state);
    // Where the light should end up. An edit made while it blinks (the light removed, dimmed, switched off) is
    // previewed straight away, so the blink must end on the draft as it is then, not undo that edit.
    const settle = () => (sceneRef.current.preview ? draftLightOp(sceneRef.current.draft, lights, key) : restore);
    const steps = blinkSteps(id, restore);
    for (let i = 0; i < steps.length; i++) {
      if (!(await send(i === steps.length - 1 ? [settle()] : steps[i]))) {
        // Best effort to put it back, then report.
        await send([settle()]);
        setPreviewError("Blink didn't reach the light. Check the bridge and try again.");
        break;
      }
      if (i < steps.length - 1) await sleep(BLINK_STEP_MS);
    }
    setBlinking(null);
  }

  const openGroup = (selectedGroup && draft.groups.find((g) => g.key === selectedGroup)) || null;
  const selectedLoad = draft.loads.find((l) => loadKey(l) === selectedKey) ?? null;
  // A light that isn't in the scene is never shown as selected (the list doesn't show it either).
  const selectedLight = (selectedLoad && selectedKey && lightByKey.get(selectedKey)) || null;
  const title = draft.name.trim() || baseline.name.trim() || "New scene";
  const message = error ?? previewError;

  return (
    <main ref={mainRef} className="mx-auto flex w-full max-w-[1400px] flex-col gap-4">
      {/* From tablet width up the header sticks under the app bar, so Save, Revert and Preview stay in reach while scrolling. */}
      <header
        ref={headerRef}
        className={cn(
          "flex flex-col gap-3 md:flex-row md:flex-wrap md:items-center md:gap-x-4",
          "md:sticky md:top-(--shell-h,0px) md:z-20 md:-mx-6 md:bg-background/85 md:px-6 md:py-3 md:backdrop-blur-xl lg:-mx-10 lg:px-10",
          "md:transition-[top] md:duration-300 md:ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none",
        )}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2 md:min-w-[12rem]">
          <Link
            href="/designer"
            aria-label="Back to scenes"
            onNavigate={(e) => {
              if (dirty) {
                e.preventDefault();
                setConfirm({ kind: "leave" });
              }
            }}
            className="-ml-2 flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-white/[0.06]"
          >
            <ChevronLeft className="size-6" />
          </Link>
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
            <SceneTitle
              name={draft.name}
              fallback={baseline.name.trim() || "New scene"}
              error={errors.name}
              readOnly={readOnly}
              onChange={(name) => edit((d) => ({ ...d, name }))}
            />
          </div>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center md:ml-auto">
          <div className="flex gap-2 *:flex-1 sm:*:flex-none">
            <button type="button" onClick={revert} disabled={!dirty || readOnly} className={pillButton}>
              <RotateCcw className="size-4" /> Revert
            </button>
            {/* When locked, Unlock lives in the notice below. */}
            {sceneId !== null && !locked && (
              <button type="button" onClick={toggleLock} disabled={busy !== null} aria-busy={busy === "lock"} className={pillButton}>
                <Lock className="size-4" /> Lock
              </button>
            )}
            <button
              type="button"
              onClick={() => save()}
              disabled={!canSave}
              aria-busy={busy === "save"}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-cta px-5 text-[15px] font-semibold text-cta-foreground transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              {/* The Save button is the unsaved-changes indicator (as in macOS and Figma): "Saved" and greyed out while
                nothing has changed, white with a dot once something has. */}
              {sceneId !== null && !dirty ? (
                <>
                  <Check className="size-4" /> Saved
                </>
              ) : (
                <>
                  {dirty ? <span aria-hidden className="size-2 rounded-full bg-current" /> : <Save className="size-4" />}
                  {busy === "save" ? "Saving" : sceneId === null ? "Create scene" : "Save"}
                  {dirty && <span className="sr-only">, unsaved changes</span>}
                </>
              )}
            </button>
          </div>
        </div>
        <p role="status" className="sr-only">
          {status}
        </p>
      </header>

      {/* Under the title, outside the sticky header so a long description scrolls away with the page. */}
      <SceneDescription
        description={draft.description}
        error={errors.description}
        readOnly={readOnly}
        onChange={(description) => edit((d) => ({ ...d, description }))}
        className="-mt-3 pl-9 md:-mt-2"
      />

      {locked && (
        <div className="flex flex-col gap-3 rounded-[24px] bg-card p-5 ring-1 ring-white/10 sm:flex-row sm:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/8">
              <Lock aria-hidden className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="text-[17px] font-bold">Locked. Unlock to edit.</p>
              <p className="text-[13px] text-muted-foreground">You can still blink lights to find them.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={toggleLock}
            disabled={busy !== null}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-cta px-5 text-[15px] font-semibold text-cta-foreground hover:bg-white disabled:opacity-40"
          >
            <LockOpen className="size-4" /> Unlock
          </button>
        </div>
      )}

      {message && (
        <p role="alert" className="rounded-2xl bg-danger-soft px-4 py-3 text-[14px] text-danger">
          {message}
        </p>
      )}

      {/*
        Phone: one column (lights, selected light, groups, details).
        Tablet portrait: lights, groups and details on the left; the selected light sticks on the right.
        Tablet landscape and up: lights | groups and details | selected light (sticky).
        The selected light's panel never runs past the screen: if it's taller, it scrolls on its own.
      */}
      <div className="grid gap-4 md:grid-cols-2 md:grid-rows-[auto_1fr] md:items-start lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.15fr)_minmax(0,1fr)] lg:grid-rows-1">
        {/* Focused controls in these columns scroll into view below the sticky header, not under it. */}
        <div className="min-w-0 md:col-start-1 md:row-start-1 md:**:scroll-mt-[calc(var(--shell-h,0px)+var(--editor-header-h,0px)+16px)]">
          <LightList
            lights={lights}
            loads={draft.loads}
            groups={draft.groups}
            selectedKey={openGroup ? null : selectedKey}
            active={!openGroup && selectedLight !== null}
            onActivate={activateLights}
            readOnly={readOnly}
            onSelect={select}
            onSetLights={setSceneLights}
            onToggle={(key, isOn) => updateLoad(key, { isOn })}
            canBlink={hasBridge}
            blinkingKey={blinking}
            bridgeError={previewError}
            onBlink={blink}
            bridgeStatus={live.shownStatusOf}
          />
        </div>

        <div
          ref={panelRef}
          className={cn(
            "min-w-0 scroll-mt-4 md:col-start-2 md:row-span-2 md:row-start-1 lg:col-start-3 lg:row-span-1",
            "md:sticky md:top-[calc(var(--shell-h,0px)+var(--editor-header-h,0px)+16px)] md:max-h-[calc(100dvh-var(--shell-h,0px)-var(--editor-header-h,0px)-32px)]",
            "md:overflow-y-auto md:overscroll-contain md:rounded-[24px] md:transition-[top,max-height] md:duration-300 md:ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none",
          )}
        >
          {openGroup ? (
            <GroupEditor
              key={openGroup.key}
              group={openGroup}
              memberCount={draft.loads.filter((l) => l.groupKey === openGroup.key).length}
              error={errors.groups[openGroup.key]}
              readOnly={readOnly}
              onChange={(patch) => updateGroup(openGroup.key, patch)}
              onDelete={() => setConfirm({ kind: "group", group: openGroup })}
            />
          ) : (
            <LightPanel
              key={selectedKey ?? "none"}
              light={selectedLight}
              load={selectedLight && selectedLoad}
              groups={draft.groups}
              readOnly={readOnly}
              blinking={blinking !== null}
              canBlink={hasBridge}
              onChange={(patch) => selectedKey && updateLoad(selectedKey, patch)}
              onRemove={() => {
                if (!selectedKey) return;
                // The light leaves the list: move the selection to the one after it, else the one before.
                const listed = lights.filter((l) => draft.loads.some((d) => loadKey(d) === l.key));
                const i = listed.findIndex((l) => l.key === selectedKey);
                removeLoad(selectedKey);
                setSelectedKey((listed[i + 1] ?? listed[i - 1])?.key ?? null);
              }}
              onBlink={() => selectedKey && blink(selectedKey)}
            />
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-4 md:col-start-1 md:row-start-2 lg:col-start-2 lg:row-start-1 md:**:scroll-mt-[calc(var(--shell-h,0px)+var(--editor-header-h,0px)+16px)]">
          <GroupsPanel
            groups={draft.groups}
            loads={draft.loads}
            lights={lights}
            errors={errors.groups}
            readOnly={readOnly}
            selectedKey={openGroup?.key ?? null}
            active={!!openGroup}
            onActivate={activateGroups}
            onSelect={selectGroup}
            onCreate={(name, color, brightness, members) => {
              // The new group opens in the editor on the right. Its lights move into it (from another group if they
              // were in one); a light not in the scene yet is added to it.
              const group = newGroup(name, color, brightness);
              const chosen = new Set(members);
              edit((d) => {
                const have = new Set(d.loads.map(loadKey));
                const added = members.flatMap((k) => {
                  const light = lightByKey.get(k);
                  return light && !have.has(k) ? [newLoad(light.bridgeAddress, light.hueDeviceId, group.key)] : [];
                });
                const loads = d.loads.map((l) => (chosen.has(loadKey(l)) ? { ...l, groupKey: group.key } : l));
                return { ...d, groups: [...d.groups, group], loads: [...loads, ...added] };
              });
              selectGroup(group.key);
            }}
            onToggleMember={toggleMember}
          />
        </div>
      </div>

      <ConfirmDialog
        open={confirm?.kind === "leave"}
        title="Save before leaving?"
        confirmLabel="Save and leave"
        cancelLabel="Keep editing"
        tone="neutral"
        extraLabel="Discard changes"
        onExtra={() => {
          setConfirm(null);
          router.push("/designer");
        }}
        onCancel={() => setConfirm(null)}
        onConfirm={async () => {
          const failed = await save({ leave: true });
          if (!failed) setConfirm(null);
          return failed;
        }}
      >
        Your changes to {title} aren&apos;t saved yet.
      </ConfirmDialog>
      <ConfirmDialog
        open={confirm?.kind === "group"}
        title={`Delete the ${confirm?.kind === "group" ? confirm.group.name.trim() || "Unnamed" : ""} group?`}
        confirmLabel="Delete group"
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          if (confirm?.kind === "group") {
            deleteGroup(confirm.group.key);
            if (selectedGroup === confirm.group.key) setSelectedGroup(null);
          }
          setConfirm(null);
        }}
      >
        {confirm?.kind === "group" && <GroupDeleteBody group={confirm.group} loads={draft.loads} />}
      </ConfirmDialog>
    </main>
  );
}

function GroupDeleteBody({ group, loads }: { group: DraftGroup; loads: DraftLoad[] }) {
  const n = loads.filter((l) => l.groupKey === group.key).length;
  return n === 0 ? (
    <>It has no lights. Nothing else changes.</>
  ) : (
    <>Its {n === 1 ? "light stays" : `${n} lights stay`} in the scene without a group.</>
  );
}
