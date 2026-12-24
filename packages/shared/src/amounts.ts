// Purpose: reads, shows and multiplies quantities and prices.
// Logic: keeps them as whole numbers (thousandths and cents), so that no
// rounding errors of decimal numbers appear.
// Exports: `parseAmount` with its result type `ParsedAmount`, `formatQuantity`,
// `formatPrice` (in a currency), `formatAmountInput` and `lineTotal`, used by
// the list, catalog and settings screens.

import { currencies, type CurrencyCode } from "./currencies.ts";
import type { ListItem } from "./items.ts";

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

const split = (value: number, decimals: 2 | 3) => {
  const unit = 10 ** decimals;
  return [
    Math.floor(value / unit),
    String(value % unit).padStart(decimals, "0"),
  ] as const;
};

export function formatQuantity(thousandths: number): string {
  const [whole, fraction] = split(thousandths, 3);
  const trimmed = fraction.replace(/0+$/, "");
  return trimmed === "" ? String(whole) : `${String(whole)}.${trimmed}`;
}

const priceNumber = (cents: number) => {
  const [whole, fraction] = split(cents, 2);
  return `${String(whole)}.${fraction}`;
};

export function formatPrice(cents: number, currency: CurrencyCode): string {
  // Every code is in the list; the fallback only satisfies the type.
  const { prefix, suffix } =
    currencies.find((one) => one.code === currency) ?? currencies[0];
  return `${prefix}${priceNumber(cents)}${suffix}`;
}

// The text of a field: a price keeps its two decimals, a quantity drops
// trailing zeros.
export function formatAmountInput(value: number, decimals: 2 | 3): string {
  return decimals === 2 ? priceNumber(value) : formatQuantity(value);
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
