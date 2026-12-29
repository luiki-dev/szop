// Purpose: the panel above the add field: a text, buttons for it, and ✕.
// Logic: on a phone the buttons stand under the text and ✕; on a desktop all
// stand in one row, ✕ last. Esc on a button closes it, and a press does not
// take the focus from the field.
// Exports: `BarPanel`, for the add bar.

import { X } from "lucide-react";
import type { ReactNode } from "react";
import { t } from "@lingui/core/macro";
import { Button } from "@/components/ui/button.tsx";
import { desktopQuery, useMediaQuery } from "../../shell/use-media-query.ts";

export function BarPanel({
  children,
  actions,
  onClose,
}: {
  children: ReactNode;
  // An `ActionRow`.
  actions?: ReactNode;
  onClose: () => void;
}) {
  const desktop = useMediaQuery(desktopQuery);
  return (
    <div
      // On a phone the keyboard stays open.
      onMouseDown={(event) => {
        event.preventDefault();
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        onClose();
      }}
      className="flex flex-col gap-2.5 rounded-surface bg-card p-3.5 text-card-foreground"
    >
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1 wrap-anywhere">{children}</div>
        {desktop && actions}
        <Button
          variant="ghost"
          size="icon"
          aria-label={t`Close`}
          onClick={onClose}
        >
          <X aria-hidden="true" />
        </Button>
      </div>
      {!desktop && actions}
    </div>
  );
}
