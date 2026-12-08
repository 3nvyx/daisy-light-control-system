"use client";

import { useEffect, useId, useRef, useState } from "react";
import { setSceneClients } from "@/app/designer/actions";
import { BTN_PRIMARY, BTN_SECONDARY, CHECK_ROW, CheckBox, ClientAvatar, ErrorAlert } from "@/components/designer/ui";
import type { DesignerSceneSummary } from "@/lib/designer/types";

export type ClientOption = { clientId: number; firstName: string; lastName: string; email: string };

/**
 * Assign one scene to clients: a checklist of every client, saved with setSceneClients.
 * Built-in scenes can't be taken away from a client, so their current clients stay ticked and locked.
 * Controlled: pass the scene to open it, null to close it. Render it with key={scene?.sceneId} so each scene starts fresh.
 */
export function AssignDialog({
  scene,
  clients,
  onClose,
  onSaved,
}: {
  scene: DesignerSceneSummary | null;
  clients: ClientOption[];
  onClose: () => void;
  onSaved: (scene: DesignerSceneSummary) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  // The parent keys this component by scene, so these start fresh for each scene.
  const [initial] = useState(() => new Set(scene?.clients.map((c) => c.clientId)));
  const [checked, setChecked] = useState(() => new Set(initial));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (scene && !d.open) {
      d.showModal();
      d.focus(); // the dialog, not its first checkbox: no focus ring on a row until the keyboard is used
    }
    else if (!scene && d.open) d.close();
  }, [scene]);

  const changed = checked.size !== initial.size || [...checked].some((id) => !initial.has(id));

  async function save() {
    if (!scene) return;
    setBusy(true);
    setError(null);
    try {
      const result = await setSceneClients(scene.sceneId, [...checked]);
      if (result.ok) onSaved(scene);
      else setError(result.error);
    } catch {
      setError("Couldn't save. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  const toggle = (id: number, on: boolean) =>
    setChecked((s) => {
      const next = new Set(s);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      onClick={(e) => e.target === e.currentTarget && !busy && onClose()}
      tabIndex={-1}
      className="m-auto max-h-[min(40rem,calc(100dvh-2rem))] outline-none w-[min(28rem,calc(100vw-2rem))] rounded-[28px] bg-popover p-0 text-foreground shadow-[0_24px_80px_rgba(0,0,0,0.7)] ring-1 ring-white/10 backdrop:bg-black/60"
    >
      {scene && (
        <div className="flex max-h-[inherit] flex-col">
          <div className="px-6 pb-3 pt-6">
            <h2 id={titleId} className="text-[20px] font-bold tracking-[-0.01em] [overflow-wrap:anywhere]">
              Assign “{scene.name}”
            </h2>
            {scene.isDefault && (
              <p className="mt-1.5 text-[14px] text-muted-foreground">Built-in scenes stay with the clients that have them.</p>
            )}
          </div>

          <fieldset className="min-h-0 flex-1 overflow-y-auto px-3">
            <legend className="sr-only">Clients</legend>
            {clients.length === 0 ? (
              <p className="px-3 py-6 text-[14px] text-muted-foreground">No clients yet. They appear after their first sign-in.</p>
            ) : (
              clients.map((c) => {
                const locked = scene.isDefault && initial.has(c.clientId);
                return (
                  <label key={c.clientId} className={CHECK_ROW}>
                    <CheckBox checked={checked.has(c.clientId)} disabled={locked || busy} onChange={(on) => toggle(c.clientId, on)} />
                    <ClientAvatar first={c.firstName} last={c.lastName} className="size-9 text-[12px]" />
                    <span className="min-w-0">
                      <span className="block truncate text-[15px] font-semibold">
                        {c.firstName} {c.lastName}
                      </span>
                      <span className="block truncate text-[13px] text-muted-foreground">{c.email}</span>
                    </span>
                  </label>
                );
              })
            )}
          </fieldset>

          <div className="flex flex-col gap-3 px-6 pb-6 pt-4">
            {error && <ErrorAlert>{error}</ErrorAlert>}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" onClick={onClose} disabled={busy} className={BTN_SECONDARY}>
                Cancel
              </button>
              <button type="button" onClick={save} disabled={busy || !changed} className={BTN_PRIMARY}>
                {busy ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
}
