// Purpose: tells the Enter that ends a composition from the one that answers.
// Logic: reads the two signs browsers give of it.
// Exports: `endsComposition`, for the add bar and its quantity step.

import type { KeyboardEvent } from "react";

// The Enter that ends a composition (an accent, a word in another script) is
// not an answer.
export function endsComposition(event: KeyboardEvent): boolean {
  if (event.key !== "Enter") return false;
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- Safari gives no other sign
  return event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229;
}
