"use client";

import Link from "next/link";
import { ChevronDown, ChevronUp, Menu, X } from "lucide-react";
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

/** True while the user is scrolling down past the top bar; false near the top or as soon as they scroll back up. */
function useHideOnScroll(offset = 64, threshold = 6) {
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
  return [hidden, setHidden] as const;
}

/**
 * Client app shell: a top bar with a menu button and the logo. Everything else lives on one page, so there is no page nav.
 * The bar can be hidden two ways: the chevron collapses it (a small tab at the top edge brings it back), and on pages long
 * enough to scroll it also slides away while scrolling down and returns on scroll up.
 */
export function AppShell({ account, children }: { account: Account | null; children: React.ReactNode }) {
  const [scrollHidden, setScrollHidden] = useHideOnScroll();
  const [collapsed, setCollapsed] = useState(false);
  const hideButton = useRef<HTMLButtonElement>(null);
  const show = () => {
    setCollapsed(false);
    setScrollHidden(false);
    // The tab unmounts; put focus back on the bar's own button once it is no longer inert.
    requestAnimationFrame(() => hideButton.current?.focus());
  };
  return (
    <div className="flex min-h-dvh flex-1 flex-col bg-background">
      {/* Collapsing animates the row height to 0 so the page moves up; scroll hiding only slides it, so nothing jumps. */}
      <header
        data-hidden={collapsed || scrollHidden || undefined}
        inert={collapsed}
        className={cn(
          "sticky top-0 z-30 grid transition-[grid-template-rows,translate] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none",
          collapsed ? "grid-rows-[0fr]" : "grid-rows-[1fr]",
          scrollHidden && !collapsed && "-translate-y-full focus-within:translate-y-0",
        )}
      >
        <div className="min-h-0 overflow-hidden bg-background/85 shadow-[inset_0_-1px_0_rgba(255,255,255,0.06)] backdrop-blur-xl">
          <div className="mx-auto flex h-16 w-full max-w-[1180px] items-center gap-2 px-4 sm:px-6 lg:px-10">
            {account && <MenuDrawer account={account} />}
            <Link href="/home" aria-label="Daisy home" className="flex h-11 items-center rounded-xl">
              <DaisyLogo />
            </Link>
            <button
              ref={hideButton}
              type="button"
              aria-label="Hide top bar"
              onClick={() => setCollapsed(true)}
              className="-mr-2 ml-auto flex size-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-white/[0.06] hover:text-foreground"
            >
              <ChevronUp className="size-5" />
            </button>
          </div>
        </div>
      </header>
      {collapsed && (
        <button
          type="button"
          aria-label="Show top bar"
          onClick={show}
          // Takes focus from the hide button, which goes inert with the bar.
          autoFocus
          className="fixed left-1/2 top-[env(safe-area-inset-top)] z-30 flex h-6 w-14 -translate-x-1/2 items-center justify-center rounded-b-2xl bg-card/90 text-foreground ring-1 ring-white/10 backdrop-blur-md transition-colors hover:bg-card-raised"
        >
          <ChevronDown className="size-4" />
        </button>
      )}
      <div className="mx-auto w-full min-w-0 max-w-[1180px] flex-1 px-4 pb-10 pt-5 sm:px-6 lg:px-10 lg:pb-12 lg:pt-8">{children}</div>
    </div>
  );
}
