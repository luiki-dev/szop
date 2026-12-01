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

// The guest is gone: nothing to ask any more. The page that holds the answer
// goes to Lists, which asks for its lists afresh (they are stale at once).
function answered(queryClient: QueryClient) {
  queryClient.setQueryData(["import"], null);
  // Stryker disable next-line ArrayDeclaration: an empty key invalidates every query, the import one too, and nothing here tells the others apart
  // Stryker disable next-line ObjectLiteral: no filter invalidates every query, the import one too, and nothing here tells the others apart
  void queryClient.invalidateQueries({ queryKey: ["import"] });
}

// The server has no guest for this session any more: not a failure.
export const nothingToImport = (error: Error) =>
  error instanceof ApiRequestError && error.code === "nothing_to_import";

// networkMode "always": the write is tried even when the browser thinks it is
// offline, so the failure comes back as an error to show, not a silent pause.
export function useImportLists() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: importLists,
    // Stryker disable next-line StringLiteral: any value but "online" behaves as "always", so `""` is the same
    networkMode: "always",
    onSuccess: () => {
      answered(queryClient);
    },
    onError: (error: Error) => {
      if (nothingToImport(error)) answered(queryClient);
    },
  });
}

export function useDiscardGuestLists() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: discardGuestLists,
    // Stryker disable next-line StringLiteral: any value but "online" behaves as "always", so `""` is the same
    networkMode: "always",
    onSuccess: () => {
      answered(queryClient);
    },
    onError: (error: Error) => {
      if (nothingToImport(error)) answered(queryClient);
    },
  });
}
