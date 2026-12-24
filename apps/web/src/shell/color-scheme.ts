// Purpose: the setting System, Light or Dark.
// Logic: keeps it in localStorage and sets the class "dark" on the page.
// public/color-scheme.js does the same before the app loads, and the two must
// stay in step.
// A choice made in another tab arrives as a `storage` event.
// Exports: `useColorScheme` (used by the setting's control),
// `followSystemColorScheme` (used by main.tsx), `readColorScheme`,
// `storeColorScheme`, `applyColorScheme` and the constants `storageKey` and
// `darkQuery` (for the tests), and the type `ColorScheme`.

// The user's color scheme (APR-1; ADR 0049): System, the default, Light or
// Dark, kept on the device. Dark mode is the class "dark" on <html>, which
// Tailwind's dark: variant and the dark roles in index.css follow.
//
// public/color-scheme.js applies the same rules before the first paint, since
// it must run before this bundle; the two are kept in step by hand.

import { useSyncExternalStore } from "react";

export type ColorScheme = "system" | "light" | "dark";

export const storageKey = "szop-color-scheme";
export const darkQuery = "(prefers-color-scheme: dark)";

// The choice of this visit, for when the storage throws (private mode,
// blocked site data): the control and the listeners read it, so the choice
// holds until the page is closed. Undefined while the storage works.
let sessionChoice: ColorScheme | undefined;
const listeners = new Set<() => void>();

// A stored value other than light or dark means System. A choice this visit
// wins: a failed write left an older value in the storage.
export function readColorScheme(): ColorScheme {
  if (sessionChoice !== undefined) return sessionChoice;
  try {
    const stored = localStorage.getItem(storageKey);
    return stored === "light" || stored === "dark" ? stored : "system";
  } catch {
    return "system";
  }
}

// System is the default, so choosing it forgets the choice. A storage that
// throws keeps it for this visit only.
export function storeColorScheme(choice: ColorScheme): void {
  try {
    if (choice === "system") {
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

export function applyColorScheme(choice: ColorScheme): void {
  const dark =
    choice === "dark" || (choice === "system" && matchMedia(darkQuery).matches);
  document.documentElement.classList.toggle("dark", dark);
}

// Calls `listener` when another tab changes the choice, which then replaces
// this visit's. A null key is a cleared storage. Returns the unsubscribe.
function followOtherTabs(listener: () => void): () => void {
  const onStorage = ({ key }: StorageEvent) => {
    if (key !== null && key !== storageKey) return;
    sessionChoice = undefined;
    listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener("storage", onStorage);
  };
}

// The page follows, at once and whatever is on screen, a change of the system
// setting while the choice is System, and a choice made in another tab.
// Returns the unsubscribe.
export function followSystemColorScheme(): () => void {
  const list = matchMedia(darkQuery);
  const onChange = () => {
    applyColorScheme(readColorScheme());
  };
  list.addEventListener("change", onChange);
  const stopOtherTabs = followOtherTabs(onChange);
  return () => {
    list.removeEventListener("change", onChange);
    stopOtherTabs();
  };
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const stopOtherTabs = followOtherTabs(listener);
  // Stryker disable next-line BlockStatement: a missing cleanup leaks a listener, and only a test coupled to the implementation could see it
  return () => {
    // Stryker disable next-line CallExpression: same, the leak is invisible without looking at the listener set
    listeners.delete(listener);
    stopOtherTabs();
  };
}

function choose(choice: ColorScheme): void {
  storeColorScheme(choice);
  applyColorScheme(choice);
}

export function useColorScheme(): [ColorScheme, (next: ColorScheme) => void] {
  return [useSyncExternalStore(subscribe, readColorScheme), choose];
}
