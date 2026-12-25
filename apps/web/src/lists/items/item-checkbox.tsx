// Purpose: the round checkbox that checks an item off.
// Logic: sends the change that marks the item as checked. Offline it is off.
// Exports: `ItemCheckbox`, for item-cards.tsx.

import type { ListItem } from "@szop/shared";
import { useUpdateItem } from "../use-items.ts";
import { useOnline } from "../../shell/use-online.ts";

// A checkbox named after the item. It sends the state wanted, `checked: true`
// (ITM-7.2); the row then leaves its card for the haul.
export function ItemCheckbox({
  listId,
  item,
}: {
  listId: string;
  item: ListItem;
}) {
  const update = useUpdateItem(listId, item.id);
  const online = useOnline();
  return (
    <span className="flex size-12 shrink-0 items-center justify-center">
      <input
        type="checkbox"
        aria-label={item.name}
        checked={false}
        disabled={!online}
        onChange={() => {
          update.mutate({ checked: true });
        }}
        className="size-7 shrink-0 cursor-pointer appearance-none rounded-full border-2 border-input outline-none focus-visible:ring-3 focus-visible:ring-ring disabled:cursor-default disabled:opacity-50"
      />
    </span>
  );
}
