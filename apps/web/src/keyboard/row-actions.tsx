// Purpose: what can be done with a row, said once by its page.
// Logic: a page gives the actions of a row by the row's ID while it is drawn;
// the keyboard's letters run them, and the row's menu (row-menu.tsx) lists
// them. From the menu an action runs once the menu has closed, unless it needs
// the user's own click or tap (`gesture`).
// Exports:
// - `RowAction`: one action.
// - `useRowActions`: the page's side.
// - `rowActions`: the keyboard's side.
// - `runAction`: runs one, and moves the focus when the row goes.

import { useLayoutEffect, type ReactNode } from "react";
import { currentRow, stopsIn } from "./stops.ts";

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
  // One of the entries that show which holds: ticked or not.
  checked?: boolean;
  // The browser allows it only within a click or a tap, as copying is, so the
  // menu runs it from the entry's own click instead of after closing.
  gesture?: boolean;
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
// (KEY-1.8). `opener` is the row's main control or its ⋮.
export function runAction(action: RowAction, opener: HTMLElement) {
  if (action.off) return;
  // The window the row is in, not the one on top: the row's own menu may still
  // be drawn as open.
  const { rows } = stopsIn(opener.closest<HTMLElement>("[role=dialog]"), false);
  const at = rows.findIndex((one) => currentRow(one) === currentRow(opener));
  const next = rows[at + 1] ?? rows[at - 1];
  action.run(opener);
  if (action.leaves) (next ?? document.querySelector("main"))?.focus();
}
