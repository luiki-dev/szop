// Purpose: the step of a unit: how much a quantity grows in one move.
// Logic: a unit without a step, or none at all, steps by 1000 (one whole).
// Exports: `stepOf` and `increased`, for the duplicate question when a product
// is added a second time.

import type { CatalogUnit } from "./catalog.ts";

// Quantities are in thousandths, so 1000 is one whole unit.
export function stepOf(
  unitId: string | null,
  units: readonly CatalogUnit[],
): number {
  return units.find((u) => u.id === unitId)?.step ?? 1000;
}

// An empty quantity counts as one step, so the increase makes two.
export function increased(quantity: number | null, step: number): number {
  return (quantity ?? step) + step;
}
