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
