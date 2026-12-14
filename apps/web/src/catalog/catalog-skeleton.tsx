// Purpose: the placeholder of the catalog while it loads.
// Logic: none.
// Exports: `CatalogSkeleton`, for the routes (in the entry chunk, so the
// catalog's own chunk can load behind it), the catalog page and the catalog
// browser.

export function CatalogSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-3">
      {[0, 1, 2, 3, 4].map((card) => (
        <div
          key={card}
          data-testid="skeleton-card"
          className="h-14 rounded-surface bg-card motion-safe:animate-pulse"
        />
      ))}
    </div>
  );
}
