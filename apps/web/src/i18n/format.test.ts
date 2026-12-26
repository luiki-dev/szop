// What is tested: dates, amounts and the names of currencies in the user's
// language (format.ts).
//
// Cases:
// - LNG-3.1: an amount follows the current language
// - LNG-3.2: a date in the order and words of the language, with the year only
//   when it is another one
// - LNG-3.4: a currency under its name in the language

import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  currencyName,
  formatAmountInput,
  formatDate,
  formatPrice,
  formatQuantity,
} from "./format.ts";
import { switchLanguage } from "./language.ts";

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-26T12:00:00Z"), toFake: ["Date"] });
});

afterEach(async () => {
  vi.useRealTimers();
  await switchLanguage("en");
});

it("LNG-3.1: an amount follows the current language", async () => {
  expect(formatPrice(250, "EUR")).toBe("€2.50");
  await switchLanguage("pl");
  expect(formatPrice(250, "EUR")).toBe("2,50\u00a0€");
  expect(formatQuantity(1500)).toBe("1,5");
  expect(formatAmountInput(250, 2)).toBe("2,50");
});

it.each([
  ["en", "18 Dec", "18 Dec 2025"],
  ["pl", "18 gru", "18 gru 2025"],
  ["uk", "18 груд.", "18 груд. 2025 р."],
] as const)("LNG-3.2: a date in %s", async (language, thisYear, lastYear) => {
  await switchLanguage(language);
  expect(formatDate("2026-12-18T10:00:00.000Z")).toBe(thisYear);
  // The kind of space differs between versions of the language data.
  expect(formatDate("2025-12-18T10:00:00.000Z").replace(/\s/g, " ")).toBe(
    lastYear,
  );
});

it.each([
  ["en", "Euro", "US Dollar"],
  ["pl", "euro", "dolar amerykański"],
  ["uk", "євро", "долар США"],
] as const)(
  "LNG-3.4: a currency under its name in %s",
  async (language, euro, dollar) => {
    await switchLanguage(language);
    expect(currencyName("EUR")).toBe(euro);
    expect(currencyName("USD")).toBe(dollar);
  },
);
