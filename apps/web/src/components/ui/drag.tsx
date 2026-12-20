// Purpose: the house elements of dragging a row into a new order, and the
// count pill of a row.
// Logic: none; the handle is a 32 × 48 px button with the grip icon that
// neither selects text nor opens iOS's callout on a long press.
// Exports:
// - `DragHandle`: the button a drag starts from, for a sortable row.
// - `DragGrip`: the same grip, drawn only, for a lifted row or a row with no
//   handle.
// - `LiftedRow`: the row that floats under the pointer during a drag.
// - `dragSlot`: the class of the place a dragged row leaves, a dashed slot.
// - `CountPill`: the pill with a row's count, for the catalog's rows.

import type { ButtonHTMLAttributes, ReactNode, Ref } from "react";
import { GripVertical } from "lucide-react";
import { cn } from "@/lib/utils.ts";

const grip =
  "-ml-2 grid h-12 w-8 shrink-0 place-items-center rounded-control text-muted-foreground";
const icon = <GripVertical aria-hidden="true" className="size-5" />;

export function DragHandle({
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  ref?: Ref<HTMLButtonElement>;
}) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        grip,
        "touch-manipulation outline-none select-none no-callout focus-visible:text-foreground focus-visible:ring-3 focus-visible:ring-ring aria-disabled:opacity-50",
        className,
      )}
    >
      {icon}
    </button>
  );
}

export function DragGrip() {
  return <span className={grip}>{icon}</span>;
}

export function LiftedRow({
  className,
  children,
}: {
  // The row's indent.
  className?: string | undefined;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex min-h-13 items-center gap-2 rounded-control bg-card pr-4 text-card-foreground shadow-lg",
        className,
      )}
    >
      {children}
    </div>
  );
}

// The row stays in its place, hidden, inside a dashed outline.
export const dragSlot =
  "rounded-control bg-transparent outline-2 -outline-offset-2 outline-input outline-dashed *:invisible";

export function CountPill({ children }: { children: ReactNode }) {
  return (
    <span
      aria-hidden="true"
      className="shrink-0 rounded-full bg-accent px-2.5 py-0.5 text-sm font-semibold text-accent-foreground tabular-nums"
    >
      {children}
    </span>
  );
}
