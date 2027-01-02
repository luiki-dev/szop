// Purpose: the currencies a workspace can show its prices in.
// Logic: the list in the settings' order, each with the text before or after an
// amount in English; checks a code and a change of the workspace's currency,
// and names the currency that goes with a language. The space in
// an affix is a no-break space, so a price never splits across lines.
// Exports: `currencies` with its type `CurrencyCode`, `currencySchema`,
// `currencyFor` (a new workspace's and the registration's currency),
// `defaultCurrency` (the column's default and rows that are missing) and
// `updateWorkspaceSchema`.

import { z } from "zod";
import type { Language } from "./languages.ts";

export const currencies = [
  { code: "EUR", prefix: "€", suffix: "" },
  { code: "PLN", prefix: "", suffix: "\u00a0zł" },
  { code: "USD", prefix: "$", suffix: "" },
  { code: "GBP", prefix: "£", suffix: "" },
  { code: "CHF", prefix: "CHF\u00a0", suffix: "" },
  { code: "CZK", prefix: "", suffix: "\u00a0Kč" },
  { code: "SEK", prefix: "", suffix: "\u00a0kr" },
  { code: "NOK", prefix: "", suffix: "\u00a0kr" },
  { code: "DKK", prefix: "", suffix: "\u00a0kr" },
  { code: "UAH", prefix: "", suffix: "\u00a0₴" },
] as const;

export type CurrencyCode = (typeof currencies)[number]["code"];

export const currencySchema = z.enum(currencies.map((c) => c.code));

export const defaultCurrency: CurrencyCode = "EUR";

const ofLanguage: Record<Language, CurrencyCode> = {
  en: "EUR",
  pl: "PLN",
  uk: "UAH",
};

export const currencyFor = (language: Language): CurrencyCode =>
  ofLanguage[language];

export const updateWorkspaceSchema = z.strictObject({
  currency: currencySchema,
});
