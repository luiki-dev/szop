// Purpose: one item's row in a card.
// Logic: writes the quantity and the line's total, puts the checkbox on the
// chosen side, and tells whether the item was opened from the keyboard.
// Exports: `ItemRow`, for item-cards.tsx.

import type { ReactNode } from "react";
import { useHandedness } from "../../shell/handedness.ts";
import { lineTotal, type CurrencyCode, type ListItem } from "@szop/shared";
import { formatPrice, formatQuantity } from "../../i18n/format.ts";

// One item: the name, note, quantity and line total are a single button that
// opens the edit; the checkbox is its sibling, so it
// only checks.
export function ItemRow({
  item,
  unitName,
  currency,
  onEdit,
  checkbox,
}: {
  item: ListItem;
  unitName: string | null;
  currency: CurrencyCode;
  // keyboard: opened by Enter or Space, whose click has no pointer (detail 0).
  onEdit: (keyboard: boolean, opener: HTMLElement) => void;
  checkbox?: ReactNode;
}) {
  const left = useHandedness() === "left";
  const total = lineTotal(item);
  const quantity =
    item.quantity === null
      ? null
      : [formatQuantity(item.quantity), unitName].filter(Boolean).join(" ");
  return (
    <li
      data-row={item.id}
      className="flex min-h-14 items-center gap-2 border-t border-border first:border-t-0"
    >
      {left && checkbox}
      <button
        type="button"
        data-item-id={item.id}
        data-row-main
        onClick={(event) => {
          onEdit(event.detail === 0, event.currentTarget);
        }}
        className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-control px-3 py-2 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring"
      >
        <span className="min-w-0 flex-1">
          <span className="block font-semibold break-words">{item.name}</span>
          {item.note && (
            <span className="line-clamp-1 text-sm text-muted-foreground">
              {item.note}
            </span>
          )}
        </span>
        <span className="flex shrink-0 flex-col items-end text-sm">
          {quantity && (
            <span className="text-muted-foreground">{quantity}</span>
          )}
          {total !== null && (
            <span className="font-bold">{formatPrice(total, currency)}</span>
          )}
        </span>
      </button>
      {!left && checkbox}
    </li>
  );
}
