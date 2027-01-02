// Purpose: the placeholder of a list's cards while the list loads.
// Logic: none.
// Exports: `ItemCardsSkeleton`, for the routes and the list page.

// The list's placeholder: its own file, so the shell's first-load frame can
// draw it without the list's chunk (items, haul, edit sheet).
export function ItemCardsSkeleton() {
  return (
    <div aria-busy="true" className="mt-4 flex flex-col gap-3">
      {[0, 1, 2].map((card) => (
        <div
          key={card}
          data-testid="skeleton-card"
          className="h-28 overflow-hidden rounded-surface bg-card motion-safe:animate-pulse"
        >
          <div className="h-11 bg-band" />
        </div>
      ))}
    </div>
  );
}
