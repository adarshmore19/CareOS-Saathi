export default function GlobalLoading() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading CareOS Saathi workspace"
      className="space-y-6"
    >
      <div className="h-10 w-64 animate-pulse rounded-lg bg-muted" />
      <div className="h-44 animate-pulse rounded-xl bg-muted" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="h-40 animate-pulse rounded-xl bg-muted" />
        <div className="h-40 animate-pulse rounded-xl bg-muted" />
        <div className="h-40 animate-pulse rounded-xl bg-muted" />
      </div>
    </div>
  );
}
