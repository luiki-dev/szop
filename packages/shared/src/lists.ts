// Purpose: the shape of a shopping list, alone, with its items, and in the
// overview.
// Logic: checks the name, the list of IDs when acting on several lists, and
// that an archive date is not in the future.
// Exports: the schemas of every request and answer about lists, with their
// types, used by the API's routes and the web application.

import { z } from "zod";
import { listItemSchema } from "./items.ts";
import { i18n } from "./messages.ts";
import { nameSchema } from "./names.ts";

export const listNameSchema = nameSchema(() =>
  i18n._({ id: "Name is required" }),
);

export const listSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  sortByCategory: z.boolean(),
  createdAt: z.iso.datetime(),
  archivedAt: z.iso.datetime().nullable(),
  // The template the list was made from, kept as text.
  templateName: z.string().nullable(),
  categoryOrderId: z.uuid().nullable(),
  itemCount: z.int().min(0),
  checkedCount: z.int().min(0),
});

// A saved order of categories as a list or template shows it.
export const categoryOrderRefSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  positions: z.record(z.uuid(), z.int().min(0)),
});

export const listWithItemsSchema = listSchema.extend({
  items: z.array(listItemSchema),
  categoryOrder: categoryOrderRefSchema.nullable(),
});

export const listsResponseSchema = z.object({
  lists: z.array(listSchema),
  hasWorkspace: z.boolean(),
});

// sourceListId: a duplicate; templateId: from a template; not both.
export const createListSchema = z
  .object({
    id: z.uuid(),
    name: listNameSchema,
    sourceListId: z.uuid().optional(),
    templateId: z.uuid().optional(),
  })
  .refine(
    (body) => body.sourceListId === undefined || body.templateId === undefined,
    {
      error: "Send a source list or a template, not both",
    },
  );

export const updateListSchema = z
  .object({
    name: listNameSchema.optional(),
    sortByCategory: z.boolean().optional(),
    archived: z.boolean().optional(),
    categoryOrderId: z.uuid().nullable().optional(),
  })
  .refine((body) => Object.keys(body).length > 0, {
    error: "Send at least one field",
  });

const distinctIds = z
  .array(z.uuid())
  .min(1)
  .max(100)
  .refine((ids) => new Set(ids).size === ids.length, {
    error: "IDs must be unique",
  });

export const deleteListsSchema = z.object({ ids: distinctIds });

// For unarchive and category-order (with categoryOrderId, null for none).
export const listIdsSchema = z.object({ ids: distinctIds });

// categoryOrderId: the saved order to set, null for none.
export const setCategoryOrderSchema = z.object({
  ids: distinctIds,
  categoryOrderId: z.uuid().nullable(),
});

export const archiveListsSchema = z.object({
  lists: z
    .array(
      z.object({
        id: z.uuid(),
        archivedAt: z.iso
          .datetime()
          .refine((at) => Date.parse(at) <= Date.now(), {
            error: "The date cannot be in the future",
          })
          .optional(),
      }),
    )
    .min(1)
    .max(100)
    .refine((lists) => new Set(lists.map((l) => l.id)).size === lists.length, {
      error: "IDs must be unique",
    }),
});

export type List = z.infer<typeof listSchema>;
export type ListWithItems = z.infer<typeof listWithItemsSchema>;
export type CreateList = z.infer<typeof createListSchema>;
export type UpdateList = z.infer<typeof updateListSchema>;
export type DeleteLists = z.infer<typeof deleteListsSchema>;
export type ListIds = z.infer<typeof listIdsSchema>;
export type SetCategoryOrder = z.infer<typeof setCategoryOrderSchema>;
export type ArchiveLists = z.infer<typeof archiveListsSchema>;
export type CategoryOrderRef = z.infer<typeof categoryOrderRefSchema>;
