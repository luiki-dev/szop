// Purpose: prepares copies of a guest's lists, templates and items for the
// account.
// Logic: gives each copy a new ID that keeps the original order, and rewrites
// the references to the list or template, the category and the unit; a
// template whose name the account has gets a number. Touches no database.
// Exports: `remapLists`, `remapTemplates`, and the row types `GuestList`,
// `GuestItem`, `GuestTemplate` and `GuestTemplateItem`, used by
// import/repository.ts.

import { uuidv7 } from "@szop/shared";
import type {
  listItems,
  lists,
  templateItems,
  templates,
} from "../db/schema.ts";

export type GuestList = Pick<
  typeof lists.$inferSelect,
  | "id"
  | "name"
  | "sortByCategory"
  | "archivedAt"
  | "templateName"
  | "currency"
  | "note"
  | "createdAt"
>;
export type GuestTemplate = Pick<
  typeof templates.$inferSelect,
  "id" | "name" | "sortByCategory" | "currency" | "createdAt"
>;
export type GuestTemplateItem = Omit<
  typeof templateItems.$inferSelect,
  "workspaceId" | "updatedAt"
>;
export type GuestItem = Omit<
  typeof listItems.$inferSelect,
  "workspaceId" | "checkedBy" | "updatedAt"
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

// The same for templates: a name the account has (any letter case, as the
// unique index compares) takes " 2", else the next free number, cut so the
// name stays within 100 characters.
export function remapTemplates(input: {
  templates: GuestTemplate[];
  items: GuestTemplateItem[];
  taken: string[];
  start: number;
  category: (id: string | null) => string | null;
  unit: (id: string | null) => string | null;
  unitName: (id: string | null) => string | null;
}): { templates: GuestTemplate[]; items: GuestTemplateItem[] } {
  // Stryker disable next-line EqualityOperator: IDs are unique, so `<=` and `<` differ only for equal IDs, which are never compared
  const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : 1);
  const used = new Set(input.taken.map((name) => name.toLowerCase()));
  const newId = new Map<string, string>();
  const templates = [...input.templates]
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || byId(a, b))
    .map((template, i) => {
      const id = uuidv7(input.start + i);
      newId.set(template.id, id);
      let name = template.name;
      for (let n = 2; used.has(name.toLowerCase()); n++) {
        const suffix = ` ${String(n)}`;
        name = template.name.slice(0, 100 - suffix.length) + suffix;
      }
      used.add(name.toLowerCase());
      return { ...template, id, name };
    });
  const items = [...input.items].sort(byId).map((item, i) => {
    const unitId = input.unit(item.unitId);
    const templateId = newId.get(item.templateId);
    if (templateId === undefined) {
      throw new Error(`Item of a template not copied: ${item.templateId}`);
    }
    return {
      ...item,
      id: uuidv7(input.start + i),
      templateId,
      categoryId: input.category(item.categoryId),
      unitId,
      unitLabel: unitId
        ? null
        : (item.unitLabel ?? input.unitName(item.unitId)),
    };
  });
  return { templates, items };
}
