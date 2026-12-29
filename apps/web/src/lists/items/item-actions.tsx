// Purpose: what the keyboard and the row's menu can do with a list's item.
// Logic: checks it, or puts it back when it is in the cart, and removes it,
// unless the person may not; the page then offers the Undo. A template's item
// has no check. Offline these
// are off. A row with ↗ can open its link too, also offline. Draws nothing.
// Exports: `ItemActions`, drawn beside each item's row by the cards and by the
// cart's drawer.

import { ExternalLink, ShoppingCart, Trash2, Undo2 } from "lucide-react";
import { t } from "@lingui/core/macro";
import type { ListItem } from "@szop/shared";
import { useRowActions, type RowAction } from "../../keyboard/row-actions.tsx";
import { useOnline } from "../../shell/use-online.ts";
import { useRemoveItem, useUpdateItem } from "../use-items.ts";

export function ItemActions({
  listId,
  item,
  template = false,
  onRemoved,
}: {
  listId: string;
  item: ListItem;
  template?: boolean;
  // None when the person may not remove: then there is no such action.
  onRemoved: ((item: ListItem) => void) | undefined;
}) {
  const update = useUpdateItem(listId, item.id);
  const remove = useRemoveItem(listId, item.id);
  const off = !useOnline();
  useRowActions((rowId) => {
    if (rowId !== item.id) return undefined;
    const inCart = item.checkedAt !== null;
    const check: RowAction = {
      id: "check",
      label: inCart ? t`Put back` : t`Put in the cart`,
      icon: inCart ? (
        <Undo2 aria-hidden="true" />
      ) : (
        <ShoppingCart aria-hidden="true" />
      ),
      off,
      leaves: true,
      run: () => {
        update.mutate({ checked: !inCart });
      },
    };
    // The row's ↗ (item-row.tsx); a row of the cart has none.
    const link = document.querySelector<HTMLElement>(
      `[data-row="${item.id}"] [data-open-link]`,
    );
    const open: RowAction | undefined = link
      ? {
          id: "open-link",
          label: t`Open link`,
          icon: <ExternalLink aria-hidden="true" />,
          run: () => {
            link.click();
          },
        }
      : undefined;
    return [
      ...(template ? [] : [check]),
      ...(open ? [open] : []),
      ...(onRemoved
        ? [
            {
              id: "delete",
              label: t`Remove item`,
              icon: <Trash2 aria-hidden="true" />,
              off,
              destructive: true,
              leaves: true,
              run: () => {
                remove.mutate();
                onRemoved(item);
              },
            },
          ]
        : []),
    ];
  });
  return null;
}
