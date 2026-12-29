// Purpose: the routes of the account's and the workspace's settings: PATCH
// /api/account (the name), POST /api/account/password and
// /api/account/delete, DELETE /api/guest, PATCH /api/workspace (the currency of
// the prices) and PUT /api/language.
// Logic: the account's routes answer 401 [Unauthorized] without a session and
// 404 [Not Found] to a guest. The change of the password and the deletion ask
// for the current one and count the wrong ones together with the login's. The
// change ends the account's other sessions and its reset links, and sends an
// email; the two deletions also clear the cookie. The first change of the
// currency creates the workspace, as any first write does; without a session
// it is a 401 and nothing is created. The language without a session is not
// stored: the browser keeps its own copy.
// Exports: `accountRoutes`, the plugin registered by app.ts, and its options
// `AccountRoutesOptions`.

import {
  changePasswordSchema,
  deleteAccountSchema,
  updateAccountSchema,
  updateLanguageSchema,
  updateWorkspaceSchema,
  type Language,
} from "@szop/shared";
import { isAPIError } from "better-auth/api";
import { fromNodeHeaders } from "better-auth/node";
import { and, eq, ne } from "drizzle-orm";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import type { Seed } from "../catalog/seed.ts";
import { ownWorkspace } from "../access/workspace.ts";
import type { Auth } from "../auth/auth.ts";
import { isBreached } from "../auth/breach.ts";
import { endSession, sessionHook, type SessionUser } from "../auth/session.ts";
import type { Database } from "../db/database.ts";
import { accounts, sessions, users, workspaces } from "../db/schema.ts";
import { sendInBackground } from "../email/background.ts";
import type { EmailSender } from "../email/sender.ts";
import { passwordChangedEmail } from "../email/templates.ts";
import { sendError } from "../errors.ts";
import { i18n, inLanguageOf } from "../i18n/i18n.ts";
import { deleteUser } from "../import/repository.ts";
import { guard } from "../import/routes.ts";
import type { RateLimiter } from "../limits/limiter.ts";
import { refuseTooMany, refuseUnavailable } from "../limits/refuse.ts";
import { emailSubject } from "../limits/subjects.ts";
import type { Bus } from "../live/bus.ts";
import { announceCircle, circleOfDeleted } from "../live/recipients.ts";
import { deleteResetLinks } from "../password/reset-links.ts";

export interface AccountRoutesOptions {
  db: Database;
  auth: Auth;
  catalog: Seed;
  limiter: RateLimiter;
  secret: string;
  email: EmailSender;
  // The breach check's fetch; the global one when left out.
  breachFetch?: typeof fetch;
  bus: Bus;
}

export function accountRoutes(
  app: FastifyInstance,
  options: AccountRoutesOptions,
): void {
  const { db, auth, catalog, limiter, secret, email, breachFetch, bus } =
    options;
  app.addHook("preHandler", sessionHook(auth, db));
  const typed = app.withTypeProvider<ZodTypeProvider>();

  // Whether the password is the account's own; the wrong ones count together
  // with the login's. Returns the account, or null after answering.
  async function checkPassword(
    request: FastifyRequest,
    reply: FastifyReply,
    password: string,
  ): Promise<
    (SessionUser & { email: string; language: Language | null }) | null
  > {
    const user = guard(request, reply);
    if (user === null) return null;
    const [account] = await db
      .select({ email: users.email, language: users.language })
      .from(users)
      .where(eq(users.id, user.id));
    // Deleted by another request a moment ago.
    if (account === undefined) {
      sendError(reply, 401, "unauthorized", "Sign-in required");
      return null;
    }
    const counter = [
      "passwordFailuresPerEmail",
      emailSubject(secret, account.email),
    ] as const;

    // Taken before the check, so parallel tries cannot pass. A rejected consume
    // may still have counted: no refund, no retry.
    let waitMs: number;
    try {
      waitMs = await limiter.consume(...counter);
    } catch (error) {
      request.log.warn({ err: error }, "Limit unavailable");
      refuseUnavailable(reply);
      return null;
    }
    if (waitMs > 0) {
      refuseTooMany(reply, waitMs);
      return null;
    }

    let outcome: "refund" | "clear" | "holdIfFull" = "refund";
    try {
      await auth.api.verifyPassword({
        headers: fromNodeHeaders(request.headers),
        body: { password },
      });
      outcome = "clear";
    } catch (error) {
      // Stryker disable next-line OptionalChaining: every error of verifyPassword has a body
      if (!isAPIError(error) || error.body?.code !== "INVALID_PASSWORD") {
        throw error;
      }
      outcome = "holdIfFull";
    } finally {
      try {
        await limiter[outcome](...counter);
      } catch (error) {
        request.log.warn({ err: error }, "Limit update failed");
      }
    }
    if (outcome === "holdIfFull") {
      sendError(
        reply,
        400,
        "wrong_password",
        i18n._({ id: "Wrong password." }),
      );
      return null;
    }
    return { ...user, ...account };
  }

  typed.patch(
    "/account",
    { schema: { body: updateAccountSchema } },
    async (request, reply) => {
      const user = guard(request, reply);
      if (user === null) return reply;
      await db
        .update(users)
        .set({ name: request.body.displayName })
        .where(eq(users.id, user.id));
      await announceCircle(bus, request.log, db, user.id);
      return reply.code(204).send();
    },
  );

  typed.post(
    "/account/password",
    { schema: { body: changePasswordSchema } },
    async (request, reply) => {
      const { currentPassword, newPassword } = request.body;
      const account = await checkPassword(request, reply, currentPassword);
      if (account === null) return reply;
      if (await isBreached(newPassword, request.log, breachFetch)) {
        return sendError(
          reply,
          400,
          "password_breached",
          i18n._({
            id: "This password appears in known data leaks. Choose another.",
          }),
        );
      }
      const hash = await (await auth.$context).password.hash(newPassword);
      const ownPassword = and(
        eq(accounts.userId, account.id),
        eq(accounts.providerId, "credential"),
      );
      const changed = await db.transaction(async (tx) => {
        // The breach check can take seconds, and a reset or another change in
        // that time wins. Both rows, and before the look at the session: the
        // user's keeps another change and a deletion out, and the password's a
        // reset, which ends the sessions first and then writes it.
        await tx
          .select()
          .from(users)
          .innerJoin(accounts, eq(accounts.userId, users.id))
          .where(ownPassword)
          .for("update");
        const own = await tx
          .select()
          .from(sessions)
          .where(eq(sessions.id, account.sessionId));
        if (own.length === 0) return false;
        await tx.update(accounts).set({ password: hash }).where(ownPassword);
        // The current session stays: it holds the unanswered import question.
        await tx
          .delete(sessions)
          .where(
            and(
              eq(sessions.userId, account.id),
              ne(sessions.id, account.sessionId),
            ),
          );
        await deleteResetLinks(tx, account.id);
        return true;
      });
      if (!changed) {
        return sendError(reply, 401, "unauthorized", "Sign-in required");
      }
      sendInBackground(
        email,
        {
          to: account.email,
          ...inLanguageOf(account, () =>
            passwordChangedEmail(`${auth.options.baseURL}/forgot-password`),
          ),
        },
        "password-changed",
        request.log,
      );
      return reply.code(204).send();
    },
  );

  // POST: a DELETE with a body is not reliably forwarded.
  typed.post(
    "/account/delete",
    { schema: { body: deleteAccountSchema } },
    async (request, reply) => {
      const account = await checkPassword(
        request,
        reply,
        request.body.password,
      );
      if (account === null) return reply;
      const people = await db.transaction(async (tx) => {
        const found = await circleOfDeleted(tx, request.log, account.id);
        await deleteUser(tx, account.id);
        await deleteResetLinks(tx, account.id);
        return found;
      });
      await bus.announce(people, null);
      await endSession(auth, request, reply);
      return reply.code(204).send();
    },
  );

  typed.delete("/guest", async (request, reply) => {
    const { user } = request;
    if (user === null) return reply.code(204).send();
    if (!user.isAnonymous) {
      return sendError(reply, 404, "not_found", "Not found");
    }
    const people = await db.transaction(async (tx) => {
      const found = await circleOfDeleted(tx, request.log, user.id);
      await deleteUser(tx, user.id);
      return found;
    });
    await bus.announce(people, null);
    await endSession(auth, request, reply);
    return reply.code(204).send();
  });

  typed.patch(
    "/workspace",
    { schema: { body: updateWorkspaceSchema } },
    async (request, reply) => {
      // Without a session `ownWorkspace` answers 401, before it writes.
      await db.transaction(async (tx) => {
        const { workspaceId } = await ownWorkspace(tx, request.user, catalog);
        await tx
          .update(workspaces)
          .set(request.body)
          .where(eq(workspaces.id, workspaceId));
      });
      return reply.code(204).send();
    },
  );

  typed.put(
    "/language",
    { schema: { body: updateLanguageSchema } },
    async (request, reply) => {
      if (request.user !== null) {
        await db
          .update(users)
          .set(request.body)
          .where(eq(users.id, request.user.id));
      }
      return reply.code(204).send();
    },
  );
}
