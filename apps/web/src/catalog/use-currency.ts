// Purpose: the React hooks that read and save the currency prices are shown in.
// Logic: the currency is part of the cached catalog; until the catalog is there
// it is the default one. A save shows at once and, when it fails, puts back the
// last currency the server is known to hold (pass-on.ts) and tells the user.
// Saves reach the server one after another, so the later choice wins, and the
// last one to settle asks the server for the catalog. With no catalog in the
// cache nothing is written there.
// Exports: `useCurrency`, for the pages that show prices; `useSaveCurrency`,
// for the Prices card on the settings page.

import { t } from "@lingui/core/macro";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  defaultCurrency,
  type CatalogResponse,
  type CurrencyCode,
} from "@szop/shared";
import { updateWorkspace } from "../api/client.ts";
import { passOn } from "../lib/pass-on.ts";
import { showFailed } from "../shell/toasts.tsx";
import { useCatalog } from "./use-catalog.ts";

const key = ["catalog"];
const scope = "currency";

export function useCurrency(): CurrencyCode {
  return useCatalog().data?.currency ?? defaultCurrency;
}

export function useSaveCurrency() {
  const queryClient = useQueryClient();
  const write = (currency: CurrencyCode) => {
    queryClient.setQueryData<CatalogResponse>(
      key,
      (catalog) => catalog && { ...catalog, currency },
    );
  };
  return useMutation({
    mutationFn: (currency: CurrencyCode) => updateWorkspace({ currency }),
    // Stryker disable next-line StringLiteral: any value but "online" behaves as "always", so `""` is the same
    networkMode: "always",
    mutationKey: key,
    scope: { id: scope },
    onMutate: async (currency) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<CatalogResponse>(key)?.currency;
      write(currency);
      return { previous };
    },
    onError: (error, currency, context) => {
      // A later choice already on the screen stays.
      const shown = queryClient.getQueryData<CatalogResponse>(key)?.currency;
      // Stryker disable next-line OptionalChaining: onMutate always returns a context; the `?` only guards a failed onMutate
      if (shown === currency && context?.previous) write(context.previous);
      // Stryker disable next-line OptionalChaining: as above
      passOn(queryClient, scope, context?.previous);
      showFailed(t`The currency wasn't saved.`, error);
    },
    onSettled: () => {
      // A refetch earlier than the last write would answer without the writes
      // still on their way.
      if (queryClient.isMutating({ mutationKey: key }) === 1)
        void queryClient.invalidateQueries({ queryKey: key });
    },
  });
}
