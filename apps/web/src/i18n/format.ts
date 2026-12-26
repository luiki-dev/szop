// Purpose: numbers, dates and the names of currencies as the user's language
// writes them.
// Logic: the shared formats and the browser's, given the current language.
// Exports: `formatQuantity`, `formatPrice`, `formatAmountInput` (a field's
// text), `formatDate`, `currencyName` and `locale`, for every page.

import {
  formatAmountInput as amountInput,
  formatPrice as price,
  formatQuantity as quantity,
  type CurrencyCode,
} from "@szop/shared";
import { currentLanguage } from "./language.ts";

// "en" alone is American: "Dec 18", "a, b, and c".
export const locale = () => {
  const language = currentLanguage();
  return language === "en" ? "en-GB" : language;
};

export const formatQuantity = (thousandths: number) =>
  quantity(thousandths, currentLanguage());

export const formatPrice = (cents: number, currency: CurrencyCode) =>
  price(cents, currency, currentLanguage());

export const formatAmountInput = (value: number, decimals: 2 | 3) =>
  amountInput(value, decimals, currentLanguage());

// "18 Dec", with the year when it is not this year.
export const formatDate = (iso: string) => {
  const at = new Date(iso);
  return at.toLocaleDateString(locale(), {
    day: "numeric",
    month: "short",
    year: at.getFullYear() === new Date().getFullYear() ? undefined : "numeric",
  });
};

export const currencyName = (code: CurrencyCode) =>
  new Intl.DisplayNames(locale(), { type: "currency" }).of(code) ?? code;
