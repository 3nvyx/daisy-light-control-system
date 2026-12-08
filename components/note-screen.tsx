import { DaisyLogo, DaisyMark } from "@/components/daisy-logo";

/** A simple centred message page with the Daisy top bar (the designer workspace placeholder). */
export function NoteScreen({
  icon,
  title,
  children,
  actions,
}: {
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-1 flex-col bg-surface">
      <header className="border-b border-border bg-background">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center px-4 sm:px-6">
          <DaisyLogo tone="onLight" />
        </div>
      </header>
      <main className="flex flex-1 items-center justify-center px-4 py-12 sm:px-6">
        <div className="flex w-full max-w-md flex-col items-center text-center">
          <div className="relative flex size-20 items-center justify-center rounded-[28px] bg-primary">
            <DaisyMark className="size-11" />
            <span className="absolute -bottom-2 -right-2 flex size-9 items-center justify-center rounded-full border-4 border-surface bg-amber-soft text-amber-foreground">
              {icon}
            </span>
          </div>
          <h1 className="mt-7 text-[24px] font-semibold tracking-[-0.01em] sm:text-[28px]">{title}</h1>
          <div className="mt-3 text-[15px] leading-relaxed text-muted-foreground">{children}</div>
          {actions && <div className="mt-8 w-full max-w-xs">{actions}</div>}
        </div>
      </main>
    </div>
  );
}
