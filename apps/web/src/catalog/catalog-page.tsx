// Purpose: the Catalog page at /catalog: the user's products, to add to, edit
// and remove.
// Logic: loads the catalog and shows it in a CatalogView; opens the product
// form from a row, the Add product buttons or an empty search; remembers the
// category last saved while the page is open; offers Undo for a removal.
// Exports: `CatalogPage`, for the routes (its own chunk).

import { Plus } from "lucide-react";
import { useEffect, useState } from "react";
import type { CatalogProduct } from "@szop/shared";
import { Button } from "@/components/ui/button.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { LoadError } from "@/components/ui/load-error.tsx";
import { BottomBar } from "../lists/list-screen.tsx";
import { desktopQuery, useMediaQuery } from "../shell/use-media-query.ts";
import { toastManager } from "../shell/toasts.tsx";
import { addProductEvent } from "./add-product-action.tsx";
import { CatalogSkeleton } from "./catalog-skeleton.tsx";
import { CatalogView } from "./catalog-view.tsx";
import { ProductForm } from "./product-form.tsx";
import { useCatalog } from "./use-catalog.ts";
import { useRestoreProduct } from "./use-products.ts";

// "Milk was removed from the catalog." with Undo for 10 seconds (PRD-1.3).
// The page renders it with the removed product's key, so a second removal
// replaces the toast; Undo creates the product again with its own ID.
function UndoRemoveProduct({ product }: { product: CatalogProduct }) {
  const { mutate } = useRestoreProduct();
  useEffect(
    () => {
      const id = toastManager.add({
        description: `${product.name} was removed from the catalog.`,
        actionProps: {
          children: "Undo",
          onClick: () => {
            mutate(product);
            toastManager.close(id);
          },
        },
      });
      return () => {
        toastManager.close(id);
      };
    },
    // Stryker disable next-line ArrayDeclaration: the page draws this with a key per removed product, so the product never changes under one toast
    [product, mutate],
  );
  return null;
}

// What the form window shows: a new product (with a name from the search) or
// one to edit.
type Open = { product?: CatalogProduct; name?: string } | null;

// The Catalog page at /catalog. The shell gives it its title.
export function CatalogPage() {
  const query = useCatalog();
  const desktop = useMediaQuery(desktopQuery);
  const [open, setOpen] = useState<Open>(null);
  const [saved, setSaved] = useState<CatalogProduct>();
  // `n` makes a second removal of the same product a new toast.
  const [removed, setRemoved] = useState<{
    product: CatalogProduct;
    n: number;
  }>();
  // The category last saved, until the page is left (PRD-1.7).
  const [lastCategory, setLastCategory] = useState<string | null>(null);
  const loaded = query.data !== undefined;

  // The header's button, on a desktop, lives in the route table.
  useEffect(() => {
    if (!loaded) return;
    const add = () => {
      setOpen({});
    };
    window.addEventListener(addProductEvent, add);
    return () => {
      window.removeEventListener(addProductEvent, add);
    };
  }, [loaded]);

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

  if (!query.data) {
    return (
      <Skeleton loading>
        <CatalogSkeleton />
      </Skeleton>
    );
  }

  return (
    <>
      <CatalogView
        catalog={query.data}
        onOpenProduct={(product) => {
          setOpen({ product });
        }}
        onAddNamed={(name) => {
          setOpen({ name });
        }}
        revealed={saved}
      />
      {!desktop && (
        <BottomBar>
          <Button
            className="w-full"
            onClick={() => {
              setOpen({});
            }}
          >
            <Plus aria-hidden="true" />
            Add product
          </Button>
        </BottomBar>
      )}
      {open && (
        <ProductForm
          {...(open.product ? { product: open.product } : {})}
          initialName={open.name ?? ""}
          initialCategoryId={lastCategory}
          onSaved={(product) => {
            setLastCategory(product.categoryId);
            setSaved(product);
          }}
          onRemoved={(product) => {
            setRemoved((previous) => ({ product, n: (previous?.n ?? 0) + 1 }));
          }}
          onOpenChange={(next) => {
            if (!next) setOpen(null);
          }}
        />
      )}
      {removed && (
        <UndoRemoveProduct key={removed.n} product={removed.product} />
      )}
    </>
  );
}
