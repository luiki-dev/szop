// Purpose: finds the list item a typed name duplicates.
// Logic: compares names by their same-name key; an unchecked item wins over a
// checked one, then the highest ID wins, as IDs are time-ordered.
// Exports: `findDuplicate`, used by the add field's duplicate question.

import { sameNameKey } from "@szop/shared";
import type { ListItem } from "@szop/shared";

export function findDuplicate(
  items: ListItem[],
  name: string,
): ListItem | undefined {
  const key = sameNameKey(name);
  if (key === "") return undefined;

  let best: ListItem | undefined;
  for (const item of items) {
    if (sameNameKey(item.name) !== key) continue;
    if (best === undefined) best = item;
    else if ((item.checkedAt === null) !== (best.checkedAt === null)) {
      if (item.checkedAt === null) best = item;
    } else if (
      // Stryker disable next-line EqualityOperator: no two items have the same ID
      item.id > best.id
    )
      best = item;
  }
  return best;
}
