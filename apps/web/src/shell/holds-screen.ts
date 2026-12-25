// Purpose: which change on its way holds the screen.
// Logic: every one does, except a mutation flagged `meta.mayLeave`, whose
// failure is told by a message that shows on any screen (NET-1.8).
// Exports: `holdsScreen`, the filter of `isMutating` for the shell's blocker,
// the list screen's ← and the add bar's catalog link.

import type { Mutation } from "@tanstack/react-query";

export const holdsScreen = (mutation: Mutation) => !mutation.meta?.mayLeave;
