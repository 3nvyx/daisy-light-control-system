// Shown at once while clients load. Mirrors ClientsScreen: the client list, and on wide screens the detail column.
const pulse = "animate-pulse bg-card motion-reduce:animate-none";

export default function Loading() {
  return (
    <main aria-busy="true" aria-label="Loading clients" className="grid gap-6 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] lg:gap-8">
      <div className="flex flex-col gap-3">
        <div className={`h-9 w-32 rounded-full ${pulse}`} />
        <div className={`h-11 w-full rounded-full ${pulse}`} />
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className={`h-16 rounded-2xl ${pulse}`} />
        ))}
      </div>
      <div className="hidden flex-col gap-4 lg:flex">
        <div className={`h-20 rounded-[24px] ${pulse}`} />
        <div className={`h-64 rounded-[24px] ${pulse}`} />
        <div className={`h-48 rounded-[24px] ${pulse}`} />
      </div>
    </main>
  );
}
