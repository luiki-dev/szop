// Purpose: prepares copies of a guest's lists and items for the account.
// Logic: gives each copy a new ID that keeps the original order, and rewrites
// the references to the list, the category and the unit. Touches no database.
// Exports: `remapLists`, and the row types `GuestList` and `GuestItem`, used by
// import/repository.ts.

import { uuidv7 } from "@szop/shared";
import type { listItems, lists } from "../db/schema.ts";

export type GuestList = Pick<
  typeof lists.$inferSelect,
  "id" | "name" | "sortByCategory" | "createdAt"
>;
export type GuestItem = Omit<
  typeof listItems.$inferSelect,
  "workspaceId" | "updatedAt"
>;

// New IDs for the copies, in the originals' order: `uuidv7(start + i)` gives
// each its own millisecond, so two rows made in one millisecond still sort as
// they did (ACC-4.2). Items follow their new list; categories and units go
// through the matchers. An item whose unit finds no match keeps its own label,
// else takes the guest unit's name as its label (2.3, Import).
export function remapLists(input: {
  lists: GuestList[];
  items: GuestItem[];
  start: number;
  category: (id: string | null) => string | null;
  unit: (id: string | null) => string | null;
  unitName: (id: string | null) => string | null;
}): { lists: GuestList[]; items: GuestItem[] } {
  // Stryker disable next-line EqualityOperator: IDs are unique, so `<=` and `<` differ only for equal IDs, which are never compared
  const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : 1);
  const ordered = [...input.lists].sort(
    (a, b) => a.createdAt.getTime() - b.createdAt.getTime() || byId(a, b),
  );
  const newListId = new Map<string, string>();
  const lists = ordered.map((list, i) => {
    const id = uuidv7(input.start + i);
    newListId.set(list.id, id);
    return { ...list, id };
  });
  const items = [...input.items].sort(byId).map((item, i) => {
    const unitId = input.unit(item.unitId);
    return {
      ...item,
      id: uuidv7(input.start + i),
      listId: copiedListId(newListId, item.listId),
      categoryId: input.category(item.categoryId),
      unitId,
      unitLabel: unitId
        ? null
        : (item.unitLabel ?? input.unitName(item.unitId)),
    };
  });
  return { lists, items };
}

function copiedListId(newListId: Map<string, string>, id: string): string {
  const copy = newListId.get(id);
  if (copy === undefined) throw new Error(`Item of a list not copied: ${id}`);
  return copy;
}
