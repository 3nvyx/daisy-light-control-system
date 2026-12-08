// Shown at once when a scene card is tapped, while the scene loads. It also lets Next prefetch this
// shell for the dynamic route, so the tap feels instant. Mirrors the SceneDetail layout.
export default function Loading() {
  return (
    <main aria-busy="true" aria-label="Loading scene" className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_340px] xl:gap-10">
      <div className="flex min-w-0 flex-col gap-5">
        <div className="-mx-4 -mt-4 h-[290px] animate-pulse rounded-b-[32px] bg-card sm:-mx-6 sm:h-[300px] lg:mx-0 lg:mt-0 lg:h-[280px] lg:rounded-[32px] motion-reduce:animate-none" />
        <div className="h-5 w-2/3 animate-pulse rounded-full bg-card motion-reduce:animate-none" />
        <div className="h-[260px] animate-pulse rounded-[28px] bg-card motion-reduce:animate-none" />
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="h-14 flex-1 animate-pulse rounded-2xl bg-card motion-reduce:animate-none" />
          <div className="h-14 flex-1 animate-pulse rounded-2xl bg-card motion-reduce:animate-none" />
        </div>
      </div>
      <div className="hidden h-[320px] animate-pulse rounded-[28px] bg-card xl:block motion-reduce:animate-none" />
    </main>
  );
}
