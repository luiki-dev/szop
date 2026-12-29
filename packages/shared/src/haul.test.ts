// What is tested: the amounts of a list and its haul (haul.ts).
//
// Cases:
// - haulAmounts:
//   - ITM-8.1, ITM-8.2, ITM-8.5: sums all, the checked and the rest, and
//     counts the items without a price
//   - ITM-8.3: gives no total when no item has a price
//   - ITM-8.4: rounds each line to the cent before summing

import { describe, expect, it } from "vitest";
import { haulAmounts } from "./haul.ts";

const item = (
  price: number | null,
  quantity: number | null = null,
  checkedAt: string | null = null,
) => ({ price, quantity, checkedAt });
const checked = "2026-12-19T10:00:00.000Z";

describe("haulAmounts", () => {
  it("ITM-8.1, ITM-8.2, ITM-8.5: sums all, the checked and the rest, and counts the items without a price", () => {
    const items = [
      item(250),
      item(199, 2000, checked),
      item(100, 333),
      item(null, 1000),
    ];
    expect(haulAmounts(items)).toEqual({
      total: 250 + 398 + 33,
      inHaul: 398,
      toGo: 250 + 33,
      noPrice: 1,
    });
  });

  it("ITM-8.3: gives no total when no item has a price", () => {
    expect(haulAmounts([item(null), item(null, 500, checked)])).toEqual({
      total: null,
      inHaul: 0,
      toGo: 0,
      noPrice: 2,
    });
    expect(haulAmounts([]).total).toBeNull();
  });

  it("ITM-8.4: rounds each line to the cent before summing", () => {
    // 0.333 kg x €1.00 is €0.33 a line: three make €0.99, not €1.00.
    const line = item(100, 333);
    expect(haulAmounts([line, line, line]).total).toBe(99);
  });
});
