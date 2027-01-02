// Purpose: the hooks around the verification of an email address, where a guest
// becomes an account.
// Logic: in one transaction marks the account verified, moves the guest's
// workspace to it when the user asked for that, with the currency chosen at
// registration, moves the lists shared with
// the guest, and marks the guest as converted. Afterwards shapes the answer to
// `{ verified }`.
// Exports: `beforeVerification` and `verifyAfter`, used by auth.ts.

import { APIError, createAuthMiddleware, isAPIError } from "better-auth/api";
import { and, eq, isNull, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Database } from "../db/database.ts";
import { users, workspaces } from "../db/schema.ts";
import { moveMemberships } from "../sharing/move.ts";

// Runs after Better Auth has checked the token and before it records the
// result, so a failure here leaves the account unverified and the link usable
// again. Re-reads the user with a lock; a pending account replaced or deleted
// in the meantime is gone. Then marks the address verified, moves the
// registering guest's workspace and converts the guest in one transaction: a
// replacing sign-up (which only deletes unverified accounts) can never delete
// an account whose workspace has moved. Each step does nothing a second time,
// so opening the link again finishes it.
export const beforeVerification =
  (db: Database) =>
  async (user: { id: string }): Promise<void> => {
    await db.transaction(async (tx) => {
      // The guest's row before the account's, the order the import takes them
      // in: deleting the guest sets the account's registered_by_guest, which
      // needs the account's row. "No key update": sign-in's foreign key to the
      // guest only needs a share. A guest deleted meanwhile is no row, and the
      // updates of the guest below are skipped. The read below stays the
      // authority.
      const g = alias(users, "g");
      await tx
        .select(
          // Stryker disable next-line ObjectLiteral: read for its lock, the rows are not used
          { id: g.id },
        )
        .from(users)
        .innerJoin(g, eq(g.id, users.registeredByGuest))
        .where(eq(users.id, user.id))
        .for("no key update", { of: g });
      const [row] = await tx
        .select({
          guest: users.registeredByGuest,
          keep: users.keepGuestData,
          currency: users.currency,
        })
        .from(users)
        .where(eq(users.id, user.id))
        .for("update");
      if (!row) {
        throw APIError.from("UNAUTHORIZED", {
          code: "INVALID_TOKEN",
          message: "Invalid token",
        });
      }
      await tx
        .update(users)
        .set({ emailVerified: true })
        .where(eq(users.id, user.id));
      const { guest, keep, currency } = row;
      // Stryker disable next-line ConditionalExpression: with no guest the updates below compare with null and match no row
      if (guest) {
        if (keep) {
          await tx
            .update(workspaces)
            // Its lists and templates keep their own currency.
            .set({ userId: user.id, ...(currency && { currency }) })
            .where(eq(workspaces.userId, guest));
        }
        // Also when the guest's own lists stay behind. After the workspace,
        // whose lists are the account's own by now.
        await moveMemberships(tx, guest, user.id);
        await tx
          .update(users)
          .set({ convertedAt: sql`now()` })
          .where(and(eq(users.id, guest), isNull(users.convertedAt)));
      }
    });
  };

// The link answers whether it verified: a second use is no error, only
// `verified: false`, since Better Auth signs in (newSession) only the first
// time. A Response, since Better Auth keeps the handler's body otherwise.
export const verifyAfter = createAuthMiddleware(
  (ctx): Promise<Response | undefined> => {
    if (
      // Stryker disable next-line ConditionalExpression: auth.ts runs this hook for this path only
      ctx.path !== "/verify-email" ||
      isAPIError(ctx.context.returned)
    ) {
      return Promise.resolve(undefined);
    }
    return Promise.resolve(
      Response.json({ verified: ctx.context.newSession !== null }),
    );
  },
);
