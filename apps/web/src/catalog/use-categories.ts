// Purpose: the React hooks that save, order and remove catalog categories and
// count the items in one.
// Logic: a save waits for the server's answer and writes it into the cached
// catalog, and shows no toast: the form says why it was refused. A reorder and
// a removal show at once and, when the server refuses, put the old state back
// and tell the user; a stale order also asks the server for the catalog. All
// category writes share one scope, so they reach the server one after
// another. The last write to settle asks the server for the catalog.
// Exports: `useSaveCategory`, `useReorderCategories`, `useRemoveCategory` and
// `useCategoryUsage` (the category mode's, the category form's and the delete
// dialog's).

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
import { showError, showNotSaved } from "../shell/toasts.tsx";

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

// `ids`: the level's categories in their new order.
export function useReorderCategories(parentId: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) => orderCategories({ parentId, ids }),
    networkMode,
    mutationKey: key,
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
          const position = context?.previous.get(one.id);
          return position === undefined ? one : { ...one, position };
        }),
      );
      if (error instanceof ApiRequestError && error.code === "order_stale")
        showError(error.message);
      else showNotSaved("The order", error);
    },
    // order_stale needs the server's tree, and a lost answer is settled by it.
    onSettled: () => {
      refetchIfLast(queryClient);
    },
  });
}

// The category, with its subcategories, goes at once; products and items
// lose it on the server, and the refetch brings that.
export function useRemoveCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteCategory(id),
    networkMode,
    mutationKey: key,
    scope,
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: key });
      const all =
        queryClient.getQueryData<CatalogResponse>(key)?.categories ?? [];
      const gone = subtreeOf(id, all);
      writeCategories(queryClient, (categories) =>
        categories.filter((one) => !gone.has(one.id)),
      );
      return { removed: all.filter((one) => gone.has(one.id)) };
    },
    onError: (error, id, context) => {
      writeCategories(queryClient, (categories) => [
        ...categories,
        ...(context?.removed ?? []).filter(
          (one) => !categories.some((now) => now.id === one.id),
        ),
      ]);
      showNotSaved(
        context?.removed.find((one) => one.id === id)?.name ?? "The category",
        error,
      );
    },
    // The server nulls the category on the items too.
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["lists"] });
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
