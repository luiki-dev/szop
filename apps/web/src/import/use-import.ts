// Purpose: the React hooks of the import page.
// Logic: load what there is to import, send the choice, and afterwards refresh
// the cached lists and the answer about what is left to import.
// Exports: `useImportSummary` (also used by the redirect), `useImportLists`,
// `useDiscardGuestLists` and `nothingToImport` (recognizes the answer "already
// done").

import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import {
  ApiRequestError,
  discardGuestLists,
  getImportSummary,
  getLists,
  importLists,
} from "../api/client.ts";

// Asked once per start of the app and session: the answer does not change
// until Import or Discard, so nothing refetches it by itself.
export function useImportSummary(enabled: boolean) {
  return useQuery({
    queryKey: ["import"],
    queryFn: getImportSummary,
    enabled,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
  });
}

// The guest is gone: nothing to ask any more. The account's lists are written
// into the cache before the page that holds the answer goes to Lists, so Lists
// draws them at once, not a skeleton (NFR-3.4); they stay stale, so it asks
// again. A failed request leaves the cache for Lists to fill, as it asks.
async function answered(queryClient: QueryClient) {
  const lists = await getLists().catch(() => undefined);
  // `undefined` (a failed request) leaves the cache as it is.
  queryClient.setQueryData(["lists"], lists);
  queryClient.setQueryData(["import"], null);
  void queryClient.invalidateQueries({ queryKey: ["import"] });
  void queryClient.invalidateQueries({ queryKey: ["lists"] });
}

// The server has no guest for this session any more: not a failure.
export const nothingToImport = (error: Error) =>
  error instanceof ApiRequestError && error.code === "nothing_to_import";

// networkMode "always": the write is tried even when the browser thinks it is
// offline, so the failure comes back as an error to show, not a silent pause.
export function useImportLists() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      listIds,
      templateIds,
    }: {
      listIds: string[];
      templateIds: string[];
    }) => importLists(listIds, templateIds),
    // Stryker disable next-line StringLiteral: any value but "online" behaves as "always", so `""` is the same
    networkMode: "always",
    onSuccess: () => answered(queryClient),
    onError: (error: Error) => {
      if (nothingToImport(error)) return answered(queryClient);
    },
  });
}

export function useDiscardGuestLists() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: discardGuestLists,
    // Stryker disable next-line StringLiteral: any value but "online" behaves as "always", so `""` is the same
    networkMode: "always",
    onSuccess: () => answered(queryClient),
    onError: (error: Error) => {
      if (nothingToImport(error)) return answered(queryClient);
    },
  });
}
