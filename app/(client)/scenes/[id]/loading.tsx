// Shown at once when a scene card is tapped, while the scene loads. It also lets Next prefetch this
// shell for the dynamic route, so the tap feels instant. Mirrors the SceneDetail layout.
export default function Loading() {
  return (
    <main aria-busy="true" aria-label="Loading scene" className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <div className="-mx-4 -mt-5 h-[290px] animate-pulse rounded-b-[32px] bg-card sm:-mx-6 sm:h-[300px] lg:mx-0 lg:mt-0 lg:rounded-[32px] motion-reduce:animate-none" />
      <div className="h-[260px] animate-pulse rounded-[28px] bg-card motion-reduce:animate-none" />
    </main>
  );
}
