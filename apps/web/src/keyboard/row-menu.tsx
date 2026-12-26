// Purpose: the menu of a row's actions.
// Logic: lists what the row's page gives (row-actions.tsx), each with its
// letter. An action runs once the menu has closed, so a window it opens gives
// the focus back to the row.
// Exports: `RowActionItems`, the entries, for a row's own ⋮; `RowMenu`, the
// menu M opens at the row.

import { useRef } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu.tsx";
import { rowActions, runAction, type RowAction } from "./row-actions.tsx";
import { shortcuts, type ShortcutId } from "./shortcuts.ts";

const isShortcut = (id: string): id is ShortcutId => id in shortcuts;

export function RowActionItems({
  actions,
  onChoose,
}: {
  actions: readonly RowAction[];
  onChoose: (action: RowAction) => void;
}) {
  return actions.map((action) => (
    <div key={action.id} role="presentation">
      {action.apart && <DropdownMenuSeparator />}
      <DropdownMenuItem
        {...(isShortcut(action.id) && { shortcut: action.id })}
        disabled={action.off ?? false}
        {...(action.destructive && {
          className: "text-destructive data-highlighted:text-destructive",
        })}
        onClick={() => {
          onChoose(action);
        }}
      >
        {action.icon}
        {action.label}
      </DropdownMenuItem>
    </div>
  ));
}

export function RowMenu({
  main,
  open,
  onClose,
  onClosed,
}: {
  // The row's main control: the menu stands at it, and the focus returns to it.
  main: HTMLElement;
  open: boolean;
  onClose: () => void;
  onClosed: () => void;
}) {
  const chosen = useRef<RowAction | null>(null);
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
        align="start"
        finalFocus={() => (chosen.current?.leaves ? false : main)}
      >
        <RowActionItems
          actions={rowActions(rowId)}
          onChoose={(action) => {
            chosen.current = action;
          }}
        />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
