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
// through the matchers.
export function remapLists(input: {
  lists: GuestList[];
  items: GuestItem[];
  start: number;
  category: (id: string | null) => string | null;
  unit: (id: string | null) => string | null;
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
  const items = [...input.items].sort(byId).map((item, i) => ({
    ...item,
    id: uuidv7(input.start + i),
    listId: copiedListId(newListId, item.listId),
    categoryId: input.category(item.categoryId),
    unitId: input.unit(item.unitId),
  }));
  return { lists, items };
}

function copiedListId(newListId: Map<string, string>, id: string): string {
  const copy = newListId.get(id);
  if (copy === undefined) throw new Error(`Item of a list not copied: ${id}`);
  return copy;
}
