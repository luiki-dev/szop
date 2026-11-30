import { z } from "zod";

// What /import offers: the guest's lists, and how many the account has (PH-19).
export const importSummarySchema = z.object({
  lists: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      itemCount: z.number().int().min(0),
    }),
  ),
  accountListCount: z.number().int().min(0),
});

export type ImportSummary = z.infer<typeof importSummarySchema>;

export const importListsSchema = z.object({
  listIds: z
    .array(z.uuid())
    .min(1)
    .refine((ids) => new Set(ids).size === ids.length, {
      message: "IDs must be unique",
    }),
});

export const importedSchema = z.object({ imported: z.number().int() });

export const discardListsSchema = z.object({}).strict();

export const discardedSchema = z.object({ discarded: z.number().int() });

export type ImportLists = z.infer<typeof importListsSchema>;
