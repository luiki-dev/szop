// Purpose: the hooks that run before and after Better Auth creates an account.
// Logic: before: checks the body, refuses a breached password and removes
// earlier unverified accounts of the same address or guest. After: when two
// sign-ups race, gives the loser the same answer as for an existing address.
// Exports: `registeringGuest` (the guest behind the request), `signUpBefore`
// and `signUpAfter`, all used by auth.ts.

import { registrationSchema, uuidv7 } from "@szop/shared";
import {
  APIError,
  createAuthMiddleware,
  getSessionFromCtx,
  isAPIError,
} from "better-auth/api";
import { buildSyntheticUserOutput, parseUserOutput } from "better-auth/db";
import { and, eq, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import type { FastifyBaseLogger } from "fastify";
import type { Database } from "../db/database.ts";
import { users } from "../db/schema.ts";
import { i18n, requestLanguage } from "../i18n/i18n.ts";
import { isBreached } from "./breach.ts";

const signUpPath = "/sign-up/email";

// What Better Auth itself refuses after this hook has run, checked here too so
// a refused body never deletes a pending account: its body schema, and the
// fields that only the server sets.
const signUpBodySchema = registrationSchema
  .extend({
    image: z.string().optional(),
    callbackURL: z.string().optional(),
    rememberMe: z.boolean().optional(),
  })
  .loose()
  .refine(
    (body) =>
      !["registeredByGuest", "convertedAt", "language"].some(
        (field) => field in body,
      ),
    {
      error: "Invalid request.",
    },
  );

// The anonymous, not yet converted user of the request's session: the guest
// whose browser registers (PH-18b spec, "Better Auth's configuration").
export async function registeringGuest(
  db: Database,
  ctx: Parameters<typeof getSessionFromCtx>[0],
): Promise<string | null> {
  const session = await getSessionFromCtx(ctx);
  if (!session?.user.isAnonymous) return null;
  const [row] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.id, session.user.id), isNull(users.convertedAt)));
  return row?.id ?? null;
}

// Before Better Auth's own checks: the body is checked first, so a sign-up
// that will be refused never deletes someone's pending account, then a
// password is checked against known leaks, then an unverified account with
// the address is replaced, and so is every other pending registration of the
// same guest, so only the last link moves its workspace. Guests are never
// matched.
export const signUpBefore = (
  db: Database,
  log: FastifyBaseLogger,
  breachFetch?: typeof fetch,
) =>
  createAuthMiddleware(async (ctx) => {
    if (ctx.path !== signUpPath) return;
    const parsed = signUpBodySchema.safeParse(ctx.body);
    if (!parsed.success) {
      throw APIError.from("BAD_REQUEST", {
        code: "INVALID_BODY",
        // Stryker disable next-line OptionalChaining: a failed parse has at least one issue
        message: String(parsed.error.issues[0]?.message),
      });
    }
    if (await isBreached(parsed.data.password, log, breachFetch)) {
      throw APIError.from("BAD_REQUEST", {
        code: "password_breached",
        message: i18n._({
          id: "This password appears in known data leaks. Choose another.",
        }),
      });
    }
    const body = { ...(ctx.body as object), ...parsed.data };
    const guest = await registeringGuest(db, ctx);
    await db.transaction(async (tx) => {
      const rows = await tx
        .select({ id: users.id })
        .from(users)
        .where(
          and(
            eq(users.isAnonymous, false),
            eq(users.emailVerified, false),
            or(
              sql`lower(${users.email}) = lower(${parsed.data.email})`,
              // Never IS NULL: that matches every pending account with no guest.
              guest ? eq(users.registeredByGuest, guest) : undefined,
            ),
          ),
        )
        .for("update");
      for (const { id } of rows) {
        await tx.delete(users).where(eq(users.id, id));
      }
    });
    return { context: { body } };
  });

// Two sign-ups at once: the loser's insert breaks the unique address and
// Better Auth answers 422 FAILED_TO_CREATE_USER. It gets the answer an
// existing address gets, built as sign-up.mjs builds it. Trade-off: Better
// Auth gives the same code for any failed insert (a lost database connection,
// a foreign key violation), so those answer 200 too; the code does not tell
// the unique violation apart, and no account is created either way.
export const signUpAfter = createAuthMiddleware(
  (ctx): Promise<Response | undefined> => {
    if (ctx.path !== signUpPath) return Promise.resolve(undefined);
    const returned = ctx.context.returned;
    if (
      !isAPIError(returned) ||
      // Stryker disable next-line OptionalChaining: every APIError of a sign-up has a body
      returned.body?.code !== "FAILED_TO_CREATE_USER"
    ) {
      return Promise.resolve(undefined);
    }
    const body = ctx.body as { name: string; email: string; image?: string };
    const now = new Date();
    const user = buildSyntheticUserOutput(ctx.context.options, {
      name: body.name,
      email: body.email.toLowerCase(),
      emailVerified: false,
      image: body.image ?? null,
      createdAt: now,
      updatedAt: now,
      id: uuidv7(),
      language: requestLanguage(),
    });
    // A Response, since Better Auth keeps the handler's 422 for anything else.
    return Promise.resolve(
      Response.json({
        token: null,
        user: parseUserOutput(
          ctx.context.options,
          user as Parameters<typeof parseUserOutput>[1],
        ),
      }),
    );
  },
);
