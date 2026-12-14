// Purpose: the React hooks that save, remove and restore a catalog product.
// Logic: a save waits for the server's answer and writes it into the cached
// catalog, so the page shows it before the refetch. A removal shows at once
// and, when the server refuses it, puts the product back in its place and
// tells the user. Every change asks the server for the catalog afterwards.
// Exports: `useSaveProduct`, `useRemoveProduct`, `useRestoreProduct` (the
// catalog page's and the product form's changes) and `findProduct` (the
// product with a name, for the duplicate checks).

import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  sameNameKey,
  type Catalog,
  type CatalogProduct,
  type CatalogResponse,
  type CreateProduct,
  type UpdateProduct,
} from "@szop/shared";
import { createProduct, deleteProduct, updateProduct } from "../api/client.ts";
import { showNotSaved } from "../shell/toasts.tsx";

const key = ["catalog"];

export function findProduct(
  catalog: Catalog,
  name: string,
): CatalogProduct | undefined {
  const wanted = sameNameKey(name);
  return catalog.products.find((one) => sameNameKey(one.name) === wanted);
}

// networkMode "always": the write is tried even when the browser thinks it is
// offline, so the failure comes back as an error to show, not a silent pause.
// Stryker disable next-line StringLiteral: any value but "online" behaves as "always", so `""` is the same
const networkMode = "always";

// A create (`create`) or a change (`id` and `changes`). It waits for the
// answer and never shows a toast: the form says why it was refused (name_taken,
// quota_exceeded) and an unsaved form stays open for another try.
export type SaveProduct =
  { create: CreateProduct } | { id: string; changes: UpdateProduct };

// The server's product is kept in the cache, in place when it is there and
// last when it is new, and the catalog is asked for in the background.
function useKeep() {
  const queryClient = useQueryClient();
  return (product: CatalogProduct) => {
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
    void queryClient.invalidateQueries({ queryKey: key, exact: true });
  };
}

export function useSaveProduct() {
  const keep = useKeep();
  return useMutation({
    mutationFn: (save: SaveProduct) =>
      "create" in save
        ? createProduct(save.create)
        : updateProduct(save.id, save.changes),
    networkMode,
    onSuccess: keep,
  });
}

// Undo of a removal: a create with every field. A failure is the undo's own
// toast, since no form is open to say it.
export function useRestoreProduct() {
  const keep = useKeep();
  return useMutation({
    mutationFn: (product: CreateProduct) => createProduct(product),
    networkMode,
    onSuccess: keep,
    onError: (error, product) => {
      showNotSaved(product.name, error);
    },
  });
}

export function useRemoveProduct() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (product: CatalogProduct) => deleteProduct(product.id),
    networkMode,
    onMutate: async (product) => {
      await queryClient.cancelQueries({ queryKey: key });
      const at =
        queryClient
          .getQueryData<CatalogResponse>(key)
          ?.products.findIndex((one) => one.id === product.id) ?? -1;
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
      void queryClient.invalidateQueries({ queryKey: key, exact: true });
    },
  });
}
