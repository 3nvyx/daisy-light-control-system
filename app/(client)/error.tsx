"use client";

export default function ClientError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="flex flex-col gap-4 py-4">
      <h1 className="text-[26px] font-bold tracking-[-0.02em]">Something went wrong</h1>
      <p className="text-[15px] text-muted-foreground">
        {error.message.includes("DATABASE_URL")
          ? "The scene database isn't configured on this deployment (DATABASE_URL is missing)."
          : "Daisy couldn't load your scenes. Please try again."}
      </p>
      <button
        type="button"
        onClick={reset}
        className="flex h-12 items-center justify-center self-start rounded-2xl bg-cta px-6 text-[15px] font-bold text-cta-foreground hover:bg-white"
      >
        Try again
      </button>
    </main>
  );
}
