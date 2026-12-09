"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Lightbulb, Menu, Palette, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { switchMode } from "@/app/mode-actions";
import { DaisyLogo } from "@/components/daisy-logo";
import { SignOutButton } from "@/components/sign-out-button";
import type { Role } from "@/lib/demo-accounts";
import { cn } from "@/lib/utils";

type Account = { firstName: string; lastName: string; email: string };

/** A page link in the menu drawer (the designer's Scenes and Clients). `match` marks it current for sub-pages too. */
export type ShellLink = { href: string; label: string; icon?: React.ReactNode; match?: "exact" | "prefix" };

const initialsOf = (a: Account) => `${a.firstName[0] ?? ""}${a.lastName[0] ?? ""}`.toUpperCase();

function Avatar({ account, className }: { account: Account; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("flex size-9 shrink-0 items-center justify-center rounded-full bg-white/[0.12] text-[13px] font-bold text-foreground", className)}
    >
      {initialsOf(account)}
    </span>
  );
}

function AccountDetails({ account }: { account: Account }) {
  return (
    <div className="flex items-center gap-3">
      <Avatar account={account} className="size-11 text-[15px]" />
      <div className="min-w-0">
        <p className="truncate text-[15px] font-bold">
          {account.firstName} {account.lastName}
        </p>
        <p className="truncate text-[13px] text-muted-foreground">{account.email}</p>
      </div>
    </div>
  );
}

const MODES: { value: Role; label: string; Icon: typeof Palette }[] = [
  { value: "client", label: "Operator", Icon: Lightbulb },
  { value: "designer", label: "Designer", Icon: Palette },
];

function ModeButton({ value, label, Icon, current }: (typeof MODES)[number] & { current: boolean }) {
  const { pending, data } = useFormStatus();
  const switching = pending && data?.get("mode") === value;
  return (
    <button
      type="submit"
      name="mode"
      value={value}
      aria-pressed={current}
      disabled={current || pending}
      className={cn(
        "flex h-11 flex-1 items-center justify-center gap-2 rounded-xl text-[14px] font-semibold transition-colors disabled:cursor-default",
        current ? "bg-white text-black" : "text-foreground hover:bg-white/[0.08]",
        switching && "animate-pulse",
      )}
    >
      <Icon aria-hidden className="size-4" />
      {label}
    </button>
  );
}

/** Designer / Operator switch: every account can use either mode. Opens that mode's home. */
function ModeSwitch({ mode }: { mode: Role }) {
  return (
    <form action={switchMode}>
      <p id="mode-label" className="mb-2 px-1 text-[13px] font-semibold text-muted-foreground">
        Mode
      </p>
      <div role="group" aria-labelledby="mode-label" className="flex gap-1 rounded-2xl bg-card p-1 ring-1 ring-white/[0.06]">
        {MODES.map((m) => (
          <ModeButton key={m.value} {...m} current={m.value === mode} />
        ))}
      </div>
    </form>
  );
}

/**
 * Hamburger left of the logo: opens a left drawer with any page links, then the account and Sign out.
 * Native <dialog> gives focus trapping and Esc.
 */
function MenuDrawer({ account, links = [], mode }: { account: Account; links?: ShellLink[]; mode?: Role }) {
  const ref = useRef<HTMLDialogElement>(null);
  const pathname = usePathname();
  // Slide out with the same timing as the slide in, then actually close. Reduced motion closes at once.
  const close = () => {
    const d = ref.current;
    if (!d?.open || d.dataset.closing) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return d.close();
    d.dataset.closing = "";
    const finish = () => {
      d.removeEventListener("animationend", onEnd);
      clearTimeout(fallback);
      delete d.dataset.closing;
      d.close();
    };
    const onEnd = (e: AnimationEvent) => e.target === d && finish();
    d.addEventListener("animationend", onEnd);
    // In case animationend never fires (tab in the background, animation skipped), close anyway.
    const fallback = setTimeout(finish, 300);
  };
  return (
    <>
      <button
        type="button"
        aria-label="Open menu"
        aria-haspopup="dialog"
        onClick={() => ref.current?.showModal()}
        className="-ml-2 flex size-11 items-center justify-center rounded-full text-foreground hover:bg-white/[0.06]"
      >
        <Menu className="size-6" />
      </button>
      <dialog
        ref={ref}
        aria-label="Menu"
        // A click on the backdrop lands on the dialog itself; clicks inside land on its children.
        onClick={(e) => e.target === e.currentTarget && close()}
        // Esc: run the same slide out instead of the browser's instant close.
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
        className="drawer fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-[min(20rem,85vw)] bg-sidebar p-0 text-foreground backdrop:bg-black/60"
      >
        <div className="flex h-full flex-col border-r border-sidebar-border px-4 py-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Close menu"
              onClick={close}
              className="-ml-2 flex size-11 items-center justify-center rounded-full hover:bg-white/[0.06]"
            >
              <X className="size-6" />
            </button>
            <DaisyLogo />
          </div>
          {links.length > 0 && (
            <nav aria-label="Pages" className="mt-6 flex flex-col gap-1">
              {links.map((l) => {
                const current = l.match === "prefix" ? pathname === l.href || pathname.startsWith(`${l.href}/`) : pathname === l.href;
                return (
                  <Link
                    key={l.href}
                    href={l.href}
                    onClick={close}
                    aria-current={current ? "page" : undefined}
                    className={cn(
                      "flex h-12 items-center gap-3 rounded-2xl px-3 text-[15px] font-semibold transition-colors",
                      current ? "bg-white text-black" : "text-foreground hover:bg-white/[0.06]",
                    )}
                  >
                    {l.icon}
                    {l.label}
                  </Link>
                );
              })}
            </nav>
          )}
          <div className="mt-auto flex flex-col gap-4">
            {mode && <ModeSwitch mode={mode} />}
            <div className="rounded-[20px] bg-card p-3">
              <AccountDetails account={account} />
              <SignOutButton className="mt-3 rounded-2xl" />
            </div>
          </div>
        </div>
      </dialog>
    </>
  );
}

/**
 * True after the user scrolls down, false as soon as they scroll back up.
 * Reads the gesture itself (wheel, trackpad, touch swipe) as well as the scroll position, because
 * most of these pages are shorter than the window: there a scroll gesture moves nothing and fires no scroll event.
 */
function useHideOnScroll(threshold = 8, settleMs = 400) {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    let current = false;
    // Showing or hiding the bar changes the page height, which can itself scroll the page (a short page
    // clamps back to the top). Scroll events in that window come from the layout, not the user: skip them.
    let settlingUntil = 0;
    const set = (next: boolean) => {
      if (next === current) return;
      current = next;
      settlingUntil = performance.now() + settleMs;
      setHidden(next);
    };

    // Positive = scrolling down. Small moves add up until they pass the threshold, then set the direction.
    let pending = 0;
    const push = (dy: number) => {
      if (Math.sign(dy) !== Math.sign(pending)) pending = 0;
      pending += dy;
      if (Math.abs(pending) >= threshold) {
        set(pending > 0);
        pending = 0;
      }
    };

    let lastY = window.scrollY;
    let lastHeight = document.documentElement.scrollHeight;
    const onScroll = () => {
      const y = window.scrollY;
      const height = document.documentElement.scrollHeight;
      // The page grew or shrank since the last scroll: the browser moved the scroll position to keep up with the bar.
      const fromLayout = height !== lastHeight || performance.now() < settlingUntil;
      if (!fromLayout) push(y - lastY);
      lastY = y;
      lastHeight = height;
    };
    // Pinch zoom arrives as a ctrl+wheel; sideways swipes don't count.
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && Math.abs(e.deltaY) > Math.abs(e.deltaX)) push(e.deltaY);
    };
    let touchY: number | null = null;
    const onTouchStart = (e: TouchEvent) => {
      touchY = e.touches[0]?.clientY ?? null;
    };
    const onTouchMove = (e: TouchEvent) => {
      const y = e.touches[0]?.clientY;
      if (touchY === null || y === undefined) return;
      push(touchY - y); // finger moving up = scrolling down
      touchY = y;
    };

    const opts = { passive: true };
    window.addEventListener("scroll", onScroll, opts);
    window.addEventListener("wheel", onWheel, opts);
    window.addEventListener("touchstart", onTouchStart, opts);
    window.addEventListener("touchmove", onTouchMove, opts);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
    };
  }, [threshold, settleMs]);
  return hidden;
}

/**
 * Client app shell: a top bar with a menu button and the logo. Everything else lives on one page, so there is no page nav.
 * The bar folds away while the user scrolls down and the page moves up into its space; scrolling up brings both back.
 */
export function AppShell({
  account,
  children,
  links,
  homeHref = "/home",
  status,
  mode,
}: {
  account: Account | null;
  children: React.ReactNode;
  /** Shown at the right of the bar (the client's Hue Bridge status). */
  status?: React.ReactNode;
  /** The mode the account is in, for the menu's Designer / Operator switch. */
  mode?: Role;
  /** Page links for the menu drawer. The client app has none. */
  links?: ShellLink[];
  /** Where the logo goes. */
  homeHref?: string;
}) {
  const hidden = useHideOnScroll();
  return (
    // --shell-h: the bar's current height, so a page's own sticky toolbar can sit right under it.
    // Set in CSS so it also follows the bar reopening for keyboard focus (focus-within below).
    <div
      data-shell-hidden={hidden || undefined}
      className="flex min-h-dvh flex-1 flex-col bg-background [--shell-h:64px] data-shell-hidden:[--shell-h:0px] has-[>header:focus-within]:[--shell-h:64px]"
    >
      {/* The row height animates to 0, so the page follows the bar. Keyboard focus inside reopens it. */}
      <header
        data-hidden={hidden || undefined}
        className={cn(
          "sticky top-0 z-30 grid transition-[grid-template-rows] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none",
          hidden ? "grid-rows-[0fr] focus-within:grid-rows-[1fr]" : "grid-rows-[1fr]",
        )}
      >
        <div className="min-h-0 overflow-hidden bg-background/55 shadow-[inset_0_-1px_0_rgba(255,255,255,0.08),inset_0_1px_0_rgba(255,255,255,0.04)] backdrop-blur-2xl backdrop-saturate-150">
          <div className="mx-auto flex h-16 w-full max-w-[1180px] items-center gap-2 px-4 sm:px-6 lg:px-10">
            {account && <MenuDrawer account={account} links={links} mode={mode} />}
            <Link href={homeHref} aria-label="Daisy home" className="flex h-11 items-center rounded-xl">
              <DaisyLogo />
            </Link>
            {status && <div className="ml-auto">{status}</div>}
          </div>
        </div>
      </header>
      <div className="mx-auto w-full min-w-0 max-w-[1180px] flex-1 px-4 pb-10 pt-5 sm:px-6 lg:px-10 lg:pb-12 lg:pt-8">{children}</div>
    </div>
  );
}
