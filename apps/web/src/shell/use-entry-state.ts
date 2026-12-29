// Purpose: state that a history entry remembers, so Back finds a page as it
// was.
// Logic: keeps the value in sessionStorage under the entry's key, as the
// router's scroll restoration does with the scroll position, and the path,
// since a tab's first entry always has the key "default". A new entry (a link
// to the same page) starts from the initial value, as does a stored value of
// the wrong shape (another version of the app wrote it). Storage that cannot be
// read or written leaves plain state.
// Exports: `useEntryState`, for pages whose search or open parts must survive
// a visit elsewhere.

import { useState, type SetStateAction } from "react";
import { useLocation } from "react-router";

const storageKey = (entry: string, name: string) =>
  `szop-entry-state:${entry}:${name}`;

type Guard<T> = (value: unknown) => value is T;

function read<T>(entry: string, name: string, initial: T, valid: Guard<T>): T {
  try {
    const stored = sessionStorage.getItem(storageKey(entry, name));
    // Stryker disable next-line ConditionalExpression: `null` parses to `null`, which a guard refuses or which is the initial value
    if (stored === null) return initial;
    const value: unknown = JSON.parse(stored);
    return valid(value) ? value : initial;
  } catch {
    return initial;
  }
}

// The value must survive JSON: no Set or Map.
export function useEntryState<T>(
  name: string,
  initial: T,
  valid: Guard<T>,
): [T, (value: SetStateAction<T>) => void] {
  const location = useLocation();
  const entry = `${location.key}:${location.pathname}`;
  // Stryker disable next-line ObjectLiteral: a state of no entry is read again below
  const [state, setState] = useState(() => ({
    entry,
    value: read(entry, name, initial, valid),
  }));
  let current = state;
  if (state.entry !== entry) {
    current = { entry, value: read(entry, name, initial, valid) };
    setState(current);
  }

  function set(action: SetStateAction<T>) {
    setState((previous) => {
      const base =
        previous.entry === entry
          ? previous.value
          : read(entry, name, initial, valid);
      const value =
        typeof action === "function"
          ? (action as (value: T) => T)(base)
          : action;
      try {
        sessionStorage.setItem(storageKey(entry, name), JSON.stringify(value));
      } catch {
        // Plain state is all that is left.
      }
      return { entry, value };
    });
  }
  return [current.value, set];
}
