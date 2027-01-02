// What is tested: the currencies a workspace can show prices in
// (currencies.ts).
//
// Cases:
// - currencies:
//   - ACC-5.2: lists the codes in the settings' order, each with its affix
//   - ACC-5.2: refuses a code that is not on the list
//   - ACC-5.4: a language has its currency
//   - the default is EUR
//   - has one affix per currency, its space a no-break space

import { describe, expect, it } from "vitest";
import {
  currencies,
  currencyFor,
  currencySchema,
  defaultCurrency,
} from "./currencies.ts";
import { languages } from "./languages.ts";

describe("currencies", () => {
  it("ACC-5.2: lists the codes in the settings' order, each with its affix", () => {
    expect(currencies.map((c) => [c.code, c.prefix, c.suffix])).toEqual([
      ["EUR", "€", ""],
      ["PLN", "", "\u00a0zł"],
      ["USD", "$", ""],
      ["GBP", "£", ""],
      ["CHF", "CHF\u00a0", ""],
      ["CZK", "", "\u00a0Kč"],
      ["SEK", "", "\u00a0kr"],
      ["NOK", "", "\u00a0kr"],
      ["DKK", "", "\u00a0kr"],
      ["UAH", "", "\u00a0₴"],
    ]);
  });

  it("ACC-5.2: refuses a code that is not on the list", () => {
    for (const code of ["JPY", "eur", ""]) {
      expect(currencySchema.safeParse(code).success).toBe(false);
    }
    expect(currencySchema.safeParse("PLN").success).toBe(true);
  });

  it("ACC-5.4: a language has its currency", () => {
    expect(languages.map(currencyFor)).toEqual(["EUR", "PLN", "UAH"]);
  });

  it("the default is EUR", () => {
    expect(defaultCurrency).toBe("EUR");
  });

  it("has one affix per currency, its space a no-break space", () => {
    for (const { prefix, suffix } of currencies) {
      expect([prefix, suffix]).toContain("");
      for (const space of (prefix + suffix).match(/\s/g) ?? []) {
        expect(space).toBe("\u00a0");
      }
    }
  });
});
