// Purpose: the React hooks that save, remove and restore a catalog product.
// Logic: a save waits for the server's answer and writes it into the cached
// catalog, so the page shows it before the refetch. A removal shows at once
// and, when the server refuses it, puts the product back in its place and
// tells the user; a restore refused for a taken name shows the server's
// message; the saves, removal and restore of one product run one after the
// other.
// The last write to settle asks the server for the catalog.
// Exports: `useSaveProduct`, `useRemoveProduct`, `useRemoveAnyProduct`,
// `useRestoreProduct` (the catalog page's, the product form's and the add bar's
// changes; the item editor uses `useSaveProduct` too) and `findProduct` (the
// product with a name, for the duplicate checks).

import {
  MutationObserver,
  mutationOptions,
  useMutation,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import {
  sameNameKey,
  type Catalog,
  type CatalogProduct,
  type CatalogResponse,
  type CreateProduct,
  type UpdateProduct,
} from "@szop/shared";
import {
  ApiRequestError,
  createProduct,
  deleteProduct,
  updateProduct,
} from "../api/client.ts";
import { showError, showNotSaved } from "../shell/toasts.tsx";

const key = ["catalog"];

export function findProduct(
  catalog: Catalog,
  name: string,
): CatalogProduct | undefined {
  const wanted = sameNameKey(name);
  return catalog.products.find((one) => sameNameKey(one.name) === wanted);
}

// The last product write to settle, success or failure, asks the server what
// it holds: a refetch earlier would answer without the writes still on their
// way and put a removed product back or drop a saved one, as for items.
function refetchIfLast(queryClient: QueryClient) {
  if (queryClient.isMutating({ mutationKey: key }) === 1)
    void queryClient.invalidateQueries({ queryKey: key });
}

// networkMode "always": offline the write fails at once (`send`), so an error
// comes back to show, not a silent pause.
// Stryker disable next-line StringLiteral: any value but "online" behaves as "always", so `""` is the same
const networkMode = "always";

// A create (`create`) or a change (`id` and `changes`). It waits for the
// answer and never shows a toast: the form says why it was refused (name_taken,
// quota_exceeded) and an unsaved form stays open for another try.
export type SaveProduct =
  { create: CreateProduct } | { id: string; changes: UpdateProduct };

// The server's product is kept in the cache, in place when it is there and
// last when it is new. A catalog fetch in flight is cancelled first: it would
// land over the write, and one with no observer is not restarted.
function useKeep() {
  const queryClient = useQueryClient();
  return async (product: CatalogProduct) => {
    await queryClient.cancelQueries({ queryKey: key });
    queryClient.setQueryData<CatalogResponse>(
      key,
      (catalog) =>
        catalog && {
          ...catalog,
          products: catalog.products.some((one) => one.id === product.id)
            ? catalog.products.map((one) =>
                one.id === product.id ? product : one,
              )
            : [...catalog.products, product],
        },
    );
  };
}

// Saves of one product (`productId`) go one after the other, or an older answer
// could land last. A create has none.
export function useSaveProduct(productId?: string) {
  const queryClient = useQueryClient();
  const keep = useKeep();
  return useMutation({
    mutationFn: (save: SaveProduct) =>
      "create" in save
        ? createProduct(save.create)
        : updateProduct(save.id, save.changes),
    networkMode,
    mutationKey: key,
    scope:
      // Stryker disable next-line ConditionalExpression: TanStack Query takes a scope without an ID as none
      productId === undefined ? undefined : { id: productId },
    onSuccess: keep,
    onSettled: () => {
      refetchIfLast(queryClient);
    },
  });
}

// A removal and its Undo share the product's scope, as its saves do, so
// TanStack Query sends the create only after the delete is answered; sent
// beside it, the server would answer with the product still there and the
// delete would then remove it.

// Undo of a removal: a create with every field. A failure is the undo's own
// toast, since no form is open to say it.
export function useRestoreProduct(productId: string) {
  const queryClient = useQueryClient();
  const keep = useKeep();
  return useMutation({
    mutationFn: (product: CreateProduct) => createProduct(product),
    networkMode,
    mutationKey: key,
    scope: { id: productId },
    onSuccess: keep,
    onSettled: () => {
      refetchIfLast(queryClient);
    },
    // A name taken meanwhile says so with the server's message; showNotSaved
    // would blame the connection.
    onError: (error, product) => {
      if (error instanceof ApiRequestError && error.code === "name_taken")
        showError(error.message);
      else showNotSaved(product.name, error);
    },
  });
}

const removal = (queryClient: QueryClient, productId?: string) =>
  mutationOptions({
    mutationFn: (product: CatalogProduct) => deleteProduct(product.id),
    networkMode,
    mutationKey: key,
    scope:
      // Stryker disable next-line ConditionalExpression: TanStack Query takes a scope without an ID as none
      productId === undefined ? undefined : { id: productId },
    onMutate: async (product) => {
      await queryClient.cancelQueries({ queryKey: key });
      const held = queryClient.getQueryData<CatalogResponse>(key);
      const at =
        // Stryker disable next-line UnaryOperator: without a catalog there is no place to put it back to
        held?.products.findIndex((one) => one.id === product.id) ?? -1;
      queryClient.setQueryData<CatalogResponse>(
        key,
        (catalog) =>
          catalog && {
            ...catalog,
            products: catalog.products.filter((one) => one.id !== product.id),
          },
      );
      return { at };
    },
    onError: (error, product, context) => {
      queryClient.setQueryData<CatalogResponse>(
        key,
        (catalog) =>
          catalog && {
            ...catalog,
            products: catalog.products.some((one) => one.id === product.id)
              ? catalog.products
              : catalog.products.toSpliced(
                  // Stryker disable next-line OptionalChaining: onMutate always returns a context; the `?` only guards a failed onMutate
                  context && context.at >= 0
                    ? context.at
                    : catalog.products.length,
                  0,
                  product,
                ),
          },
      );
      showNotSaved(product.name, error);
    },
    // The answer may have been lost on its way: the refetch asks what the
    // server holds.
    onSettled: () => {
      refetchIfLast(queryClient);
    },
  });

export const useRemoveProduct = (productId?: string) =>
  useMutation(removal(useQueryClient(), productId));

// For a page that removes any of its products, each in its own scope.
export function useRemoveAnyProduct() {
  const queryClient = useQueryClient();
  return (product: CatalogProduct) => {
    // The options already tell the user about a failure.
    new MutationObserver(queryClient, removal(queryClient, product.id))
      .mutate(product)
      .catch(() => undefined);
  };
}
