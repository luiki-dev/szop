// Purpose: the language the app speaks.
// Logic: English is in the bundle; another language's texts are loaded from a
// file of their own when it is needed, and one that does not load leaves the
// language as it was. The last language is kept in localStorage, so the next
// visit starts in it, also after logging out; without one the browser's
// preferred languages decide. The shared rules speak the same language.
// Exports: `currentLanguage`, `useCurrentLanguage` (app.tsx), `switchLanguage`,
// `startLanguage` (main.tsx) and the storage key `languageKey` (for the tests).

import { useSyncExternalStore } from "react";
import { i18n, type Messages } from "@lingui/core";
import {
  languageSchema,
  matchLanguage,
  setMessages,
  type Language,
} from "@szop/shared";
import { messages as english } from "../locales/en.po";

export const languageKey = "szop-language";

const catalogs: Record<
  Exclude<Language, "en">,
  () => Promise<{ messages: Messages }>
> = {
  pl: () => import("../locales/pl.po"),
  uk: () => import("../locales/uk.po"),
};

i18n.loadAndActivate({ locale: "en", messages: english });
setMessages((message) => i18n._(message));

export function currentLanguage(): Language {
  return i18n.locale as Language;
}

export function useCurrentLanguage(): Language {
  return useSyncExternalStore(
    (listener) => i18n.on("change", listener),
    currentLanguage,
  );
}

// The language asked for last: a slower file of an earlier one must not win.
let wanted: Language | undefined;

// Says whether the language took effect.
async function activate(language: Language): Promise<boolean> {
  wanted = language;
  const messages =
    language === "en" ? english : (await catalogs[language]()).messages;
  if (wanted !== language) return false;
  i18n.loadAndActivate({ locale: language, messages });
  document.documentElement.lang = language;
  return true;
}

// Rejects, with the language unchanged, when its texts do not load.
export async function switchLanguage(language: Language): Promise<void> {
  if (!(await activate(language))) return;
  try {
    localStorage.setItem(languageKey, language);
  } catch {
    // Without storage the choice holds until the page is closed.
  }
}

export async function startLanguage(): Promise<void> {
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(languageKey);
  } catch {
    // As if nothing was stored.
  }
  const parsed = languageSchema.safeParse(stored);
  await activate(
    parsed.success ? parsed.data : matchLanguage(navigator.languages),
  ).catch(() => {
    // The texts did not load: English, which is always there.
  });
}
