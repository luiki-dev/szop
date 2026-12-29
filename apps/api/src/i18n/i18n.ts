// Purpose: the texts the server sends, in the language of the request.
// Logic: the language travels beside the request, not through every function;
// outside a request it is English. The English text is the `id` of a message
// and the key of its translations.
// Exports: `i18n` (`i18n._({ id, values })`, for every text a user sees),
// `inLanguage` (runs a function in a language), `inLanguageOf` (in a user's,
// for the emails), `requestLanguage` (the one it runs in) and `languageHook`
// (for app.ts).

import { AsyncLocalStorage } from "node:async_hooks";
import { setupI18n, type I18n } from "@lingui/core";
import {
  languageSchema,
  matchLanguage,
  setMessages,
  type Language,
  type Message,
} from "@szop/shared";
import type { FastifyInstance } from "fastify";
import { messages as en } from "./locales/en.ts";
import { messages as pl } from "./locales/pl.ts";
import { messages as uk } from "./locales/uk.ts";

const instances: Record<Language, I18n> = {
  en: setupI18n({ locale: "en", messages: { en } }),
  pl: setupI18n({ locale: "pl", messages: { pl } }),
  uk: setupI18n({ locale: "uk", messages: { uk } }),
};

const language = new AsyncLocalStorage<Language>();

export const requestLanguage = (): Language => language.getStore() ?? "en";

export const inLanguage = <Result>(
  wanted: Language,
  run: () => Result,
): Result => language.run(wanted, run);

// The user's own language, else the request's. Any object: Better Auth's types
// leave out the fields added to its user.
export function inLanguageOf<Result>(user: object, run: () => Result): Result {
  const own = languageSchema.safeParse(
    (user as { language?: unknown }).language,
  );
  return inLanguage(own.success ? own.data : requestLanguage(), run);
}

export const i18n = {
  _: (message: Message): string => instances[requestLanguage()]._(message),
};

setMessages((message) => i18n._(message));

// The preferred languages come most wanted first, as every browser sends them,
// so their weights are not read.
export function languageHook(app: FastifyInstance): void {
  app.addHook("onRequest", (request, _reply, done) => {
    const preferred = (request.headers["accept-language"] ?? "")
      .split(",")
      .map((tag) => tag.replace(/;.*/, "").trim());
    inLanguage(matchLanguage(preferred), done);
  });
}
