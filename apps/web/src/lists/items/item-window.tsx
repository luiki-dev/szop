// Purpose: the window of one item, on the list and in the cart's drawer.
// Logic: one window with what fits the item now: the form of who may change
// it, the shopper's note, or, once the item is gone from the list, only words
// that say so and Close. It reads the item from the list as it is now, so
// another person's change shows in it, and holds the note being written, which
// so outlives a change of my level. While a save waits nothing closes it. The
// focus after closing goes as item-focus.ts says.
// Exports: `ItemWindow`, for the list page, the haul's drawer and the template
// page.

import { t } from "@lingui/core/macro";
import { useRef, useState } from "react";
import type {
  Catalog,
  CatalogResponse,
  CurrencyCode,
  ListItem,
} from "@szop/shared";
import { Button } from "@/components/ui/button.tsx";
import { FormWindow } from "@/components/ui/form-window.tsx";
import { useNoteDraft } from "../note-draft.ts";
import { EditForm } from "./edit-item.tsx";
import { focusAfterItem } from "./item-focus.ts";
import { ItemNote } from "./item-note.tsx";

export function ItemWindow({
  listId,
  itemId,
  items,
  opener,
  ringOnClose,
  onClose,
  onRemoved,
  catalog,
  own,
  currency,
  fallbackFocus,
}: {
  listId: string;
  itemId: string;
  // The list's items as they are now.
  items: readonly ListItem[];
  opener: HTMLElement;
  ringOnClose: boolean;
  onClose: () => void;
  // Absent for a shopper, who only writes the note.
  onRemoved?: ((item: ListItem) => void) | undefined;
  // The list's categories and units, and its currency.
  catalog: Pick<Catalog, "categories" | "units">;
  // Mine; until it is there nothing offers to update my price.
  own: CatalogResponse | undefined;
  currency: CurrencyCode;
  // Where the focus goes when the item is gone, in place of the add bar or the
  // page: a window over another (the haul's drawer) keeps it inside.
  fallbackFocus?: () => HTMLElement | null;
}) {
  const item = items.find((one) => one.id === itemId);
  // For good: an item put back meanwhile is opened anew.
  const [gone, setGone] = useState(false);
  if (!item && !gone) setGone(true);
  const note = useNoteDraft(item?.note ?? null);
  // The picker replaces the dialog's content on a desktop, so the heading
  // and ✕ of the edit form give way to its own.
  const [picking, setPicking] = useState(false);
  // A save that can be refused waits for its answer.
  const [waiting, setWaiting] = useState(false);
  const removed = useRef(false);
  const shown = gone ? undefined : item;
  const form = {
    listId,
    note,
    waiting,
    setWaiting,
    onGone: () => {
      setGone(true);
    },
    onClose,
    catalog,
    currency,
  };
  return (
    <FormWindow
      open
      onOpenChange={(next) => {
        if (!next && !waiting) onClose();
      }}
      title={
        !shown
          ? t`This item is no longer on the list`
          : onRemoved
            ? t`Edit item`
            : shown.name
      }
      finalFocus={() =>
        focusAfterItem({ itemId, opener, ringOnClose, removed, fallbackFocus })
      }
      picking={picking && shown !== undefined && onRemoved !== undefined}
    >
      {!shown ? (
        <Button type="button" className="mt-4 w-full" onClick={onClose}>
          {t`Close`}
        </Button>
      ) : onRemoved ? (
        <EditForm
          {...form}
          item={shown}
          onRemoved={() => {
            removed.current = true;
            onRemoved(shown);
          }}
          own={own}
          picking={picking}
          setPicking={setPicking}
        />
      ) : (
        <ItemNote {...form} item={shown} />
      )}
    </FormWindow>
  );
}
