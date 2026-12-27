export default function DashboardLoading() {
  return (
    <div role="status" className="animate-pulse space-y-8">
      <span className="sr-only">Projekte laden</span>
      <div className="h-10 w-48 rounded-lg bg-secondary" />
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="aspect-[4/3] rounded-xl bg-secondary" />
        ))}
      </div>
    </div>
  );
}
