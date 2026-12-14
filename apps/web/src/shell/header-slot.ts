// Purpose: a place in the desktop page header that the page itself fills.
// Logic: the shell keeps the header's element and offers it through a context;
// a page that has its button ready draws it there with a portal, so the button
// exists only while it works (not while the page loads or after a failed load).
// Exports: `HeaderSlot`, the context the shell provides, and `useHeaderSlot`,
// the element to draw into (null on a phone, or before the shell has drawn it).

import { createContext, useContext } from "react";

export const HeaderSlot = createContext<HTMLElement | null>(null);

export function useHeaderSlot() {
  return useContext(HeaderSlot);
}
