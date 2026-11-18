export default function AdminCelebrationsLoading() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-4 w-44 rounded bg-muted/60" />
          <div className="h-8 w-80 rounded bg-muted/70" />
        </div>
        <div className="flex gap-2">
          <div className="h-9 w-28 rounded-lg bg-muted/60" />
          <div className="h-9 w-36 rounded-lg bg-muted/60" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div key={idx} className="h-20 rounded-xl border border-border bg-card p-3.5" />
        ))}
      </div>
      <div className="h-14 rounded-xl border border-border bg-card" />
      <div className="space-y-2 rounded-xl border border-border bg-card p-4">
        {Array.from({ length: 8 }).map((_, idx) => (
          <div key={idx} className="h-11 rounded bg-muted/50" />
        ))}
      </div>
    </div>
  );
}
