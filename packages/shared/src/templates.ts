// Purpose: the shape of a template (a list kept without checks) and its items.
// Logic: a template's item is a list item without checkedAt; a change must name
// at least one field.
// Exports: the schemas to read, create, change and delete templates and their
// items (one or several), with their types, and `templateLimits`. The API's
// routes and the template screens use them.

import { z } from "zod";
import {
  createItemSchema,
  itemFields,
  itemLimits,
  itemNameSchema,
  itemShape,
} from "./items.ts";
import {
  categoryOrderRefSchema,
  deleteListsSchema,
  listNameSchema,
} from "./lists.ts";

export const templateLimits = { perWorkspace: 100 } as const;

// A template's item: the list item's without checkedAt (PH-28).
export const templateItemSchema = z.object(itemShape);

export const templateSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  sortByCategory: z.boolean(),
  categoryOrderId: z.uuid().nullable(),
  itemCount: z.int().min(0),
  createdAt: z.iso.datetime(),
});

export const templateWithItemsSchema = templateSchema.extend({
  items: z.array(templateItemSchema),
  categoryOrder: categoryOrderRefSchema.nullable(),
});

export const createTemplateSchema = z.object({
  id: z.uuid(),
  name: listNameSchema,
  sourceListId: z.uuid().optional(),
});

export const updateTemplateSchema = z
  .object({
    name: listNameSchema.optional(),
    sortByCategory: z.boolean().optional(),
    categoryOrderId: z.uuid().nullable().optional(),
  })
  .refine((body) => Object.keys(body).length > 0, {
    error: "Send at least one field",
  });

// The list's item schemas without the check.
export const createTemplateItemSchema = createItemSchema.omit({
  checkedAt: true,
});

export const updateTemplateItemSchema = z
  .object({ ...itemFields, name: itemNameSchema.optional() })
  .refine((body) => Object.keys(body).length > 0, {
    error: "Send at least one field",
  });

// Several at once, all or nothing, as for a list.
export const createTemplateItemsSchema = z.object({
  items: z
    .array(createTemplateItemSchema)
    .min(1)
    .max(itemLimits.perList)
    .refine((items) => new Set(items.map((i) => i.id)).size === items.length, {
      error: "Item IDs must be distinct",
    }),
});

export const templatesResponseSchema = z.object({
  templates: z.array(templateSchema),
});

export const deleteTemplatesSchema = deleteListsSchema;

export type Template = z.infer<typeof templateSchema>;
export type TemplateWithItems = z.infer<typeof templateWithItemsSchema>;
export type CreateTemplate = z.infer<typeof createTemplateSchema>;
export type UpdateTemplate = z.infer<typeof updateTemplateSchema>;
