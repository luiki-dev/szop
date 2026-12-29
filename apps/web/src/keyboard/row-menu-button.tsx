// Purpose: a row's ⋮, which opens the menu of the row's actions by a click.
// Logic: the same menu M opens (row-menu.tsx), with the actions the row's page
// gives. It loads with the first click: the first screen has no room for it
// (NFR-3). A menu that does not load leaves the button as it was.
// Exports: `RowMenuButton`, for the rows of Lists, Archive and Templates.

import { MoreVertical } from "lucide-react";
import { useState } from "react";
import { t } from "@lingui/core/macro";
import { Button } from "@/components/ui/button.tsx";

export function RowMenuButton({ name }: { name: string }) {
  const [button, setButton] = useState<HTMLElement | null>(null);
  const [state, setState] = useState<"open" | "closing">();
  const [overlays, setOverlays] = useState<typeof import("./overlays.ts")>();
  return (
    <>
      <Button
        ref={setButton}
        variant="ghost"
        size="icon"
        aria-label={t`${{ name }} actions`}
        aria-haspopup="menu"
        aria-expanded={state === "open"}
        // Above the row's link, which covers the whole row.
        className="relative shrink-0"
        onClick={() => {
          setState("open");
          void import("./overlays.ts").then(setOverlays, () => {
            setState(undefined);
          });
        }}
      >
        <MoreVertical aria-hidden="true" />
      </Button>
      {overlays && button && state && (
        <overlays.RowMenu
          main={button}
          align="end"
          open={state === "open"}
          onClose={() => {
            setState("closing");
          }}
          onClosed={() => {
            setState(undefined);
          }}
        />
      )}
    </>
  );
}
