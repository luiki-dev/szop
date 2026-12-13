// Purpose: the row of buttons that ends a form or a dialog.
// Logic: the layout only: on a phone the buttons are stacked with the main one
// first; on a desktop they stand in one row, with a side action at the left.
// Exports: `ActionRow`, for the forms and dialogs of the registration, import
// and list screens.

import {
  cloneElement,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from "react";
import { cn } from "@/lib/utils.ts";
import { desktopQuery, useMediaQuery } from "../../shell/use-media-query.ts";

// The buttons of a form or an overlay (ADR 0086, decision 12). Phone: the main
// button, then Cancel, stacked at full width 8 px apart, the side action
// centered below. Desktop: one row at the right, Cancel then the main button,
// the side action at the far left. No divider.
// A phone's button is full width through its own class, not through a
// descendant rule, so Button's busy look can tell (ADR 0086, decision 2).
function wide(node: ReactNode) {
  if (!isValidElement<{ className?: string }>(node)) return node;
  return cloneElement(node as ReactElement<{ className?: string }>, {
    className: cn(node.props.className, "w-full"),
  });
}

export function ActionRow({
  primary,
  cancel,
  side,
}: {
  primary: ReactNode;
  cancel?: ReactNode;
  side?: ReactNode;
}) {
  const desktop = useMediaQuery(desktopQuery);
  if (desktop) {
    return (
      <div className="flex items-center justify-end gap-2">
        {side && <div className="mr-auto">{side}</div>}
        {cancel}
        {primary}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      {wide(primary)}
      {wide(cancel)}
      {side && <div className="flex justify-center">{side}</div>}
    </div>
  );
}
