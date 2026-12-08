// Shown at once while the home scenes load. Mirrors the HomeScreen layout: the Scenes row, then a tile grid.
export default function Loading() {
  return (
    <main aria-busy="true" aria-label="Loading scenes" className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-3">
        <div className="h-7 w-28 animate-pulse rounded-full bg-card motion-reduce:animate-none" />
        <div className="h-9 w-44 animate-pulse rounded-full bg-card motion-reduce:animate-none" />
      </div>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <li key={i} className="aspect-[4/5] animate-pulse rounded-[24px] bg-card sm:aspect-[4/3] motion-reduce:animate-none" />
        ))}
      </ul>
    </main>
  );
}
