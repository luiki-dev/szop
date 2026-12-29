// Purpose: a note being written while another person may change it.
// Logic: until something is typed the text follows the note on the list. From
// the first change on it stays, with the note it was written from as its base;
// typed back to that one, or to what the list says, it follows again.
// Exports: `useNoteDraft` and its type `NoteDraft`, for the windows of a list's
// note and of an item.

import { useState } from "react";

export interface NoteDraft {
  text: string;
  // The note the text was written from.
  base: string | null;
  // False when it says what it was written from, or what the list says by now.
  changed: boolean;
  write: (text: string) => void;
}

// `now` is the note on the list.
export function useNoteDraft(now: string | null): NoteDraft {
  const [typed, setTyped] = useState<{
    text: string;
    base: string | null;
  } | null>(null);
  const { text, base } = typed ?? { text: now ?? "", base: now };
  const note = text.trim() || null;
  return {
    text,
    base,
    changed: note !== base && note !== now,
    write: (next) => {
      const back = next === (base ?? "") || next === (now ?? "");
      setTyped(back ? null : { text: next, base });
    },
  };
}
