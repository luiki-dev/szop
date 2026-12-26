// Purpose: what can be done with a row, said once by its page.
// Logic: a page gives the actions of a row by the row's ID while it is drawn;
// the keyboard's letters run them, and the row's menu (M at the row, or a
// row's own ⋮) lists them. In the menu an action runs once the menu has
// closed, so a window it opens gives the focus back to the row.
// Exports:
// - `RowAction`: one action.
// - `useRowActions`: the page's side.
// - `rowActions`: the keyboard's side.
// - `runAction`: runs one, and moves the focus when the row goes.
// - `RowActionItems`: the entries, for a menu.
// - `RowMenu`: the menu M opens.

import { useLayoutEffect, useRef, type ReactNode } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu.tsx";
import { shortcuts, type ShortcutId } from "./shortcuts.ts";
import { stopsIn, topPopup } from "./stops.ts";

export interface RowAction {
  // A shortcut's ID, or any other name.
  id: string;
  label: string;
  icon: ReactNode;
  // `opener` is where the focus returns after a window.
  run: (opener: HTMLElement) => void;
  off?: boolean;
  destructive?: boolean;
  // The row leaves its place at once, so the focus goes on to the next.
  leaves?: boolean;
  // A line above the entry.
  apart?: boolean;
}

type ActionsOf = (rowId: string) => RowAction[] | undefined;

const sources = new Set<ActionsOf>();

export function useRowActions(actionsOf: ActionsOf) {
  // On every render, so the actions are always those of the page as drawn.
  useLayoutEffect(() => {
    sources.add(actionsOf);
    return () => {
      sources.delete(actionsOf);
    };
  });
}

export function rowActions(rowId: string): RowAction[] {
  for (const actionsOf of sources) {
    const actions = actionsOf(rowId);
    if (actions) return actions;
  }
  return [];
}

// The focus is on the next row at once, else the previous, else the page
// (KEY-1.8).
export function runAction(action: RowAction, main: HTMLElement) {
  if (action.off) return;
  const { rows } = stopsIn(topPopup(), false);
  const at = rows.indexOf(main);
  const next = rows[at + 1] ?? rows[at - 1];
  action.run(main);
  if (action.leaves) (next ?? document.querySelector("main"))?.focus();
}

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
