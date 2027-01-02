// Purpose: the ticks of the catalog browser: which products are picked, and
// the batch they make.
// Logic: keeps the ticked product IDs in the order of ticking (an untick and
// a new tick goes last). A ticked product that left the catalog, or whose
// name is now on the list or in the cart (or in the template, which has no
// cart), loses its tick, so the counts are
// always what would be sent. The batch makes its IDs once per set of ticks,
// at the first press, and keeps them while the ticks stay the same, so a
// repeat after a lost answer sends the same IDs. Item `i` gets the UUID
// version 7 of start + i, so the IDs grow in the order of ticking. The batch
// takes each product's category, unit and price as the list takes them.
// Exports: `useTicks`, for the browser page.

import { useRef, useState } from "react";
import { t } from "@lingui/core/macro";
import {
  sameNameKey,
  uuidv7,
  type CatalogProduct,
  type CatalogResponse,
  type CreateItem,
  type ListWithItems,
} from "@szop/shared";
import { ontoList } from "../items/onto-list.ts";

export function useTicks(
  catalog: CatalogResponse,
  list: Pick<ListWithItems, "items" | "catalog" | "currency">,
  template = false,
) {
  const [ids, setIds] = useState<string[]>([]);
  const batch = useRef<{ key: string; ids: string[] }>(undefined);

  // "On the list" wins over "In the cart" when a name is in both.
  const taken = new Map<string, string>();
  for (const item of list.items) {
    const key = sameNameKey(item.name);
    if (item.checkedAt === null)
      taken.set(key, template ? t`In the template` : t`On the list`);
    else if (!taken.has(key)) taken.set(key, t`In the cart`);
  }
  const takenBy = (product: CatalogProduct) =>
    taken.get(sameNameKey(product.name));

  const byId = new Map(catalog.products.map((p) => [p.id, p]));
  const ticked = ids.flatMap((id) => {
    const product = byId.get(id);
    return product && !takenBy(product) ? [product] : [];
  });
  // Set while drawing, as useEntryState does: the lost ticks go from the state.
  if (ticked.length !== ids.length) setIds(ticked.map((p) => p.id));
  const set = new Set(ticked.map((p) => p.id));

  // The ticks as one value, for what is said about this set of them.
  const key = ticked.map((p) => p.id).join(",");

  return {
    key,
    ticked,
    takenBy,
    isTicked: (product: CatalogProduct) => set.has(product.id),
    toggle: (product: CatalogProduct) => {
      setIds((previous) =>
        previous.includes(product.id)
          ? previous.filter((id) => id !== product.id)
          : [...previous, product.id],
      );
    },
    clear: () => {
      // Stryker disable next-line ArrayDeclaration: an ID the catalog does not hold falls away at once
      setIds([]);
    },
    // The request body's items. Not pure: the first call for a set of ticks
    // makes its start time.
    items: (): CreateItem[] => {
      if (batch.current?.key !== key) {
        const start = Date.now();
        batch.current = { key, ids: ticked.map((_, i) => uuidv7(start + i)) };
      }
      const { ids: made } = batch.current;
      return ticked.map((product, i) => ({
        // Stryker disable next-line StringLiteral: unreachable, the batch has an ID for each tick
        id: made[i] ?? "",
        name: product.name,
        ...ontoList(product, catalog, list),
      }));
    },
  };
}
