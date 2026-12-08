"use client";

import Link from "next/link";
import { Menu, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { DaisyLogo } from "@/components/daisy-logo";
import { SignOutButton } from "@/components/sign-out-button";
import { cn } from "@/lib/utils";

type Account = { firstName: string; lastName: string; email: string };

const initialsOf = (a: Account) => `${a.firstName[0] ?? ""}${a.lastName[0] ?? ""}`.toUpperCase();

function Avatar({ account, className }: { account: Account; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("flex size-9 shrink-0 items-center justify-center rounded-full bg-amber text-[13px] font-bold text-black", className)}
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

/** Hamburger left of the logo: opens a left drawer with the account and Sign out. Native <dialog> gives focus trapping and Esc. */
function MenuDrawer({ account }: { account: Account }) {
  const ref = useRef<HTMLDialogElement>(null);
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
          <div className="mt-auto rounded-[20px] bg-card p-3">
            <AccountDetails account={account} />
            <SignOutButton className="mt-3 rounded-2xl" />
          </div>
        </div>
      </dialog>
    </>
  );
}

/** True while the user is scrolling down; false at the very top or as soon as they scroll back up. A short page can scroll only a few dozen pixels, so it starts hiding almost at once. */
function useHideOnScroll(offset = 12, threshold = 6) {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const y = window.scrollY;
        const dy = y - last;
        if (y <= offset) {
          setHidden(false);
          last = y;
        } else if (Math.abs(dy) >= threshold) {
          setHidden(dy > 0);
          last = y;
        }
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [offset, threshold]);
  return hidden;
}

/**
 * Client app shell: a top bar with a menu button and the logo. Everything else lives on one page, so there is no page nav.
 * The bar slides away while the user scrolls down and comes back when they scroll up.
 */
export function AppShell({ account, children }: { account: Account | null; children: React.ReactNode }) {
  const hidden = useHideOnScroll();
  return (
    <div className="flex min-h-dvh flex-1 flex-col bg-background">
      {/* Keyboard focus inside the bar brings it back even while hidden. */}
      <header
        data-hidden={hidden || undefined}
        className={cn(
          "sticky top-0 z-30 border-b border-white/[0.08] bg-background/55 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] backdrop-blur-2xl backdrop-saturate-150 transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none",
          hidden && "-translate-y-full focus-within:translate-y-0",
        )}
      >
        <div className="mx-auto flex h-16 w-full max-w-[1180px] items-center gap-2 px-4 sm:px-6 lg:px-10">
          {account && <MenuDrawer account={account} />}
          <Link href="/home" aria-label="Daisy home" className="flex h-11 items-center rounded-xl">
            <DaisyLogo />
          </Link>
        </div>
      </header>
      <div className="mx-auto w-full min-w-0 max-w-[1180px] flex-1 px-4 pb-10 pt-5 sm:px-6 lg:px-10 lg:pb-12 lg:pt-8">{children}</div>
    </div>
  );
}
