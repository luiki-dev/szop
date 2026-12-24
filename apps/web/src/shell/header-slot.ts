// Purpose: a place in the page header that the page itself fills, and the
// header's mode (`useHeaderMode`).
// Logic: the shell keeps the header's element and offers it through a context;
// a page draws its button there with a portal, and so decides itself in which of
// its states the button is there.
// Exports: `HeaderSlot`, the context the shell provides, and `useHeaderSlot`,
// the element to draw into (before the shell has drawn it, null). The slot is
// in the title row on a phone too. A page in a mode (the category mode) asks
// the frame for a tinted title row with the mode's name, no ☰, by
// `useHeaderMode`.

import { createContext, useContext, useEffect } from "react";

export const HeaderSlot = createContext<HTMLElement | null>(null);

export function useHeaderSlot() {
  return useContext(HeaderSlot);
}

export const HeaderModeSetter = createContext<(label: string | null) => void>(
  () => undefined,
);

// While `label` is set, the title row is tinted and says it instead of the
// title.
export function useHeaderMode(label: string | null) {
  const set = useContext(HeaderModeSetter);
  useEffect(() => {
    set(label);
    return () => {
      set(null);
    };
  }, [set, label]);
}
