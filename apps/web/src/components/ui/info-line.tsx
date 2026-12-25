// Purpose: a quiet note with an icon, that says what a form will do.
// Logic: none: an icon and a line of muted text side by side, no box.
// Exports: `InfoLine`, for the New list page's copy line, the password forms
// and the like.

import type { ReactNode } from "react";

// 14 px muted text with a 16 px icon at its first line (PH-25's mockup 4.4).
export function InfoLine({
  icon,
  children,
}: {
  icon: ReactNode;
  children: string;
}) {
  return (
    <p className="flex items-start gap-2 text-sm text-muted-foreground">
      <span aria-hidden="true" className="mt-0.5 shrink-0 [&>svg]:size-4">
        {icon}
      </span>
      {children}
    </p>
  );
}
