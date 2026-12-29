// Purpose: where the focus goes when an item's window closes.
// Logic: back to the item, with its ring only when the item was opened from the
// keyboard (#415); browsers show it after a field had focus. With the row gone,
// to the fallback, else the add bar after the keyboard, else the page.
// Exports: `focusAfterItem`, what the `finalFocus` of item-window.tsx calls.

import type { RefObject } from "react";

export function focusAfterItem({
  itemId,
  opener,
  ringOnClose,
  removed,
  fallbackFocus,
}: {
  itemId: string;
  opener: HTMLElement;
  ringOnClose: boolean;
  // True once the window itself removed the item.
  removed?: RefObject<boolean>;
  // Where the focus goes when the item is gone, in place of the add bar or the
  // page: a window over another (the haul's drawer) keeps it inside.
  fallbackFocus?: (() => HTMLElement | null) | undefined;
}) {
  const refocus = () => {
    // A category change may move the item to another card and Remove takes it
    // away, both once the list has been redrawn: look the row up again, and
    // with none left take the add bar after the keyboard (no phone keyboard to
    // raise), else the page, so a tap never opens one. Over the drawer, only a
    // row in it counts: an item put back stands behind it.
    const fallback = fallbackFocus?.();
    const row = removed?.current
      ? null
      : opener.isConnected
        ? opener
        : (
            fallback?.closest("[role=dialog]") ?? document
          ).querySelector<HTMLElement>(`[data-item-id="${itemId}"]`);
    const target =
      row ??
      fallback ??
      (ringOnClose
        ? document.querySelector<HTMLElement>("[data-add-bar]")
        : null) ??
      document.querySelector<HTMLElement>("main");
    // The item may hold the focus already, and focusing it again would keep
    // its ring as it is.
    target?.blur();
    target?.focus({ focusVisible: ringOnClose });
  };
  refocus();
  // The list is drawn again after this: a row that held the focus is gone.
  requestAnimationFrame(() => {
    const focused = document.activeElement;
    // React gives the focus back to a removed item's row while it is still drawn.
    if (focused === document.body || (removed?.current && focused === opener))
      refocus();
  });
  // Stryker disable next-line BooleanLiteral: `true` lets Base UI move the focus itself; whether the ring shows is the browser's focus-visible rule, which jsdom lacks (E2E "ITM-6.1: closing Edit item gives the focus back to the item, with a ring only when it was opened from the keyboard (#415)")
  return false;
}
