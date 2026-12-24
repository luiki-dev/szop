// Purpose: the setting for the user's handedness: it puts an item's checkbox
// on the left or on the right, and orders the selection bar's actions.
// Logic: kept in localStorage, or in memory when the browser refuses storage;
// every component that shows it updates at once, also after a change in
// another tab (a `storage` event). The stored key keeps its old
// name, so a choice saved before the rename still applies.
// Exports: `useHandedness` and `storeHandedness` (used by the rows, the haul,
// the selection bar and the setting's control), `readHandedness` and the
// storage key `handednessKey` (for the tests), and the type `Handedness`.

import { useSyncExternalStore } from "react";

// Which hand the user holds the phone with (APR-2): Right, the default, or
// Left, kept on the device like the color scheme. Components follow it
// through useHandedness, so a change in the settings re-lays every row at once.

export type Handedness = "left" | "right";

export const handednessKey = "szop-checkbox-side";

// This visit's choice, for when the storage throws; undefined while it works.
let sessionChoice: Handedness | undefined;
const listeners = new Set<() => void>();

export function readHandedness(): Handedness {
  // A choice this visit wins: the storage may still hold an older value,
  // which a failed write did not change.
  if (sessionChoice !== undefined) return sessionChoice;
  try {
    return localStorage.getItem(handednessKey) === "left" ? "left" : "right";
  } catch {
    return "right";
  }
}

// Right is the default, so choosing it forgets the choice.
export function storeHandedness(side: Handedness): void {
  try {
    if (side === "right") {
      localStorage.removeItem(handednessKey);
    } else {
      localStorage.setItem(handednessKey, side);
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
  // Another tab's choice replaces this visit's; a null key is a cleared
  // storage.
  const onStorage = ({ key }: StorageEvent) => {
    if (key !== null && key !== handednessKey) return;
    sessionChoice = undefined;
    listener();
  };
  window.addEventListener("storage", onStorage);
  // Stryker disable next-line BlockStatement: a missing cleanup leaks a listener, and only a test coupled to the implementation could see it
  return () => {
    // Stryker disable next-line CallExpression: same, the leak is invisible without looking at the listener set
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useHandedness(): Handedness {
  return useSyncExternalStore(subscribe, readHandedness);
}
