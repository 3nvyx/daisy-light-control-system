"use client";

import { useEffect, useId, useRef } from "react";

// The editor's one modal: a card over the blurred page (native <dialog>, so focus trap and Esc come free). Used by
// the lights picker, New group and Custom colour, so every + opens the same way. Mount it to open it; Esc, tapping the
// blurred page or Cancel calls onClose. Only the body scrolls: the title and the buttons stay put.

/** The main button in a modal's footer (white). */
export const primaryButton =
  "inline-flex min-h-11 items-center justify-center rounded-full bg-cta px-5 text-[15px] font-semibold text-cta-foreground transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-40";

export function ModalCard({
  title,
  subtitle,
  header,
  footer,
  children,
  onClose,
  onSubmit,
  focusFirstField,
  width = "26rem",
}: {
  title: string;
  subtitle?: React.ReactNode;
  /** Under the title, outside the scrolling body (e.g. a search field). */
  header?: React.ReactNode;
  /** The buttons, right-aligned (stacked on narrow screens, the main one on top). */
  footer: React.ReactNode;
  children?: React.ReactNode;
  onClose: () => void;
  /** Makes the card a form: Enter in a field submits it. */
  onSubmit?: () => void;
  /** Start in the first field (e.g. a name to type) instead of on the card itself. */
  focusFirstField?: boolean;
  width?: string;
}) {
  const id = useId();
  const ref = useRef<HTMLDialogElement>(null);
  // A drag that starts in the card (the hue bar, the shade area) and ends on the blurred page also clicks the
  // dialog itself: only a press that started on the page closes it.
  const pressedOutside = useRef(false);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    if (focusFirstField) d?.querySelector<HTMLElement>("input, textarea")?.focus();
    // Otherwise the card itself takes focus, not its first control: no focus ring until the keyboard is used.
    else d?.focus();
    return () => d?.close();
  }, [focusFirstField]);

  const body = (
    <>
      <div className="flex flex-col gap-3 px-6 pt-6">
        <div>
          <h2 id={`${id}-title`} className="text-[20px] font-bold tracking-[-0.01em]">
            {title}
          </h2>
          {subtitle && <p className="text-[14px] text-muted-foreground">{subtitle}</p>}
        </div>
        {header}
      </div>
      {children && <div className="mt-4 flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto overscroll-contain px-6 pb-1">{children}</div>}
      <div className="flex flex-col-reverse gap-2 px-6 pb-6 pt-5 sm:flex-row sm:justify-end">{footer}</div>
    </>
  );

  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      aria-labelledby={`${id}-title`}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onPointerDown={(e) => (pressedOutside.current = e.target === e.currentTarget)}
      onClick={(e) => e.target === e.currentTarget && pressedOutside.current && onClose()}
      style={{ width: `min(${width}, calc(100vw - 2rem))` }}
      className="m-auto max-h-[calc(100dvh-2rem)] overflow-hidden rounded-[28px] bg-popover p-0 text-foreground shadow-[0_24px_80px_rgba(0,0,0,0.7)] outline-none ring-1 ring-white/10 backdrop:bg-black/40 backdrop:backdrop-blur-md"
    >
      {onSubmit ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit();
          }}
          className="flex max-h-[calc(100dvh-2rem)] flex-col"
        >
          {body}
        </form>
      ) : (
        <div className="flex max-h-[calc(100dvh-2rem)] flex-col">{body}</div>
      )}
    </dialog>
  );
}
