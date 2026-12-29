// Purpose: a choice kept on the device, for its settings.
// Logic: kept in localStorage, or in memory when the browser refuses storage;
// every component that shows it updates at once, also after a change in
// another tab (a `storage` event). Of the two values one is the default, and
// choosing it forgets the choice.
// Exports: `storedChoice`, for Handedness and the keyboard shortcuts' switch.

import { useSyncExternalStore } from "react";
import { followOtherTabs } from "./other-tabs.ts";

export function storedChoice<Default extends string, Other extends string>(
  storageKey: string,
  usual: Default,
  other: Other,
) {
  type Choice = Default | Other;
  // This visit's choice, for when the storage throws; undefined while it works.
  let sessionChoice: Choice | undefined;
  const listeners = new Set<() => void>();

  function read(): Choice {
    // A choice this visit wins: the storage may still hold an older value,
    // which a failed write did not change.
    if (sessionChoice !== undefined) return sessionChoice;
    try {
      return localStorage.getItem(storageKey) === other ? other : usual;
    } catch {
      return usual;
    }
  }

  function store(choice: Choice): void {
    try {
      if (choice === usual) {
        localStorage.removeItem(storageKey);
      } else {
        localStorage.setItem(storageKey, choice);
      }
      sessionChoice = undefined;
    } catch {
      sessionChoice = choice;
    }
    listeners.forEach((listener) => {
      listener();
    });
  }

  function subscribe(listener: () => void): () => void {
    listeners.add(listener);
    // Another tab's choice replaces this visit's.
    const stopOtherTabs = followOtherTabs(storageKey, () => {
      sessionChoice = undefined;
      listener();
    });
    // Stryker disable next-line BlockStatement: a missing cleanup leaks a listener, and only a test coupled to the implementation could see it
    return () => {
      // Stryker disable next-line CallExpression: same, the leak is invisible without looking at the listener set
      listeners.delete(listener);
      stopOtherTabs();
    };
  }

  return {
    read,
    store,
    useChoice: () => useSyncExternalStore(subscribe, read),
  };
}
