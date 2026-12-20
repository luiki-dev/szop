// Purpose: the shapes of the requests and answers of the import of a guest's
// lists and templates.
// Logic: only schemas; they refuse a repeated choice of lists or templates.
// Exports: one schema for each request and answer, and the types
// `ImportSummary` and `ImportLists`. The API's import routes and the import
// page use them.

import { z } from "zod";

// What /import offers: the guest's lists, how many the account has (PH-19),
// and how many products, categories and units the guest added or changed
// (ACC-4.10).
export const importSummarySchema = z.object({
  lists: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      itemCount: z.number().int().min(0),
    }),
  ),
  accountListCount: z.number().int().min(0),
  ownProductCount: z.number().int().min(0),
  ownCategoryCount: z.number().int().min(0),
  ownUnitCount: z.number().int().min(0),
  templates: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      itemCount: z.number().int().min(0),
    }),
  ),
  ownOrderCount: z.number().int().min(0),
});

export type ImportSummary = z.infer<typeof importSummarySchema>;

// Both may be empty: a guest with only own products imports them.
const distinctIds = z
  .array(z.uuid())
  .refine((ids) => new Set(ids).size === ids.length, {
    error: "IDs must be unique",
  });

export const importListsSchema = z.object({
  listIds: distinctIds,
  templateIds: distinctIds,
});

export const importedSchema = z.object({ imported: z.number().int() });

export const discardListsSchema = z.object({}).strict();

export const discardedSchema = z.object({ discarded: z.number().int() });

export type ImportLists = z.infer<typeof importListsSchema>;
