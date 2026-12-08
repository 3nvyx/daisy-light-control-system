// Shown at once while the designer's scenes load. Mirrors SceneList: title row, filter and search, then a tile grid.
const pulse = "animate-pulse bg-card motion-reduce:animate-none";

export default function Loading() {
  return (
    <main aria-busy="true" aria-label="Loading scenes" className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-3">
        <div className={`h-9 w-32 rounded-full ${pulse}`} />
        <div className={`h-11 w-36 rounded-full ${pulse}`} />
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:justify-between">
        <div className={`h-11 w-full rounded-full sm:w-72 ${pulse}`} />
        <div className={`h-11 w-full rounded-full sm:w-64 ${pulse}`} />
      </div>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <li key={i} className={`h-[17rem] rounded-[24px] ${pulse}`} />
        ))}
      </ul>
    </main>
  );
}
