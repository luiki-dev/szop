// Purpose: keeps the keyboard's place on the page when a window closes.
// Logic: a closing window gives the focus back to what opened it. When that is
// gone, or off because the connection is lost, nothing holds the focus, and the
// page's <main> takes it.
// Exports: `FocusFallback`, drawn inside each window that asks or edits.

import { useEffect } from "react";

export function FocusFallback() {
  useEffect(
    () => () => {
      // After the window's own return of the focus and its second try.
      requestAnimationFrame(() => {
        if (document.activeElement === document.body)
          document
            .querySelector<HTMLElement>("main")
            ?.focus({ preventScroll: true });
      });
    },
    [],
  );
  return null;
}
