// Purpose: a row that another person's change takes away, or draws anew in
// another card, while it has the focus does not lose the focus to nowhere.
// Logic: remembers the row the focus was last on, or its open menu, and the
// rows around it. Once the row is gone and nothing has the focus, the same item
// takes it where it stands now, else the next one, else the previous, else the
// window or the page. The page does not scroll.
// Exports: `useRowFocus`, for the pages of a list and of Lists, and
// `rowsFrom`, the order in which the focus tries the rows, also for Lists.

import { useLayoutEffect } from "react";
import { currentRow, topPopup } from "../keyboard/stops.ts";

const idOf = (row: HTMLElement) => String(row.dataset["row"]);

// The row itself, the ones after it, then the ones before it, nearest first.
export function rowsFrom(ids: string[], id: string) {
  const at = ids.indexOf(id);
  return [...ids.slice(at), ...ids.slice(0, at).reverse()];
}

export function useRowFocus() {
  // A layout effect: its cleanup runs before the leaving of the page is seen as
  // the going of its rows.
  useLayoutEffect(() => {
    let last: { row: HTMLElement; ids: string[] } | null = null;

    const remember = ({ target }: FocusEvent) => {
      if (!(target instanceof Element)) return;
      const row = currentRow(target);
      if (!row) {
        // A row's menu, and a window that takes the focus its row has lost.
        if (!target.closest("[role=menu]") && target !== topPopup())
          last = null;
        return;
      }
      const scope = row.closest("[role=dialog]") ?? document;
      const ids = [...scope.querySelectorAll<HTMLElement>("[data-row]")].map(
        idOf,
      );
      last = { row, ids: rowsFrom(ids, idOf(row)) };
    };

    const restore = () => {
      if (!last || last.row.isConnected) return;
      const popup = topPopup();
      const active = document.activeElement;
      // A row's open menu goes first (row-menu.tsx).
      if (popup?.role === "menu") return;
      if (active !== document.body && active !== popup) return;
      const scope = popup ?? document;
      const next = last.ids
        .map((id) =>
          scope.querySelector<HTMLElement>(
            `[data-row="${id}"] [data-row-main]`,
          ),
        )
        .find((main) => main !== null);
      last = null;
      (next ?? popup ?? document.querySelector("main"))?.focus({
        preventScroll: true,
      });
    };

    const observer = new MutationObserver(restore);
    observer.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("focusin", remember);
    return () => {
      observer.disconnect();
      window.removeEventListener("focusin", remember);
    };
  }, []);
}
