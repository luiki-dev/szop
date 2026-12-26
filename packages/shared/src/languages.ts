// Purpose: the languages Szop speaks, and the choice of one from what a
// browser prefers.
// Logic: the first preferred language that Szop has wins, whatever its region
// ("pl-PL" is Polish); English when there is none.
// Exports: `languages`, `languageSchema`, `Language`, `updateLanguageSchema`
// (the body of PUT /api/language) and `matchLanguage`, used by both the API and
// the web application.

import { z } from "zod";

// A new language needs its name in seed.yaml and its catalogs too; the types
// and `pnpm check:translations` find what is missing.
export const languages = ["en", "pl", "uk"] as const;

export const languageSchema = z.enum(languages);

export type Language = z.infer<typeof languageSchema>;

export const updateLanguageSchema = z.strictObject({
  language: languageSchema,
});

export function matchLanguage(preferred: readonly string[]): Language {
  for (const tag of preferred) {
    const parsed = languageSchema.safeParse(tag.split("-")[0]?.toLowerCase());
    if (parsed.success) return parsed.data;
  }
  return "en";
}
