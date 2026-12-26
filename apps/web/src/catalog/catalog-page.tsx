// Purpose: the Catalog page at /catalog: the user's products, to add to, edit
// and remove.
// Logic: loads the catalog and shows it in a CatalogView; opens the product
// form from a row, the Add product buttons or an empty search; remembers the
// category last saved while the page is open; offers Undo for a removal. On a
// desktop its Add product button is drawn in the shell's header, once the
// catalog is loaded. Edit categories (disabled offline) switches the page
// into the category mode, plain state: the title row says "Editing categories"
// and holds Done, and Add category takes the place of Add product. The focus
// moves to Done on entering and back to Edit categories on leaving (to the
// heading when it is disabled, offline). Add category, and Edit and Add
// subcategory in a row's menu, open the category form; the category saved is
// opened to and shaded. Delete in a row's menu, or in the form when editing,
// opens the delete dialog. By the keyboard a product's row removes it as the
// form does.
// Exports: `CatalogPage`, for the routes (its own chunk).

import { Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { t } from "@lingui/core/macro";
import { createPortal } from "react-dom";
import type { CatalogCategory, CatalogProduct } from "@szop/shared";
import { Button } from "@/components/ui/button.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { LoadError } from "@/components/ui/load-error.tsx";
import { BottomBar } from "../lists/list-screen.tsx";
import { useRowActions } from "../keyboard/row-actions.tsx";
import { desktopQuery, useMediaQuery } from "../shell/use-media-query.ts";
import { useHeaderMode, useHeaderSlot } from "../shell/header-slot.ts";
import { useOnline } from "../shell/use-online.ts";
import { toastManager } from "../shell/toasts.tsx";
import { CatalogSkeleton } from "./catalog-skeleton.tsx";
import { CatalogView } from "./catalog-view.tsx";
import { CategoryForm } from "./category-form.tsx";
import { DeleteCategoryDialog } from "./delete-category.tsx";
import { ProductForm } from "./product-form.tsx";
import { useCatalog } from "./use-catalog.ts";
import { useRemoveProduct, useRestoreProduct } from "./use-products.ts";

// "Milk was removed from the catalog." with Undo for 10 seconds (PRD-1.3).
// The page renders it with the removed product's key, so a second removal
// replaces the toast; Undo creates the product again with its own ID.
function UndoRemoveProduct({ product }: { product: CatalogProduct }) {
  const { mutate } = useRestoreProduct(product.id);
  useEffect(
    () => {
      const id = toastManager.add({
        description: t`${{ name: product.name }} was removed from the catalog.`,
        actionProps: {
          children: t`Undo`,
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

function AddProductButton({
  onOpen,
  className,
}: {
  onOpen: (opener: HTMLElement, keyboard: boolean) => void;
  className?: string;
}) {
  const online = useOnline();
  return (
    <Button
      {...(className ? { className } : {})}
      disabled={!online}
      data-shortcut="create"
      onClick={(event) => {
        onOpen(event.currentTarget, event.detail === 0);
      }}
    >
      <Plus aria-hidden="true" />
      {t`Add product`}
    </Button>
  );
}

function AddCategoryButton({
  className,
  disabled,
  onOpen,
}: {
  className?: string;
  disabled: boolean;
  onOpen: (opener: HTMLElement) => void;
}) {
  return (
    <Button
      {...(className ? { className } : {})}
      disabled={disabled}
      data-shortcut="create"
      onClick={(event) => {
        onOpen(event.currentTarget);
      }}
    >
      <Plus aria-hidden="true" />
      {t`Add category`}
    </Button>
  );
}

// What the form window shows: a new product (with a name from the search) or
// one to edit.
// `opener` is the button or row pressed, where the focus returns to.
type Open = {
  product?: CatalogProduct;
  name?: string;
  opener: HTMLElement | null;
  // Opened from the keyboard (a click with no pointer, detail 0).
  keyboard: boolean;
} | null;

// The Catalog page at /catalog. The shell gives it its title.
export function CatalogPage() {
  const query = useCatalog();
  const desktop = useMediaQuery(desktopQuery);
  const slot = useHeaderSlot();
  const [open, setOpen] = useState<Open>(null);
  const [saved, setSaved] = useState<CatalogProduct>();
  // `n` makes a second removal of the same product a new toast.
  const [removed, setRemoved] = useState<{
    product: CatalogProduct;
    n: number;
  }>();
  // The category last saved, until the page is left (PRD-1.7).
  const [lastCategory, setLastCategory] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  // The category form: a category to edit, or the parent of a new one.
  const [categoryForm, setCategoryForm] = useState<{
    category?: CatalogCategory;
    parentId?: string;
    opener: HTMLElement | null;
  } | null>(null);
  const [savedCategory, setSavedCategory] = useState<CatalogCategory>();
  // The category whose delete is confirmed, with the ⋮ that opened the dialog.
  const [deleting, setDeleting] = useState<{
    category: CatalogCategory;
    opener: HTMLElement | null;
  } | null>(null);
  useHeaderMode(editing ? t`Editing categories` : null);
  // The button the focus goes to once the mode changes: the one that was
  // pressed is gone.
  const pendingFocus = useRef<"done" | "edit" | null>(null);
  const focusWhenPending =
    (which: "done" | "edit") => (element: HTMLElement | null) => {
      if (element && pendingFocus.current === which) {
        pendingFocus.current = null;
        // A disabled button takes no focus: the page's heading does.
        (element.hasAttribute("disabled")
          ? document.querySelector<HTMLElement>("h1")
          : element
        )?.focus();
      }
    };
  const online = useOnline();
  const remove = useRemoveProduct();
  const onRemoved = (product: CatalogProduct) => {
    setRemoved((previous) => ({ product, n: (previous?.n ?? 0) + 1 }));
  };
  // The categories' rows say their own.
  useRowActions((rowId) => {
    const product = query.data?.products.find((one) => one.id === rowId);
    return (
      product && [
        {
          id: "delete",
          label: t`Remove product`,
          icon: <Trash2 aria-hidden="true" />,
          off: !online,
          destructive: true,
          leaves: true,
          run: () => {
            remove.mutate(product);
            onRemoved(product);
          },
        },
      ]
    );
  });
  // A failed refetch keeps the catalog on screen: the card is for one never loaded.
  if (query.isError && !query.data) {
    return (
      <LoadError
        title={t`The catalog could not be loaded.`}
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

  const editButton = (
    <Button
      ref={focusWhenPending("edit")}
      variant="outline"
      disabled={!online}
      data-shortcut="edit-categories"
      onClick={() => {
        pendingFocus.current = "done";
        setEditing(true);
      }}
    >
      <Pencil aria-hidden="true" />
      {t`Edit categories`}
    </Button>
  );
  const doneButton = (
    <Button
      ref={focusWhenPending("done")}
      variant="outline"
      data-shortcut="back"
      onClick={() => {
        pendingFocus.current = "edit";
        setEditing(false);
      }}
    >
      {t`Done`}
    </Button>
  );
  const openNewCategory = (opener: HTMLElement) => {
    setCategoryForm({ opener });
  };
  const addProduct = (className?: string) => (
    <AddProductButton
      {...(className ? { className } : {})}
      onOpen={(opener, keyboard) => {
        setOpen({ opener, keyboard });
      }}
    />
  );

  return (
    <>
      <CatalogView
        categoryMode={editing}
        catalog={query.data}
        onOpenProduct={(product, opener, keyboard) => {
          setOpen({ product, opener, keyboard });
        }}
        onAddNamed={(name, opener, keyboard) => {
          setOpen({ name, opener, keyboard });
        }}
        revealed={saved}
        categoryActions={{
          onEdit: (category, opener) => {
            setCategoryForm({ category, opener });
          },
          onAddSubcategory: (category, opener) => {
            setCategoryForm({ parentId: category.id, opener });
          },
          onDelete: (category, opener) => {
            setDeleting({ category, opener });
          },
        }}
        revealedCategory={savedCategory}
      />
      {slot &&
        createPortal(
          editing ? (
            <>
              {desktop && (
                <AddCategoryButton
                  disabled={!online}
                  onOpen={openNewCategory}
                />
              )}
              {doneButton}
            </>
          ) : (
            <>
              {editButton}
              {desktop && addProduct()}
            </>
          ),
          slot,
        )}
      {!desktop && (
        <BottomBar>
          {editing ? (
            <AddCategoryButton
              className="w-full"
              disabled={!online}
              onOpen={openNewCategory}
            />
          ) : (
            addProduct("w-full")
          )}
        </BottomBar>
      )}
      {open && (
        <ProductForm
          {...(open.product ? { product: open.product } : {})}
          opener={open.opener}
          ringOnClose={open.keyboard}
          initialName={open.name ?? ""}
          initialCategoryId={lastCategory}
          onSaved={(product) => {
            setLastCategory(product.categoryId);
            setSaved(product);
          }}
          onRemoved={onRemoved}
          onOpenChange={(next) => {
            if (!next) setOpen(null);
          }}
        />
      )}
      {categoryForm && (
        <CategoryForm
          {...(categoryForm.category
            ? { category: categoryForm.category }
            : {})}
          {...(categoryForm.parentId
            ? { parentId: categoryForm.parentId }
            : {})}
          opener={categoryForm.opener}
          onSaved={setSavedCategory}
          onDelete={() => {
            // The form closes for the dialog: two windows never stack.
            if (categoryForm.category)
              setDeleting({
                category: categoryForm.category,
                opener: categoryForm.opener,
              });
            setCategoryForm(null);
          }}
          onOpenChange={(next) => {
            if (!next) setCategoryForm(null);
          }}
        />
      )}
      {deleting && (
        <DeleteCategoryDialog
          category={deleting.category}
          catalog={query.data}
          opener={deleting.opener}
          onOpenChange={(next) => {
            if (!next) setDeleting(null);
          }}
        />
      )}
      {removed && (
        <UndoRemoveProduct key={removed.n} product={removed.product} />
      )}
    </>
  );
}
