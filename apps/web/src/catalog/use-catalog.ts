// Purpose: the React hook that loads the catalog.
// Logic: fetches it, and fetches it again on a mount when the answer is more
// than a minute old; the old answer shows meanwhile. The list page and the
// catalog browser turn it off for a shopper, who has no use for the user's own.
// Exports: `useCatalog`, used by the catalog page, the list and template
// pages, the catalog browser, the product form, the Prices card and
// use-currency.ts.

import { useQuery } from "@tanstack/react-query";
import { getCatalog } from "../api/client.ts";

// Another device, or a product's change, may have changed it: fresh for a
// minute. Product changes write the cache at once. No retries: the error
// card's "Try again" is the retry.
export function useCatalog(enabled = true) {
  return useQuery({
    enabled,
    queryKey: ["catalog"],
    queryFn: getCatalog,
    staleTime: 60_000,
    retry: false,
  });
}
