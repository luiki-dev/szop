// Purpose: the shapes of the requests and answers of the import of a guest's
// lists.
// Logic: only schemas; they refuse an empty or repeated choice of lists.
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
});

export type ImportSummary = z.infer<typeof importSummarySchema>;

export const importListsSchema = z.object({
  listIds: z
    .array(z.uuid())
    .min(1)
    .refine((ids) => new Set(ids).size === ids.length, {
      error: "IDs must be unique",
    }),
});

export const importedSchema = z.object({ imported: z.number().int() });

export const discardListsSchema = z.object({}).strict();

export const discardedSchema = z.object({ discarded: z.number().int() });

export type ImportLists = z.infer<typeof importListsSchema>;
