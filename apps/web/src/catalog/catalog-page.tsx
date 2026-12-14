// Purpose: the Catalog page at /catalog: the default catalog, to read only.
// Logic: loads the catalog and shows it in a CatalogView; the loading state
// and a failed load.
// Exports: `CatalogPage`, for the routes (its own chunk).

import { Skeleton } from "@/components/ui/skeleton.tsx";
import { LoadError } from "@/components/ui/load-error.tsx";
import { CatalogSkeleton } from "./catalog-skeleton.tsx";
import { CatalogView } from "./catalog-view.tsx";
import { useCatalog } from "./use-catalog.ts";

// The Catalog page at /catalog: Szop's default catalog, read-only. The shell
// gives it its title.
export function CatalogPage() {
  const query = useCatalog();

  // A failed refetch keeps the catalog on screen: the card is for one never loaded.
  if (query.isError && !query.data) {
    return (
      <LoadError
        title="The catalog could not be loaded."
        message={query.error.message}
        onRetry={() => {
          void query.refetch();
        }}
      />
    );
  }

  return query.data ? (
    <CatalogView catalog={query.data} />
  ) : (
    <Skeleton loading>
      <CatalogSkeleton />
    </Skeleton>
  );
}
