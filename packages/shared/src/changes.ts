// Purpose: what the stream of changes (GET /api/changes) says of a change.
// Logic: none; one schema. The list is the one that changed, or null when
// several did or it cannot be named: the screen then reads everything again.
// Exports: `changeSchema` and its type `Change`.

import { z } from "zod";

export const changeSchema = z.object({ list: z.uuid().nullable() });

export type Change = z.infer<typeof changeSchema>;
