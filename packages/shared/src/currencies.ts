// Purpose: the currencies a workspace can show its prices in.
// Logic: the list in the settings' order, each with the text before or after an
// amount; checks a code and a change of the workspace's currency. The space in
// an affix is a no-break space, so a price never splits across lines.
// Exports: `currencies` with its type `CurrencyCode`, `currencySchema`,
// `defaultCurrency` and `updateWorkspaceSchema`.

import { z } from "zod";

export const currencies = [
  { code: "EUR", name: "Euro", prefix: "€", suffix: "" },
  { code: "PLN", name: "Polish złoty", prefix: "", suffix: "\u00a0zł" },
  { code: "USD", name: "US dollar", prefix: "$", suffix: "" },
  { code: "GBP", name: "British pound", prefix: "£", suffix: "" },
  { code: "CHF", name: "Swiss franc", prefix: "CHF\u00a0", suffix: "" },
  { code: "CZK", name: "Czech koruna", prefix: "", suffix: "\u00a0Kč" },
  { code: "SEK", name: "Swedish krona", prefix: "", suffix: "\u00a0kr" },
  { code: "NOK", name: "Norwegian krone", prefix: "", suffix: "\u00a0kr" },
  { code: "DKK", name: "Danish krone", prefix: "", suffix: "\u00a0kr" },
  { code: "UAH", name: "Ukrainian hryvnia", prefix: "", suffix: "\u00a0₴" },
] as const;

export type CurrencyCode = (typeof currencies)[number]["code"];

export const currencySchema = z.enum(currencies.map((c) => c.code));

export const defaultCurrency: CurrencyCode = "EUR";

export const updateWorkspaceSchema = z.strictObject({
  currency: currencySchema,
});
