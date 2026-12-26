// Purpose: counts with their word, and lists of things, in the user's language.
// Logic: one plural per word, for a count that stands on its own; a count
// inside a sentence has its plural in that sentence, since a language may
// change the word there (LNG-2.4). The browser joins a list ("a, b and c").
// Exports: `products`, `items`, `lists`, `templates`, `selectedText` and
// `listOf`, for the pages and the rows.

import { plural } from "@lingui/core/macro";
import { currentLanguage } from "./language.ts";

export const products = (count: number) =>
  plural(count, { one: "# product", other: "# products" });
export const items = (count: number) =>
  plural(count, { one: "# item", other: "# items" });
export const lists = (count: number) =>
  plural(count, { one: "# list", other: "# lists" });
export const templates = (count: number) =>
  plural(count, { one: "# template", other: "# templates" });
export const selectedText = (count: number) =>
  plural(count, { one: "# selected", other: "# selected" });

// "en" alone is American, with a comma before the last "and".
export const listOf = (things: string[]) => {
  const language = currentLanguage();
  return new Intl.ListFormat(language === "en" ? "en-GB" : language).format(
    things,
  );
};
