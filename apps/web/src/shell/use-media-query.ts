// Purpose: the React hook that tells whether a CSS media query matches, and
// keeps watching it.
// Logic: subscribes to the browser's matchMedia.
// Exports: `useMediaQuery`, and the three queries the app asks: `desktopQuery`
// (a wide screen), `coarseQuery` (a touch screen) and `reducedMotionQuery` (the
// system asks for less motion). Used by every part that differs between them.

import { useCallback, useSyncExternalStore } from "react";

// Tailwind's lg breakpoint: from here the menu is a sidebar, below it a
// drawer (visual-design.md, section 5).
export const desktopQuery = "(min-width: 64rem)";

// A touch screen: the long press that starts selecting lists works only here.
export const coarseQuery = "(pointer: coarse)";

// The system asks for less motion: the shell then starts no view transition.
export const reducedMotionQuery = "(prefers-reduced-motion: reduce)";

// Whether a media query matches now, re-rendering when that changes.
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = matchMedia(query);
      list.addEventListener("change", onChange);
      return () => {
        list.removeEventListener("change", onChange);
      };
    },
    [query],
  );
  return useSyncExternalStore(subscribe, () => matchMedia(query).matches);
}
