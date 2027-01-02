// Purpose: every language's own name, shown whatever the app's language.
// Logic: none.
// Exports: `ownNames`, for the "Language" fields of Settings and registration.

import type { Language } from "@szop/shared";

export const ownNames: Record<Language, string> = {
  // eslint-disable-next-line lingui/no-unlocalized-strings -- its own name, in every language
  en: "English",
  // eslint-disable-next-line lingui/no-unlocalized-strings -- as above
  pl: "Polski",
  uk: "Українська",
};
