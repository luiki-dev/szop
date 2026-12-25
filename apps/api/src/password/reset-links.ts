// Purpose: ends the links of "Forgot password" that an account still has.
// Logic: deletes them from Better Auth's table of one-time values, where a link
// is a row with a hash of its token and the user's ID as its value. Nothing but
// these links is stored there.
// Exports: `deleteResetLinks`, used by auth.ts after a reset and by
// account/routes.ts.

import { eq } from "drizzle-orm";
import type { Executor } from "../access/workspace.ts";
import { verifications } from "../db/schema.ts";

export async function deleteResetLinks(
  db: Executor,
  userId: string,
): Promise<void> {
  await db.delete(verifications).where(eq(verifications.value, userId));
}
