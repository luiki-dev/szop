// Purpose: the setting that asks for a quantity after a pick in the add field.
// Logic: kept in localStorage, or in memory when the browser refuses storage;
// only the on state is stored, and every component that shows it updates at
// once.
// Exports: `useAskQuantity` and `storeAskQuantity` (used by the list page),
// `readAskQuantity` and the storage key `askQuantityKey` (for the tests).

import { useSyncExternalStore } from "react";

// Off by default (ITM-2.8). Choosing off forgets the choice, as the checkbox
// side does for its default.

export const askQuantityKey = "szop-ask-quantity";

// This visit's choice, for when the storage throws; undefined while it works.
let sessionChoice: boolean | undefined;
const listeners = new Set<() => void>();

export function readAskQuantity(): boolean {
  // A choice this visit wins: the storage may still hold an older value,
  // which a failed write did not change.
  if (sessionChoice !== undefined) return sessionChoice;
  try {
    return localStorage.getItem(askQuantityKey) === "on";
  } catch {
    return false;
  }
}

// Off is the default, so choosing it forgets the choice.
export function storeAskQuantity(on: boolean): void {
  try {
    if (on) {
      localStorage.setItem(askQuantityKey, "on");
    } else {
      localStorage.removeItem(askQuantityKey);
    }
    sessionChoice = undefined;
  } catch {
    sessionChoice = on;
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

export function useAskQuantity(): boolean {
  return useSyncExternalStore(subscribe, readAskQuantity);
}
