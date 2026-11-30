import { eq } from "drizzle-orm";
import type { AnonymousOptions } from "better-auth/plugins";
import type { FastifyBaseLogger } from "fastify";
import type { Database } from "../db/database.ts";
import { sessions } from "../db/schema.ts";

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
  };
}
