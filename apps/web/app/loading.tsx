/** Shown instantly while a server-rendered page streams in. */
export default function Loading() {
  return (
    <div className="mx-auto min-h-screen max-w-md bg-paper" aria-busy="true" aria-label="Loading">
      <div className="h-44 animate-pulse bg-line/70" />
      <div className="space-y-4 p-4">
        {Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-28 animate-pulse rounded-2xl bg-line/60" />)}
      </div>
    </div>
  );
}
