"use client";

import { ChevronDown, Lightbulb } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { DaisyLogo } from "@/components/daisy-logo";
import { LightPanel, ModeBadge } from "@/components/light-panel";
import { SignOutButton } from "@/components/sign-out-button";
import { cn } from "@/lib/utils";

type Account = { firstName: string; lastName: string; email: string };

function AccountMenu({ account }: { account: Account }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    // Close when clicking anywhere outside the menu.
    const close = (e: PointerEvent) => {
      if (ref.current?.open && !ref.current.contains(e.target as Node)) ref.current.open = false;
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);
  const initials = `${account.firstName[0] ?? ""}${account.lastName[0] ?? ""}`.toUpperCase();
  return (
    <details ref={ref} className="relative">
      <summary
        aria-label="Account"
        className="flex size-11 cursor-pointer list-none items-center justify-center rounded-full bg-amber-soft text-[13px] font-semibold text-amber-foreground hover:ring-2 hover:ring-amber/40 [&::-webkit-details-marker]:hidden"
      >
        {initials}
      </summary>
      <div className="absolute right-0 z-30 mt-2 w-[min(16rem,calc(100vw-2rem))] rounded-2xl border border-border bg-background p-3 shadow-lg">
        <p className="text-sm font-semibold">
          {account.firstName} {account.lastName}
        </p>
        <p className="truncate text-xs text-muted-foreground">{account.email}</p>
        <SignOutButton className="mt-3" />
      </div>
    </details>
  );
}

/**
 * Client app shell: top bar, then content. ≥1024 px: the live light panel sits in a sticky column
 * beside the content. Narrower: it sits below the content behind a toggle (also opened from the top bar).
 */
export function AppShell({ account, children }: { account: Account | null; children: React.ReactNode }) {
  const [showLights, setShowLights] = useState(false);
  const lightsRef = useRef<HTMLDivElement>(null);

  function openLights() {
    setShowLights(true);
    requestAnimationFrame(() => lightsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  return (
    <div className="flex min-h-dvh flex-1 flex-col bg-surface">
      <header className="sticky top-0 z-20 border-b border-border bg-background/90 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-2 px-4 sm:px-6">
          <Link href="/home" aria-label="Daisy home" className="-ml-1 flex h-11 items-center rounded-xl px-1">
            <DaisyLogo tone="onLight" />
          </Link>
          <div className="flex-1" />
          <button
            type="button"
            onClick={openLights}
            aria-label="Show live lights"
            className="flex size-11 items-center justify-center rounded-full hover:bg-muted lg:hidden"
          >
            <Lightbulb className="size-5 text-amber" />
          </button>
          {account && <AccountMenu account={account} />}
        </div>
      </header>

      <div className="mx-auto grid w-full max-w-6xl flex-1 gap-8 px-4 py-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:py-8">
        <div className="mx-auto w-full min-w-0 max-w-2xl lg:max-w-none">{children}</div>

        <aside className="hidden lg:block">
          <div className="sticky top-24">
            <LightPanel />
          </div>
        </aside>

        <div ref={lightsRef} className="mx-auto w-full max-w-2xl scroll-mt-20 border-t border-border pt-3 lg:hidden">
          <button
            type="button"
            aria-expanded={showLights}
            onClick={() => setShowLights((v) => !v)}
            className="flex min-h-11 w-full items-center gap-2 text-sm font-medium"
          >
            <Lightbulb className="size-4 text-amber" />
            <span className="flex-1 text-left">Live lights</span>
            <ModeBadge />
            <ChevronDown className={cn("size-4 transition-transform", showLights && "rotate-180")} />
          </button>
          {showLights && <LightPanel className="mt-3" />}
        </div>
      </div>
    </div>
  );
}
