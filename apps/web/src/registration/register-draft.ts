// Purpose: what is typed at /register, kept while the page is drawn anew by a
// change of language.
// Logic: a variable of the module, so the password never reaches storage, the
// address or the history. The page empties it when it is left.
// Exports: `readDraft`, `writeDraft` and `clearDraft`, for the register page.

import type { CurrencyCode } from "@szop/shared";

interface RegisterDraft {
  name: string;
  email: string;
  password: string;
  repeat: string;
  keep: boolean;
  // Only one picked by hand.
  currency: CurrencyCode | undefined;
}

let draft: RegisterDraft | undefined;

export const readDraft = (): RegisterDraft | undefined => draft;

export function writeDraft(next: RegisterDraft): void {
  draft = next;
}

export function clearDraft(): void {
  draft = undefined;
}
