// Placeholder while a scene loads: header, then the editor's columns (lights, groups and details, light panel).
const pulse = "animate-pulse bg-card motion-reduce:animate-none";

export function EditorSkeleton({ label }: { label: string }) {
  return (
    <main aria-busy="true" aria-label={label} className="mx-auto flex w-full max-w-[1400px] flex-col gap-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className={`h-11 w-56 rounded-full ${pulse}`} />
        <div className="flex flex-wrap gap-2">
          <div className={`h-11 w-44 rounded-full ${pulse}`} />
          <div className={`h-11 w-24 rounded-full ${pulse}`} />
          <div className={`h-11 w-24 rounded-full ${pulse}`} />
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.15fr)_minmax(0,1fr)]">
        <div className={`h-[26rem] rounded-[24px] ${pulse}`} />
        <div className="hidden flex-col gap-4 md:col-span-2 md:flex lg:col-span-1">
          <div className={`h-60 rounded-[24px] ${pulse}`} />
          <div className={`h-56 rounded-[24px] ${pulse}`} />
        </div>
        <div className={`h-[30rem] rounded-[24px] md:col-start-2 md:row-start-1 lg:col-start-3 ${pulse}`} />
      </div>
    </main>
  );
}
