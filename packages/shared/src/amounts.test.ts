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
//   - LNG-3.1: a quantity, a price (ITM-1.3) and a field's text in each language
//   - LNG-3.3: a field's text is read back to the same number

import { describe, expect, it } from "vitest";
import {
  formatAmountInput,
  formatPrice,
  formatQuantity,
  lineTotal,
  parseAmount,
} from "./amounts.ts";
import { languages } from "./languages.ts";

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
  it.each([
    ["en", "1.5", "0.001", "9,999"],
    ["pl", "1,5", "0,001", "9999"],
    ["uk", "1,5", "0,001", "9\u00a0999"],
  ] as const)(
    "LNG-3.1: writes a quantity in %s",
    (language, decimal, smallest, largest) => {
      expect(formatQuantity(1500, language)).toBe(decimal);
      expect(formatQuantity(1, language)).toBe(smallest);
      expect(formatQuantity(9_999_000, language)).toBe(largest);
      expect(formatQuantity(6000, language)).toBe("6");
    },
  );

  it.each([
    ["EUR", "€2.50", "2,50\u00a0€"],
    ["PLN", "2.50\u00a0zł", "2,50\u00a0zł"],
    ["USD", "$2.50", "2,50\u00a0$"],
    ["GBP", "£2.50", "2,50\u00a0£"],
    ["CHF", "CHF\u00a02.50", "2,50\u00a0CHF"],
    ["CZK", "2.50\u00a0Kč", "2,50\u00a0Kč"],
    ["SEK", "2.50\u00a0kr", "2,50\u00a0kr"],
    ["NOK", "2.50\u00a0kr", "2,50\u00a0kr"],
    ["DKK", "2.50\u00a0kr", "2,50\u00a0kr"],
    ["UAH", "2.50\u00a0₴", "2,50\u00a0₴"],
  ] as const)(
    "ITM-1.3, LNG-3.1: writes a price in %s",
    (currency, english, other) => {
      expect(formatPrice(250, currency, "en")).toBe(english);
      expect(formatPrice(250, currency, "pl")).toBe(other);
      expect(formatPrice(250, currency, "uk")).toBe(other);
    },
  );

  it("ITM-1.3, LNG-3.1: writes the smallest and the largest price", () => {
    expect(formatPrice(0, "EUR", "en")).toBe("€0.00");
    expect(formatPrice(99_999_999, "PLN", "en")).toBe("999,999.99\u00a0zł");
    expect(formatPrice(99_999_999, "PLN", "pl")).toBe(
      "999\u00a0999,99\u00a0zł",
    );
    // The largest total of one item.
    expect(formatPrice(99_989_990_001, "EUR", "en")).toBe("€999,899,900.01");
  });

  it("LNG-3.1: a field holds the number alone, without thousands", () => {
    expect(formatAmountInput(50, 2, "en")).toBe("0.50");
    expect(formatAmountInput(1500, 3, "pl")).toBe("1,5");
    expect(formatAmountInput(9_999_999, 2, "uk")).toBe("99999,99");
  });

  it.each(languages)(
    "LNG-3.3: the text of a field is read back to the same number in %s",
    (language) => {
      for (const cents of [0, 5, 250, 123_456, 9_999_999])
        expect(parseAmount(formatAmountInput(cents, 2, language), 2)).toEqual({
          ok: true,
          value: cents,
        });
      for (const thousandths of [1, 500, 1500, 1_234_567, 9_999_000])
        expect(
          parseAmount(formatAmountInput(thousandths, 3, language), 3),
        ).toEqual({ ok: true, value: thousandths });
    },
  );
});
