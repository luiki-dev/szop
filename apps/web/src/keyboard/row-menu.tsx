// Purpose: the menu of a row's actions.
// Logic: lists what the row's page gives (row-actions.tsx), each with its
// letter. An action runs once the menu has closed, so a window it opens gives
// the focus back to the row, or to its ⋮. One with `gesture` runs from the
// entry's own click instead: a browser lets it copy only there. A menu whose
// row disappears goes with it.
// Exports: `RowActionItems`, the entries, for a row's own ⋮; `RowMenu`, the
// menu M opens at the row and row-menu-button.tsx at its ⋮.

import { useEffect, useEffectEvent, useRef } from "react";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu.tsx";
import { rowActions, runAction, type RowAction } from "./row-actions.tsx";
import { shortcuts, type ShortcutId } from "./shortcuts.ts";

const isShortcut = (id: string): id is ShortcutId => id in shortcuts;

export function RowActionItems({
  actions,
  opener,
  onChoose,
}: {
  actions: readonly RowAction[];
  // The row's main control or its ⋮.
  opener: () => HTMLElement | null;
  // The entry to run once the menu has closed.
  onChoose: (action: RowAction) => void;
}) {
  const choose = (action: RowAction) => {
    if (!action.gesture) {
      onChoose(action);
      return;
    }
    const from = opener();
    if (from) runAction(action, from);
  };
  return actions.map((action) => (
    <div key={action.id} role="presentation">
      {action.apart && <DropdownMenuSeparator />}
      {action.checked !== undefined ? (
        <DropdownMenuCheckboxItem
          checked={action.checked}
          disabled={action.off ?? false}
          closeOnClick
          onClick={() => {
            choose(action);
          }}
        >
          {action.label}
        </DropdownMenuCheckboxItem>
      ) : (
        <DropdownMenuItem
          {...(isShortcut(action.id) && { shortcut: action.id })}
          disabled={action.off ?? false}
          {...(action.destructive && {
            className: "text-destructive data-highlighted:text-destructive",
          })}
          onClick={() => {
            choose(action);
          }}
        >
          {action.icon}
          {action.label}
        </DropdownMenuItem>
      )}
    </div>
  ));
}

export function RowMenu({
  main,
  align = "start",
  open,
  onClose,
  onClosed,
}: {
  // The row's main control or its ⋮: the menu stands at it, and the focus
  // returns to it.
  main: HTMLElement;
  align?: "start" | "end";
  open: boolean;
  onClose: () => void;
  onClosed: () => void;
}) {
  const chosen = useRef<RowAction | null>(null);
  // The row is gone, or drawn anew elsewhere: another person's change.
  const closeWithRow = useEffectEvent(() => {
    if (!main.isConnected) onClosed();
  });
  useEffect(() => {
    const observer = new MutationObserver(closeWithRow);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
    };
  }, []);
  const rowId = main.closest<HTMLElement>("[data-row]")?.dataset["row"] ?? "";
  return (
    <DropdownMenu
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      onOpenChangeComplete={(next) => {
        if (next) return;
        onClosed();
        if (chosen.current) runAction(chosen.current, main);
      }}
    >
      <DropdownMenuContent
        anchor={main}
        align={align}
        finalFocus={() =>
          // A field that took the focus while the menu was closing keeps it,
          // as the link to copy by hand does (a `gesture` action).
          chosen.current?.leaves ||
          document.activeElement instanceof HTMLInputElement
            ? false
            : main
        }
      >
        <RowActionItems
          actions={rowActions(rowId)}
          opener={() => main}
          onChoose={(action) => {
            chosen.current = action;
          }}
        />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
