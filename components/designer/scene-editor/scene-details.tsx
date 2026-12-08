"use client";

import { Check, Pencil } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { LIMITS } from "@/lib/designer/types";
import { cn } from "@/lib/utils";

// The scene's name and description, edited in place at the top of the editor: the name is the page title with a
// pencil beside it, the description sits under it with the same pencil. Changes go into the draft as you type and
// are saved with the rest of the scene by Save. Esc puts back what was there when you started editing.

const pencilButton =
  "flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-white/[0.06] hover:text-foreground";

/** Focus the field and put the caret at the end once it appears. */
function useFocusOnOpen<T extends HTMLInputElement | HTMLTextAreaElement>(open: boolean) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!open || !el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, [open]);
  return ref;
}

/** The page title. Tap the pencil (or the name) to rename; Enter or tapping away finishes, Esc undoes. */
export function SceneTitle({
  name,
  fallback,
  error,
  readOnly,
  onChange,
}: {
  name: string;
  /** Shown while the name is empty (the last saved name, or "New scene"). */
  fallback: string;
  error: string | null;
  readOnly: boolean;
  onChange: (name: string) => void;
}) {
  const id = useId();
  const [editing, setEditing] = useState(false);
  const [before, setBefore] = useState(name);
  const ref = useFocusOnOpen<HTMLInputElement>(editing);
  const open = () => {
    if (readOnly) return;
    setBefore(name);
    setEditing(true);
  };
  const title = name.trim() || fallback;
  const errorEl = error && (
    <p id={`${id}-error`} role="alert" className="text-[13px] font-medium text-danger">
      {error}
    </p>
  );

  if (editing && !readOnly) {
    return (
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex min-w-0 items-center gap-1">
          <label htmlFor={`${id}-name`} className="sr-only">
            Scene name
          </label>
          <input
            ref={ref}
            id={`${id}-name`}
            value={name}
            maxLength={LIMITS.sceneName}
            autoComplete="off"
            enterKeyHint="done"
            aria-invalid={!!error}
            aria-describedby={error ? `${id}-error` : undefined}
            onChange={(e) => onChange(e.target.value)}
            onBlur={() => setEditing(false)}
            onKeyDown={(e) => {
              if (e.key === "Enter") setEditing(false);
              else if (e.key === "Escape") {
                e.stopPropagation();
                onChange(before);
                setEditing(false);
              }
            }}
            className="h-12 min-w-0 flex-1 rounded-2xl bg-white/[0.06] px-3 text-[24px] font-bold tracking-[-0.01em] ring-1 ring-white/20 focus:ring-white/40 focus-visible:outline-none aria-[invalid=true]:ring-danger sm:text-[28px]"
          />
          {/* Pointer down, not click: finishing must not wait for the input's blur. */}
          <button type="button" aria-label="Done renaming" onPointerDown={(e) => e.preventDefault()} onClick={() => setEditing(false)} className={pencilButton}>
            <Check className="size-5" />
          </button>
        </div>
        {errorEl}
      </div>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="flex min-w-0 items-center gap-1">
        <h1
          onClick={open}
          className={cn(
            "min-w-0 text-[24px] font-bold leading-tight tracking-[-0.01em] [overflow-wrap:anywhere] sm:text-[28px]",
            !readOnly && "cursor-text",
          )}
        >
          {title}
        </h1>
        {!readOnly && (
          <button type="button" onClick={open} aria-label={`Rename ${title}`} className={pencilButton}>
            <Pencil className="size-[18px]" />
          </button>
        )}
      </div>
      {errorEl}
    </div>
  );
}

/** The description under the title: the text with a pencil, or "Add a description" when there is none. */
export function SceneDescription({
  description,
  error,
  readOnly,
  onChange,
  className,
}: {
  description: string;
  error: string | null;
  readOnly: boolean;
  onChange: (description: string) => void;
  className?: string;
}) {
  const id = useId();
  const [editing, setEditing] = useState(false);
  const [before, setBefore] = useState(description);
  const ref = useFocusOnOpen<HTMLTextAreaElement>(editing);
  const open = () => {
    if (readOnly) return;
    setBefore(description);
    setEditing(true);
  };
  const text = description.trim();

  if (editing && !readOnly) {
    return (
      <div className={cn("flex max-w-3xl flex-col gap-1", className)}>
        <label htmlFor={`${id}-desc`} className="sr-only">
          Scene description
        </label>
        <div className="flex items-start gap-1">
          <textarea
            ref={ref}
            id={`${id}-desc`}
            value={description}
            maxLength={LIMITS.description}
            rows={2}
            placeholder="What this scene is for, e.g. warm pendants over the table"
            aria-invalid={!!error}
            aria-describedby={`${id}-hint`}
            onChange={(e) => onChange(e.target.value)}
            onBlur={() => setEditing(false)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.stopPropagation();
                onChange(before);
                setEditing(false);
              }
            }}
            className="min-h-20 min-w-0 flex-1 resize-y rounded-2xl bg-white/[0.06] px-3 py-2.5 text-[15px] leading-snug ring-1 ring-white/20 [field-sizing:content] placeholder:text-muted-foreground focus:ring-white/40 focus-visible:outline-none aria-[invalid=true]:ring-danger"
          />
          <button type="button" aria-label="Done editing description" onPointerDown={(e) => e.preventDefault()} onClick={() => setEditing(false)} className={pencilButton}>
            <Check className="size-5" />
          </button>
        </div>
        <p id={`${id}-hint`} className={cn("text-[12px] tabular-nums", error ? "text-danger" : "text-muted-foreground")}>
          {error ?? `${description.length} of ${LIMITS.description}`}
        </p>
      </div>
    );
  }

  if (!text) {
    if (readOnly) return null;
    return (
      <div className={className}>
        <button
          type="button"
          onClick={open}
          className="-ml-2 inline-flex min-h-11 items-center gap-2 rounded-full px-2 text-[15px] text-muted-foreground transition-colors hover:bg-white/[0.06] hover:text-foreground"
        >
          <Pencil aria-hidden className="size-4" /> Add a description
        </button>
      </div>
    );
  }

  return (
    <div className={cn("flex max-w-3xl items-start gap-1", className)}>
      <p onClick={open} className={cn("min-w-0 whitespace-pre-line py-2.5 text-[15px] leading-snug text-muted-foreground [overflow-wrap:anywhere]", !readOnly && "cursor-text")}>
        {text}
      </p>
      {!readOnly && (
        <button type="button" onClick={open} aria-label="Edit description" className={pencilButton}>
          <Pencil className="size-4" />
        </button>
      )}
      {error && (
        <p role="alert" className="text-[13px] text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
