// Purpose: reads, shows and multiplies quantities and prices.
// Logic: keeps them as whole numbers (thousandths and cents), so that no
// rounding errors of decimal numbers appear.
// An amount is written with the separators of a language and read with a dot or
// a comma in every one.
// Exports: `parseAmount` with its result type `ParsedAmount`, `formatQuantity`,
// `formatPrice` (in a currency), `formatAmountInput` and `lineTotal`. The web
// app writes amounts through its i18n/format.ts.

import { currencies, type CurrencyCode } from "./currencies.ts";
import type { ListItem } from "./items.ts";
import type { Language } from "./languages.ts";

export type ParsedAmount = { ok: true; value: number | null } | { ok: false };

// Text to whole hundredths (2) or thousandths (3), read from the digits as a
// string so no floating point is involved. The range is the schemas' to check.
export function parseAmount(text: string, decimals: 2 | 3): ParsedAmount {
  const trimmed = text.trim();
  if (trimmed === "") return { ok: true, value: null };
  const match = new RegExp(
    `^(\\d+)(?:[.,](\\d{1,${String(decimals)}}))?$`,
  ).exec(trimmed);
  if (!match) return { ok: false };
  return {
    ok: true,
    // Stryker disable next-line StringLiteral: the regex always sets group 1
    value: Number((match[1] ?? "") + (match[2] ?? "").padEnd(decimals, "0")),
  };
}

// Intl keeps its formats itself only by the whole set of options, and making
// one is slow: a list writes hundreds of amounts.
const formats = new Map<string, Intl.NumberFormat>();
const write = (
  value: number,
  decimals: 2 | 3,
  language: Language,
  grouping: boolean,
) => {
  const key = `${language} ${String(decimals)} ${String(grouping)}`;
  let format = formats.get(key);
  if (!format) {
    format = new Intl.NumberFormat(language, {
      minimumFractionDigits: decimals === 2 ? 2 : 0,
      maximumFractionDigits: decimals,
      // Not `true`, which means "always": Polish writes 9999 but 10 000.
      useGrouping: grouping ? undefined : false,
    });
    formats.set(key, format);
  }
  return format.format(value / 10 ** decimals);
};

export function formatQuantity(
  thousandths: number,
  language: Language,
): string {
  return write(thousandths, 3, language, true);
}

export function formatPrice(
  cents: number,
  currency: CurrencyCode,
  language: Language,
): string {
  // Every code is in the list; the fallback only satisfies the type.
  const { prefix, suffix } =
    currencies.find((one) => one.code === currency) ?? currencies[0];
  const amount = write(cents, 2, language, true);
  // Only English writes a symbol before the amount.
  return language === "en"
    ? `${prefix}${amount}${suffix}`
    : `${amount}\u00a0${(prefix + suffix).trim()}`;
}

// The text of a field: a price keeps its two decimals, a quantity drops
// trailing zeros. No thousands separator, which would be read as a decimal one.
export function formatAmountInput(
  value: number,
  decimals: 2 | 3,
  language: Language,
): string {
  return write(value, decimals, language, false);
}

// price x quantity in cents, rounded half up (these values are not negative).
// At the maxima it is about 10^11, past 32 bits but exact as a JS number
// (below 2^53); it is computed, never stored.
export function lineTotal({
  price,
  quantity,
}: Pick<ListItem, "price" | "quantity">): number | null {
  if (price === null) return null;
  if (quantity === null) return price;
  return Math.floor((price * quantity + 500) / 1000);
}
