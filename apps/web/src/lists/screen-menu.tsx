// Purpose: the ⋮ menu of a list's or a template's screen.
// Logic: its entries stay drawn while it is closed, so the keyboard's letters
// reach them (KEY-2.3). What an entry opens waits until the menu has closed
// and then keeps the focus; run by its letter, with no menu open, it opens at
// once.
// Exports: `ScreenMenu`, for the list page and the template page.

import { MoreVertical } from "lucide-react";
import { useRef, type ReactNode, type RefObject } from "react";
import { t } from "@lingui/core/macro";
import { Button } from "@/components/ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";

export function ScreenMenu({
  triggerRef,
  children,
}: {
  triggerRef?: RefObject<HTMLButtonElement | null>;
  // `after` wraps what must wait for the menu to close.
  children: (after: (run: () => void) => () => void) => ReactNode;
}) {
  const own = useRef<HTMLButtonElement>(null);
  const trigger = triggerRef ?? own;
  const open = useRef(false);
  const chosen = useRef<(() => void) | null>(null);
  const handedOver = useRef(false);
  return (
    <DropdownMenu
      onOpenChange={(next) => {
        if (!next) return;
        open.current = true;
        handedOver.current = false;
      }}
      onOpenChangeComplete={(next) => {
        if (next) return;
        open.current = false;
        const run = chosen.current;
        chosen.current = null;
        if (!run) return;
        // A window gives the focus back to where it was as the window opened.
        trigger.current?.focus();
        run();
      }}
    >
      <DropdownMenuTrigger
        ref={trigger}
        data-shortcut="screen-menu"
        render={
          <Button
            variant="ghost"
            size="icon"
            aria-label={t`List actions`}
            className="shrink-0"
          />
        }
      >
        <MoreVertical aria-hidden="true" />
      </DropdownMenuTrigger>
      {/* What was chosen has the focus; otherwise it goes back to ⋮. */}
      <DropdownMenuContent
        keepMounted
        data-screen-menu
        finalFocus={() => !handedOver.current}
      >
        {children((run) => () => {
          if (!open.current) {
            run();
            return;
          }
          chosen.current = run;
          handedOver.current = true;
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
