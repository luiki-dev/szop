// What is tested: reading, showing and multiplying quantities and prices
// (amounts.ts).
//
// Cases:
// - parseAmount:
//   - parses a decimal comma or point, spaces around and whole numbers
//   - an empty text is no value
//   - refuses too many decimals, a negative number, an exponent and text that
//     is no number
// - lineTotal:
//   - rounds to the cent, counts no quantity as one, gives null without a
//     price, and is exact for the largest values
// - formats:
//   - formats a quantity
//   - formats a price
//   - formats a field's text

import { describe, expect, it } from "vitest";
import {
  formatAmountInput,
  formatPrice,
  formatQuantity,
  lineTotal,
  parseAmount,
} from "./amounts.ts";

describe("parseAmount", () => {
  it.each([
    ["0,5", 3, 500],
    ["0.5", 3, 500],
    [" 1.25 ", 2, 125],
    ["7", 2, 700],
    ["0.001", 3, 1],
    ["12", 3, 12000],
  ] as const)("parses %j with %i decimals as %i", (text, decimals, value) => {
    expect(parseAmount(text, decimals)).toEqual({ ok: true, value });
  });

  it("an empty text is no value", () => {
    expect(parseAmount("", 3)).toEqual({ ok: true, value: null });
    expect(parseAmount("   ", 2)).toEqual({ ok: true, value: null });
  });

  it.each([
    ["1,2345", 3],
    ["1.234", 2],
    ["-1", 2],
    ["1e3", 3],
    ["1.2.3", 2],
    [".", 2],
    ["abc", 3],
    ["1.", 2],
  ] as const)("refuses %j with %i decimals", (text, decimals) => {
    expect(parseAmount(text, decimals)).toEqual({ ok: false });
  });
});

describe("lineTotal", () => {
  it.each([
    [{ price: 33, quantity: 6000 }, 198],
    [{ price: 199, quantity: 1500 }, 299],
    [{ price: 1, quantity: 500 }, 1],
    [{ price: 1, quantity: 499 }, 0],
    [{ price: 250, quantity: null }, 250],
    [{ price: null, quantity: 1000 }, null],
    // Past 32 bits but exact as a JS number (below 2^53).
    [{ price: 9_999_999, quantity: 9_999_000 }, 99_989_990_001],
  ])("%j gives %j", (item, total) => {
    expect(lineTotal(item)).toBe(total);
  });
});

describe("formats", () => {
  it("formats a quantity", () => {
    expect(formatQuantity(1500)).toBe("1.5");
    expect(formatQuantity(6000)).toBe("6");
    expect(formatQuantity(1)).toBe("0.001");
  });

  it.each([
    ["EUR", "€2.50"],
    ["PLN", "2.50\u00a0zł"],
    ["USD", "$2.50"],
    ["GBP", "£2.50"],
    ["CHF", "CHF\u00a02.50"],
    ["CZK", "2.50\u00a0Kč"],
    ["SEK", "2.50\u00a0kr"],
    ["NOK", "2.50\u00a0kr"],
    ["DKK", "2.50\u00a0kr"],
    ["UAH", "2.50\u00a0₴"],
  ] as const)("ITM-1.3: formats a price in %s", (currency, text) => {
    expect(formatPrice(250, currency)).toBe(text);
  });

  it("ITM-1.3: formats the smallest and the largest price", () => {
    expect(formatPrice(0, "EUR")).toBe("€0.00");
    expect(formatPrice(99_999_999, "PLN")).toBe("999999.99\u00a0zł");
  });

  it("formats a field's text", () => {
    // ITM-1.3: a field holds the number alone, whatever the currency
    expect(formatAmountInput(250, 2)).toBe("2.50");
    expect(formatAmountInput(50, 2)).toBe("0.50");
    expect(formatAmountInput(1500, 3)).toBe("1.5");
  });
});
