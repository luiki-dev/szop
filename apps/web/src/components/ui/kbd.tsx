// Purpose: a key of the keyboard, as it looks on one.
// Logic: none, only styling.
// Exports: `Kbd`, for the strip of the screens' shortcuts, the menus' entries,
// the ? window and the labels on the controls.

import type { ComponentProps } from "react";
import { cn } from "@/lib/utils.ts";

export function Kbd({ className, ...props }: ComponentProps<"kbd">) {
  return (
    <kbd
      className={cn(
        "inline-block min-w-5.5 rounded-md border border-input bg-muted px-1.5 text-center font-sans text-xs leading-5 font-bold text-foreground",
        className,
      )}
      {...props}
    />
  );
}
