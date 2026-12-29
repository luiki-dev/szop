// Purpose: a word between two ways to go on, with a line on each side.
// Logic: none.
// Exports: `OrDivider`, for the join page and /design.

import type { ReactNode } from "react";

export function OrDivider({ children }: { children: ReactNode }) {
  return (
    <p className="mt-2 flex items-center gap-2 text-sm text-muted-foreground before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">
      {children}
    </p>
  );
}
