import { cn } from "@/lib/utils";

export function DaisyMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn("size-7", className)}>
      {Array.from({ length: 8 }, (_, i) => (
        <ellipse key={i} cx="16" cy="7.5" rx="4.2" ry="7" fill="#fff" transform={`rotate(${i * 45} 16 16)`} />
      ))}
      <circle cx="16" cy="16" r="5" fill="#f59e0b" />
    </svg>
  );
}

/** `onDark`: white wordmark for dark backgrounds. `onLight`: the mark sits on a dark tile. */
export function DaisyLogo({ className, tone = "onDark" }: { className?: string; tone?: "onDark" | "onLight" }) {
  return (
    <div className={cn("flex items-center gap-2 text-[17px] font-semibold", tone === "onDark" ? "text-white" : "text-foreground", className)}>
      {tone === "onDark" ? (
        <DaisyMark />
      ) : (
        <span className="flex size-8 items-center justify-center rounded-[10px] bg-primary">
          <DaisyMark className="size-6" />
        </span>
      )}
      Daisy
    </div>
  );
}
