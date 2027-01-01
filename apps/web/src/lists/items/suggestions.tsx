// Purpose: the box of catalog products above the add field.
// Logic: draws each product after its category's icon, with the typed text
// marked, its category (with the
// one above it) and its price, the best one lowest; the highlight and the keys
// are Base UI's. Offline, a product cannot be picked.
// Exports: `Suggestions`, for the add bar.

import { Autocomplete } from "@base-ui/react/autocomplete";
import { t } from "@lingui/core/macro";
import type {
  CatalogCategory,
  CatalogProduct,
  CatalogResponse,
} from "@szop/shared";
import { CategoryIcon } from "@/components/ui/category-icon.tsx";
import { iconAt, iconsOf } from "../../catalog/category-icon.ts";
import { Highlighted } from "../../catalog/catalog-tree.tsx";
import { priceLabel } from "../../catalog/tree.ts";
import { useOnline } from "../../shell/use-online.ts";

// The category and the one above it: "Milk › Plant-based", or "" for a product
// with no category.
function categoryPath(
  categories: readonly CatalogCategory[],
  id: string | null,
): string {
  const category = categories.find((one) => one.id === id);
  const parent = categories.find((one) => one.id === category?.parentId);
  return [parent?.name, category?.name].filter(Boolean).join(" › ");
}

// Inside the add bar's `Autocomplete.Root`, which holds the same products in
// the same order.
export function Suggestions({
  products,
  query,
  catalog,
  onPick,
}: {
  products: CatalogProduct[];
  query: string;
  catalog: CatalogResponse;
  onPick: (product: CatalogProduct) => void;
}) {
  const online = useOnline();
  const unitNames = new Map(catalog.units.map((unit) => [unit.id, unit.name]));
  const icons = iconsOf(catalog.categories);
  return (
    <Autocomplete.List
      aria-label={t`Suggestions`}
      className="overflow-hidden rounded-surface bg-card"
    >
      {products.map((product) => {
        const path = categoryPath(catalog.categories, product.categoryId);
        return (
          <Autocomplete.Item
            key={product.id}
            value={product}
            // A disabled item takes neither a tap nor Enter, and the field
            // keeps its text.
            disabled={!online}
            onClick={() => {
              onPick(product);
            }}
            // The border follows the box's corners, which would cut it.
            className="flex min-h-12 cursor-pointer items-center gap-3 border-t border-border px-4 py-1 first:rounded-t-surface first:border-t-0 last:rounded-b-surface hover:bg-hover data-disabled:cursor-default data-disabled:opacity-50 data-highlighted:bg-hover data-highlighted:inset-ring-2 data-highlighted:inset-ring-primary"
          >
            <CategoryIcon {...iconAt(icons, product.categoryId)} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">
                <Highlighted text={product.name} query={query} />
              </span>
              {path && (
                <span className="block truncate text-sm text-muted-foreground">
                  {path}
                </span>
              )}
            </span>
            <span className="shrink-0 text-sm text-muted-foreground">
              {priceLabel(product, unitNames, catalog.currency)}
            </span>
          </Autocomplete.Item>
        );
      })}
    </Autocomplete.List>
  );
}
