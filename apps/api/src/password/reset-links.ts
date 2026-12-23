// Purpose: ends the links of "Forgot password" that an account still has.
// Logic: deletes them from Better Auth's table of one-time values, where a link
// is a row with the prefix `reset-password:` and the user's ID as its value.
// Exports: `deleteResetLinks`, used by auth.ts after a reset.

import { and, eq, like } from "drizzle-orm";
import type { Executor } from "../access/workspace.ts";
import { verifications } from "../db/schema.ts";

export async function deleteResetLinks(
  db: Executor,
  userId: string,
): Promise<void> {
  await db
    .delete(verifications)
    .where(
      and(
        eq(verifications.value, userId),
        like(verifications.identifier, "reset-password:%"),
      ),
    );
}
