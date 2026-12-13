// Purpose: the shape of a shopping list, alone, with its items, and in the
// overview.
// Logic: checks the name and, when deleting several, the list of IDs.
// Exports: the schemas of every request and answer about lists, with their
// types, used by the API's routes and the web application.

import { z } from "zod";
import { listItemSchema } from "./items.ts";
import { nameSchema } from "./names.ts";

export const listNameSchema = nameSchema("Name is required");

export const listSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  sortByCategory: z.boolean(),
  createdAt: z.iso.datetime(),
});

export const listWithItemsSchema = listSchema.extend({
  items: z.array(listItemSchema),
});

export const listsResponseSchema = z.object({
  lists: z.array(listSchema),
  hasWorkspace: z.boolean(),
});

export const createListSchema = z.object({
  id: z.uuid(),
  name: listNameSchema,
});

export const updateListSchema = z
  .object({
    name: listNameSchema.optional(),
    sortByCategory: z.boolean().optional(),
  })
  .refine((body) => Object.keys(body).length > 0, {
    error: "Send at least one field",
  });

export const deleteListsSchema = z.object({
  ids: z
    .array(z.uuid())
    .min(1)
    .max(100)
    .refine((ids) => new Set(ids).size === ids.length, {
      error: "IDs must be unique",
    }),
});

export type List = z.infer<typeof listSchema>;
export type ListWithItems = z.infer<typeof listWithItemsSchema>;
export type CreateList = z.infer<typeof createListSchema>;
export type UpdateList = z.infer<typeof updateListSchema>;
export type DeleteLists = z.infer<typeof deleteListsSchema>;
