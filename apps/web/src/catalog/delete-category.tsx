// Purpose: asks before a category is deleted, and says what goes with it.
// Logic: counts the subcategories and the catalog products below the
// category once, when the dialog opens, and the items on the user's lists
// from the usage address (a placeholder while it loads; a failure offers Try
// again). Delete waits for that count and is off offline. A
// clause whose count is 0 is left out. While the delete is on its way the
// dialog cannot be closed. It closes when the server answers; a refusal
// keeps it open with Delete back, and the hook tells the user. Without a live
// opener the focus goes to the page's main.
// Exports: `DeleteCategoryDialog`, for the catalog page's category mode.

import { useRef, useState } from "react";
import {
  subtreeOf,
  type CatalogCategory,
  type CatalogResponse,
} from "@szop/shared";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog.tsx";
import { ActionRow } from "@/components/ui/action-row.tsx";
import { Button } from "@/components/ui/button.tsx";
import { FormError } from "@/components/ui/form-error.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { useOnline } from "../shell/use-online.ts";
import { pluralize } from "./tree.ts";
import { useCategoryUsage, useRemoveCategory } from "./use-categories.ts";

// The subcategories and catalog products below `id`, itself left out.
function countBelow(catalog: CatalogResponse, id: string) {
  const ids = subtreeOf(id, catalog.categories);
  return {
    subcategories: ids.size - 1,
    products: catalog.products.filter(
      (product) => product.categoryId !== null && ids.has(product.categoryId),
    ).length,
  };
}

// What the delete takes with it, in words; the clauses of a count of 0 are
// left out.
function consequences(
  { subcategories, products }: { subcategories: number; products: number },
  items: number,
) {
  const parts: string[] = [];
  if (subcategories > 0)
    parts.push(
      subcategories === 1
        ? "Its 1 subcategory goes with it."
        : `Its ${String(subcategories)} subcategories go with it.`,
    );
  const onLists = pluralize(items, "item", "items");
  if (products > 0 && items > 0)
    parts.push(
      `${pluralize(products, "catalog product", "catalog products")} and ${onLists} on your lists will have no category.`,
    );
  else if (products > 0)
    parts.push(
      `${pluralize(products, "catalog product", "catalog products")} will have no category.`,
    );
  else if (items > 0)
    parts.push(`${onLists} on your lists will have no category.`);
  parts.push("This can't be undone.");
  return parts.join(" ");
}

export function DeleteCategoryDialog({
  category,
  catalog,
  opener,
  onOpenChange,
}: {
  category: CatalogCategory;
  catalog: CatalogResponse;
  // The ⋮ button that opened the dialog, where the focus goes back to.
  opener: HTMLElement | null;
  onOpenChange: (open: boolean) => void;
}) {
  const [counts] = useState(() => countBelow(catalog, category.id));
  const usage = useCategoryUsage(category.id);
  const remove = useRemoveCategory();
  const online = useOnline();
  const cancel = useRef<HTMLButtonElement>(null);

  return (
    <AlertDialog open busy={remove.isPending} onOpenChange={onOpenChange}>
      <AlertDialogContent
        initialFocus={cancel}
        finalFocus={() => {
          const target = opener?.isConnected
            ? opener
            : document.querySelector<HTMLElement>("main");
          target?.focus();
          return false;
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{`Delete category "${category.name}"?`}</AlertDialogTitle>
          {usage.data === undefined ? (
            <Skeleton loading={usage.isPending}>
              <span
                aria-hidden="true"
                className="block h-4 w-3/4 rounded-inner bg-hover motion-safe:animate-pulse"
              />
            </Skeleton>
          ) : (
            <AlertDialogDescription>
              {consequences(counts, usage.data)}
            </AlertDialogDescription>
          )}
        </AlertDialogHeader>
        {usage.isError ? (
          <>
            <FormError>Couldn't count the items on your lists.</FormError>
            <Button
              variant="outline"
              onClick={() => {
                void usage.refetch();
              }}
            >
              Try again
            </Button>
          </>
        ) : null}
        <ActionRow
          cancel={
            <AlertDialogCancel ref={cancel} disabled={remove.isPending}>
              Cancel
            </AlertDialogCancel>
          }
          primary={
            <Button
              variant="destructive"
              busy={remove.isPending}
              disabled={usage.data === undefined || !online}
              onClick={() => {
                remove.mutate(category.id, {
                  onSuccess: () => {
                    onOpenChange(false);
                  },
                });
              }}
            >
              Delete
            </Button>
          }
        />
      </AlertDialogContent>
    </AlertDialog>
  );
}
