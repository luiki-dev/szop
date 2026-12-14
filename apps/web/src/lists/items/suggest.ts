// Purpose: decides which catalog products the add field suggests for a text.
// Logic: keeps the products whose name holds the text, puts the most listed
// first and the never listed ones after them, those whose name starts with
// the text before the rest, and keeps five.
// Exports: `suggest`, used by the add field's suggestion box.

import { compareNames } from "@szop/shared";
import type { CatalogProduct, CatalogResponse } from "@szop/shared";
import { findMatch } from "../../catalog/search.ts";

const limit = 5;

interface Found {
  product: CatalogProduct;
  at: number;
  count: number;
}

// A name that starts with the text counts only among the products never listed;
// the others go by how often they were listed.
const startsFirst = (entry: Found) => entry.count === 0 && entry.at === 0;

// The best first.
export function suggest(
  catalog: CatalogResponse,
  text: string,
): CatalogProduct[] {
  const found: Found[] = [];
  for (const product of catalog.products) {
    const match = findMatch(product.name, text);
    if (match === null) continue;
    found.push({
      product,
      at: match[0],
      count: catalog.timesListed[product.id] ?? 0,
    });
  }

  found.sort((a, b) => {
    if (a.count !== b.count) return b.count - a.count;
    if (startsFirst(a) !== startsFirst(b)) return startsFirst(a) ? -1 : 1;
    return (
      compareNames(a.product.name, b.product.name) ||
      a.product.id.localeCompare(b.product.id)
    );
  });
  return found.slice(0, limit).map((entry) => entry.product);
}
