// Purpose: the phone's menu in its drawer, a piece of its own that the frame
// loads on demand (drawer-piece.ts).
// Logic: none.
// Exports: `MenuDrawer`, for the app's frame.

import { t } from "@lingui/core/macro";
import type { RefObject } from "react";
import { Sheet, SheetContent } from "@/components/ui/sheet.tsx";
import { Menu } from "./menu.tsx";

export function MenuDrawer({
  open,
  onOpenChange,
  trigger,
  drawerRef,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  // ☰, where the focus goes back to.
  trigger: RefObject<HTMLButtonElement | null>;
  drawerRef: RefObject<HTMLElement | null> | undefined;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        title={t`Menu`}
        closeLabel={t`Close menu`}
        className="w-menu"
        finalFocus={trigger}
      >
        <nav
          ref={drawerRef}
          aria-label={t`Menu`}
          className="h-full overflow-y-auto"
        >
          <Menu
            onNavigate={() => {
              onOpenChange(false);
            }}
          />
        </nav>
      </SheetContent>
    </Sheet>
  );
}
