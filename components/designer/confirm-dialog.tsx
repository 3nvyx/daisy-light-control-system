"use client";

import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * A modal "are you sure" (M5 delete, leave with unsaved changes). Native <dialog>: focus trap and Esc for free.
 * Controlled: render it with `open`, and close it from onCancel / after onConfirm resolves.
 * onConfirm may return an error message to show instead of closing.
 */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  cancelLabel = "Cancel",
  tone = "danger",
  extraLabel,
  onExtra,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  children?: React.ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: "danger" | "neutral";
  /** An optional third choice, shown apart on the left (e.g. "Discard changes" beside "Save and leave"). */
  extraLabel?: string;
  onExtra?: () => void;
  onConfirm: () => void | string | null | Promise<void | string | null>;
  onCancel: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      setError(null);
      d.showModal();
      d.focus(); // the dialog, not its first button: no focus ring until the keyboard is used
    } else if (!open && d.open) d.close();
  }, [open]);

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      const result = await onConfirm();
      if (typeof result === "string" && result) setError(result);
    } catch {
      setError("Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onCancel();
      }}
      onClick={(e) => e.target === e.currentTarget && !busy && onCancel()}
      tabIndex={-1}
      className={cn("m-auto rounded-[28px] outline-none bg-popover p-0 text-foreground shadow-[0_24px_80px_rgba(0,0,0,0.7)] ring-1 ring-white/10 backdrop:bg-black/60", extraLabel ? "w-[min(32rem,calc(100vw-2rem))]" : "w-[min(26rem,calc(100vw-2rem))]")}
    >
      <div className="flex flex-col gap-4 p-6">
        <h2 id={titleId} className="text-[20px] font-bold tracking-[-0.01em]">
          {title}
        </h2>
        {children && <div className="text-[15px] leading-relaxed text-muted-foreground">{children}</div>}
        {error && (
          <p role="alert" className="rounded-2xl bg-danger-soft px-4 py-3 text-[14px] text-danger">
            {error}
          </p>
        )}
        <div className="mt-2 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          {extraLabel && onExtra && (
            <button
              type="button"
              onClick={onExtra}
              disabled={busy}
              className="h-11 whitespace-nowrap rounded-full px-5 text-[15px] font-semibold text-danger hover:bg-danger-soft disabled:opacity-60 sm:mr-auto"
            >
              {extraLabel}
            </button>
          )}
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="h-11 whitespace-nowrap rounded-full bg-card px-5 text-[15px] font-semibold ring-1 ring-white/[0.08] hover:bg-card-raised disabled:opacity-60"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={confirm}
            disabled={busy}
            className={cn(
              "h-11 whitespace-nowrap rounded-full px-5 text-[15px] font-semibold disabled:cursor-progress disabled:opacity-60",
              tone === "danger" ? "bg-danger text-black hover:brightness-110" : "bg-white text-black hover:bg-white/90",
            )}
          >
            {busy ? "Working…" : confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}
