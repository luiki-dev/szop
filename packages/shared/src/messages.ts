// Purpose: the texts of the shared rules, in the language of the app that
// runs them.
// Logic: a rule asks for its text when it refuses a value, by the English
// text; each app hands over its translating function once, at its start.
// Without one the answer is in English.
// Exports: `i18n` (for the other files of this folder; so named because
// Lingui collects the texts from calls of `i18n._`), `setMessages` (for both
// apps' i18n) and the type `Message`.

export interface Message {
  // The English text, with its values as {name}.
  id: string;
  values?: Record<string, string | number>;
}

type Translate = (message: Message) => string;

const inEnglish: Translate = ({ id, values = {} }) =>
  id.replace(/\{(\w+)\}/g, (_, name: string) => String(values[name]));

let translate = inEnglish;

export const i18n = { _: (message: Message) => translate(message) };

// Without a function, back to English.
export function setMessages(next: Translate = inEnglish): void {
  translate = next;
}
