// Purpose: test data: a list with items.
// Logic: none, beyond building the list from the given items.
// Exports: `listWith`, the ready items `bananas` and `milk`, and `listId`.

import type { ListItem, ListWithItems } from "@szop/shared";
import { threeLists } from "./lists.ts";

const [party] = threeLists;

export const listId = party?.id ?? "";

export const bananas = {
  id: "0198b000-0000-7000-8000-000000000001",
  name: "Bananas",
  quantity: null,
  unitId: null,
  unitLabel: null,
  price: null,
  categoryId: null,
  note: null,
  checkedAt: null,
  checkedBy: null,
} satisfies ListItem;

export const milk = {
  ...bananas,
  id: "0198b000-0000-7000-8000-000000000002",
  name: "Milk",
} satisfies ListItem;

// The Party list with its items, as `GET /api/lists/:id` answers.
export function listWith(...items: ListItem[]): ListWithItems {
  return {
    id: listId,
    name: "",
    createdAt: "",
    archivedAt: null,
    templateName: null,
    categoryOrderId: null,
    currency: "EUR",
    itemCount: 0,
    checkedCount: 0,
    role: "owner",
    members: [],
    openLinks: false,
    ...threeLists[0],
    sortByCategory: true,
    items,
    categoryOrder: null,
    people: [],
    catalog: null,
    note: null,
  } satisfies ListWithItems;
}
