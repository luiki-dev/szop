// Purpose: the React hooks that save, order and remove catalog categories and
// count the items in one.
// Logic: a save waits for the server's answer and writes it into the cached
// catalog, and shows no toast: the form says why it was refused. A reorder
// shows at once and, when it fails, puts back the last order the server is
// known to hold (pass-on.ts) and tells the user; a stale order also asks the
// server for the catalog. A removal writes the cache only when the server
// answers, and tells the user when it refuses. All category writes share one
// scope, so they reach the server one after another. The last write to settle
// asks the server for the catalog.
// Exports: `useSaveCategory`, `useReorderCategories`, `useRemoveCategory` and
// `useCategoryUsage` (the category mode's, the category form's and the delete
// dialog's); `orderKey`, the key of a level's orders, for the drag handles.

import { t } from "@lingui/core/macro";
import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import {
  subtreeOf,
  type CatalogCategory,
  type CatalogResponse,
  type CreateCategory,
  type UpdateCategory,
} from "@szop/shared";
import {
  ApiRequestError,
  createCategory,
  deleteCategory,
  getCategoryUsage,
  orderCategories,
  updateCategory,
} from "../api/client.ts";
import { passOnEach } from "../lib/pass-on.ts";
import { showError, showFailed, showNotSaved } from "../shell/toasts.tsx";

const key = ["catalog"];
const scope = { id: "categories" };

// Same rule as for products: a refetch earlier than the last write would
// answer without the writes still on their way.
function refetchIfLast(queryClient: QueryClient) {
  if (queryClient.isMutating({ mutationKey: key }) === 1)
    void queryClient.invalidateQueries({ queryKey: key, exact: true });
}

// Stryker disable next-line StringLiteral: any value but "online" behaves as "always", so `""` is the same
const networkMode = "always";

function writeCategories(
  queryClient: QueryClient,
  change: (categories: CatalogCategory[]) => CatalogCategory[],
) {
  queryClient.setQueryData<CatalogResponse>(
    key,
    (catalog) =>
      catalog && { ...catalog, categories: change(catalog.categories) },
  );
}

// A create (`create`) or a change, a rename or a move (`id` and `changes`).
export type SaveCategory =
  { create: CreateCategory } | { id: string; changes: UpdateCategory };

export function useSaveCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (save: SaveCategory) =>
      "create" in save
        ? createCategory(save.create)
        : updateCategory(save.id, save.changes),
    networkMode,
    mutationKey: key,
    scope,
    onSuccess: async (category) => {
      await queryClient.cancelQueries({ queryKey: key });
      writeCategories(queryClient, (categories) =>
        categories.some((one) => one.id === category.id)
          ? categories.map((one) => (one.id === category.id ? category : one))
          : [...categories, category],
      );
    },
    onSettled: () => {
      refetchIfLast(queryClient);
    },
  });
}

// Under the catalog's key, so the last-write rule still counts the orders.
export const orderKey = (parentId: string | null) => [
  ...key,
  "order",
  parentId,
];

// `ids`: the level's categories in their new order.
export function useReorderCategories(parentId: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) => orderCategories({ parentId, ids }),
    networkMode,
    mutationKey: orderKey(parentId),
    scope,
    onMutate: async (ids) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = new Map<string, number>();
      writeCategories(queryClient, (categories) =>
        categories.map((one) => {
          const at = ids.indexOf(one.id);
          if (at < 0) return one;
          previous.set(one.id, one.position);
          return { ...one, position: at };
        }),
      );
      return { previous };
    },
    onError: (error, _ids, context) => {
      writeCategories(queryClient, (categories) =>
        categories.map((one) => {
          // Stryker disable next-line OptionalChaining: onMutate always returns a context; the `?` only guards a failed onMutate
          const position = context?.previous.get(one.id);
          return position === undefined ? one : { ...one, position };
        }),
      );
      // Stryker disable next-line ConditionalExpression: onMutate always returns a context; the check only guards a failed onMutate
      if (context) passOnEach(queryClient, scope.id, context.previous);
      if (error instanceof ApiRequestError && error.code === "order_stale")
        showError(error.message);
      else showFailed(t`The order wasn't saved.`, error);
    },
    // order_stale needs the server's tree, and a lost answer is settled by it.
    onSettled: () => {
      refetchIfLast(queryClient);
    },
  });
}

// The category and its subcategories leave the cache with the answer: the
// dialog that asks stays on screen until then. Products and items lose the
// category on the server, and the refetch brings that.
export function useRemoveCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteCategory(id),
    networkMode,
    mutationKey: key,
    scope,
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: key });
    },
    onSuccess: (_result, id) => {
      void queryClient.invalidateQueries({ queryKey: ["lists"] });
      writeCategories(queryClient, (categories) => {
        const gone = subtreeOf(id, categories);
        return categories.filter((one) => !gone.has(one.id));
      });
    },
    onError: (error, id) => {
      const name =
        queryClient
          .getQueryData<CatalogResponse>(key)
          ?.categories.find((one) => one.id === id)?.name ?? t`The category`;
      showNotSaved(name, error);
    },
    onSettled: () => {
      refetchIfLast(queryClient);
    },
  });
}

// The count of the user's list items in the category and below; the delete
// dialog asks when it opens. Never kept: a count from before is wrong.
export function useCategoryUsage(id: string) {
  return useQuery({
    queryKey: ["category-usage", id],
    queryFn: () => getCategoryUsage(id),
    gcTime: 0,
    retry: false,
  });
}
