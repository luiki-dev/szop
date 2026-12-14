// Purpose: the setting that puts an item's checkbox on the left or on the
// right.
// Logic: kept in localStorage, or in memory when the browser refuses storage;
// every component that shows it updates at once.
// Exports: `useCheckboxSide` and `storeCheckboxSide` (used by the list page and
// the setting's control), `readCheckboxSide` and the storage key
// `checkboxSideKey` (for the tests), and the type `CheckboxSide`.

import { useSyncExternalStore } from "react";

// Which side of a row the checkbox sits on (APR-2): Right, the default, or
// Left, kept on the device like the color scheme. Components follow it
// through useCheckboxSide, so a change in the menu re-lays every row at once.

export type CheckboxSide = "left" | "right";

export const checkboxSideKey = "szop-checkbox-side";

// This visit's choice, for when the storage throws; undefined while it works.
let sessionChoice: CheckboxSide | undefined;
const listeners = new Set<() => void>();

export function readCheckboxSide(): CheckboxSide {
  // A choice this visit wins: the storage may still hold an older value,
  // which a failed write did not change.
  if (sessionChoice !== undefined) return sessionChoice;
  try {
    return localStorage.getItem(checkboxSideKey) === "left" ? "left" : "right";
  } catch {
    return "right";
  }
}

// Right is the default, so choosing it forgets the choice.
export function storeCheckboxSide(side: CheckboxSide): void {
  try {
    if (side === "right") {
      localStorage.removeItem(checkboxSideKey);
    } else {
      localStorage.setItem(checkboxSideKey, side);
    }
    sessionChoice = undefined;
  } catch {
    sessionChoice = side;
  }
  listeners.forEach((listener) => {
    listener();
  });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  // Stryker disable next-line BlockStatement: a missing cleanup leaks a listener, and only a test coupled to the implementation could see it
  return () => {
    // Stryker disable next-line CallExpression: same, the leak is invisible without looking at the listener set
    listeners.delete(listener);
  };
}

export function useCheckboxSide(): CheckboxSide {
  return useSyncExternalStore(subscribe, readCheckboxSide);
}
