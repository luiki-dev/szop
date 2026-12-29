// Purpose: what happens with the browser's guest when somebody logs in: the
// import can offer the guest's lists, and the lists shared with the guest
// become the account's.
// Logic: after a sign-in with email writes the guest's ID on the new session,
// then moves the shared lists in a transaction of its own, which is tried once
// more when it fails. A failure of either is logged and does not stop the
// sign-in.
// Exports: `rememberGuest`, called by a hook in auth.ts.

import { eq } from "drizzle-orm";
import type { AnonymousOptions } from "better-auth/plugins";
import type { FastifyBaseLogger } from "fastify";
import type { Database } from "../db/database.ts";
import { sessions, users } from "../db/schema.ts";
import { failureOf } from "../security/log.ts";
import { moveMemberships } from "../sharing/move.ts";

type LinkAccount = NonNullable<AnonymousOptions["onLinkAccount"]>;

// Runs when a request with a guest's cookie gets a new session. At a sign-in
// the guest is kept (`disableDeleteAnonymousUser`) and written on the new
// session, which the import routes read; the guest's ID never comes from a
// request. A verification also gets a session, and records nothing.
export function rememberGuest(
  db: Database,
  log: FastifyBaseLogger,
): LinkAccount {
  return async ({ anonymousUser, newUser, ctx }) => {
    if (ctx.path !== "/sign-in/email") return;
    try {
      await db
        .update(sessions)
        .set({ guestUserId: anonymousUser.user.id })
        .where(eq(sessions.id, newUser.session.id));
    } catch {
      log.error("Couldn't record the guest at sign-in");
    }
    const guestId = anonymousUser.user.id;
    const accountId = newUser.user.id;
    const move = () =>
      db.transaction(async (tx) => {
        // The guest's row before the account's, as in verify.ts.
        for (const id of [guestId, accountId]) {
          await tx
            .select({ id: users.id })
            .from(users)
            .where(eq(users.id, id))
            .for("no key update");
        }
        await moveMemberships(tx, guestId, accountId);
      });
    try {
      // Twice, since PostgreSQL ends one of two transactions in a deadlock, and
      // nothing moves the lists later.
      await move().catch(move);
    } catch (error) {
      log.error(
        failureOf(error),
        "Couldn't move the guest's shared lists at sign-in",
      );
    }
  };
}
