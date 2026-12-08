"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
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

/** The avatar opens a small menu with the account and Sign out. */
function AccountMenu({ account }: { account: Account }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    // Close when tapping anywhere outside the menu.
    const close = (e: PointerEvent) => {
      if (ref.current?.open && !ref.current.contains(e.target as Node)) ref.current.open = false;
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);
  return (
    <details ref={ref} className="relative">
      <summary
        aria-label="Account"
        className="flex size-11 cursor-pointer list-none items-center justify-center rounded-full [&::-webkit-details-marker]:hidden"
      >
        <Avatar account={account} />
      </summary>
      <div className="absolute right-0 top-full z-40 mt-2 w-[min(20rem,calc(100vw-2rem))] rounded-[24px] bg-popover p-4 shadow-[0_12px_40px_rgba(0,0,0,0.6)] ring-1 ring-white/10">
        <AccountDetails account={account} />
        <SignOutButton className="mt-4 rounded-2xl" />
      </div>
    </details>
  );
}

/** Client app shell: a top bar with the logo and the account menu. Everything else lives on one page, so there is no page nav. */
export function AppShell({ account, children }: { account: Account | null; children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-1 flex-col bg-background">
      <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-background/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 w-full max-w-[1180px] items-center justify-between px-4 sm:px-6 lg:px-10">
          <Link href="/home" aria-label="Daisy home" className="flex h-11 items-center rounded-xl">
            <DaisyLogo />
          </Link>
          {account && <AccountMenu account={account} />}
        </div>
      </header>
      <div className="mx-auto w-full min-w-0 max-w-[1180px] flex-1 px-4 pb-10 pt-5 sm:px-6 lg:px-10 lg:pb-12 lg:pt-8">{children}</div>
    </div>
  );
}
