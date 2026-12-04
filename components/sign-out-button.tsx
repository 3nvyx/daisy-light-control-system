"use client";

import { LogOut } from "lucide-react";
import { signOutAction } from "@/app/login-actions";
import { cn } from "@/lib/utils";

/** Signs out and forgets this browser's demo state (current scene and simulated lights). */
export function SignOutButton({ className }: { className?: string }) {
  return (
    <form
      action={async () => {
        try {
          localStorage.removeItem("daisy.currentScene");
          localStorage.removeItem("daisy.simulatedBridge");
        } catch {}
        await signOutAction();
        // A full load, not a client navigation, so the cached bridge controller and scene store start fresh.
        window.location.replace("/");
      }}
    >
      <button
        className={cn(
          "flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-border bg-background px-4 text-sm font-medium hover:bg-muted",
          className,
        )}
      >
        <LogOut className="size-4" /> Sign out
      </button>
    </form>
  );
}
