// Purpose: the amounts a list shows (ITM-8): everything, the haul and what is
// left to buy.
// Logic: sums the line totals in cents, each already rounded to the cent, so
// a total always equals the sum of the lines shown.
// Exports: `haulAmounts`, used by the haul's drawer and its folded bar.

import { lineTotal } from "./amounts.ts";
import type { ListItem } from "./items.ts";

// total is null when no item has a price; then inHaul and toGo are 0 and the
// screen shows no money at all.
export function haulAmounts(
  items: readonly Pick<ListItem, "price" | "quantity" | "checkedAt">[],
): { total: number | null; inHaul: number; toGo: number; noPrice: number } {
  let total: number | null = null;
  let inHaul = 0;
  let noPrice = 0;
  for (const item of items) {
    const line = lineTotal(item);
    if (line === null) {
      noPrice++;
      continue;
    }
    total = (total ?? 0) + line;
    if (item.checkedAt !== null) inHaul += line;
  }
  return { total, inHaul, toGo: (total ?? 0) - inHaul, noPrice };
}
