// Purpose: configures Better Auth, the library behind guests, accounts and
// sessions.
// Logic: maps it to our own tables, and sets the cookies, the 31-day sessions,
// email and password login, the emails around an account, the extra guest
// fields and the hooks around sign-up, sign-in, verification and a password
// reset.
// Exports: `createAuth` (builds the instance for app.ts, cli.ts and some
// tests), `guestRetentionDays` (how long a guest's lists stay) and the type
// `Auth` (for the routes and the session hook).

import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { passwordLimits, uuidv7 } from "@szop/shared";
import { anonymous } from "better-auth/plugins";
import type { FastifyBaseLogger } from "fastify";
import type { Database } from "../db/database.ts";
import * as schema from "../db/schema.ts";
import { sendInBackground } from "../email/background.ts";
import type { EmailSender } from "../email/sender.ts";
import {
  existingAccountEmail,
  passwordChangedEmail,
  resetPasswordEmail,
  verificationEmail,
} from "../email/templates.ts";
import type { RateLimiter } from "../limits/limiter.ts";
import { inLanguageOf, requestLanguage } from "../i18n/i18n.ts";
import { emailSubject, sessionCookieName } from "../limits/subjects.ts";
import { deleteResetLinks } from "../password/reset-links.ts";
import { beforeVerification, verifyAfter } from "./verify.ts";
import { muted } from "./muted.ts";
import { rememberGuest } from "./guest-at-sign-in.ts";
import { registeringGuest, signUpAfter, signUpBefore } from "./sign-up.ts";

const day = 24 * 60 * 60;

// A guest's lists stay this long after the last time the guest opened Szop
// (ACC-7.2): the cleanup deletes a guest without a valid session.
export const guestRetentionDays = 30;

// Better Auth over our Drizzle tables, with anonymous sessions only. Its
// cookie is HttpOnly and SameSite=Lax by default, with no Domain. On an https
// origin the session cookie is named `__Host-better-auth.session_token` and
// every cookie is Secure (ADR 0057). `useSecureCookies` is false: left to its
// default it follows the https baseURL and adds `__Secure-` in front of the name.
export function createAuth(options: {
  db: Database;
  secret: string;
  origin: string;
  // The API's TRUSTED_PROXIES. Better Auth stores the client's address in
  // `sessions.ip_address`, read from X-Forwarded-For; without them a forged
  // entry, or none, is stored (ADR 0057).
  trustedProxies?: string[];
  email: EmailSender;
  // A password reset clears the account's count of wrong passwords.
  limiter: Pick<RateLimiter, "clear">;
  // Better Auth's own lines go here, with their message only (ADR 0078,
  // decision 5).
  log: FastifyBaseLogger;
  // Asks the breach service; the global fetch when left out, a fake in tests.
  breachFetch?: typeof fetch;
  // Better Auth's own hasher when left out; tests pass one that counts, to
  // show a failed sign-in costs one hash on every path (ACC-3.2).
  password?: {
    hash(password: string): Promise<string>;
    verify(input: { hash: string; password: string }): Promise<boolean>;
  };
}) {
  const { email, limiter, log } = options;
  const https = options.origin.startsWith("https:");
  const forgotLink = `${options.origin}/forgot-password`;
  return betterAuth({
    secret: options.secret,
    baseURL: options.origin,
    trustedOrigins: [options.origin],
    database: drizzleAdapter(options.db, {
      provider: "pg",
      schema: {
        users: schema.users,
        sessions: schema.sessions,
        accounts: schema.accounts,
        verifications: schema.verifications,
      },
    }),
    session: {
      modelName: "sessions",
      // A day more: a session is renewed at most once per `updateAge`.
      expiresIn: (guestRetentionDays + 1) * day,
      updateAge: day,
    },
    account: { modelName: "accounts" },
    // Hashed, so whoever reads the table holds no link that works.
    verification: { modelName: "verifications", storeIdentifier: "hashed" },
    advanced: {
      useSecureCookies: false,
      ipAddress: { trustedProxies: options.trustedProxies ?? [] },
      ...(https && {
        defaultCookieAttributes: { secure: true },
        cookies: {
          session_token: { name: sessionCookieName(options.origin) },
        },
      }),
      database: { generateId: "uuid" },
    },
    // Our own limits (src/limits) count these endpoints, in Redis.
    rateLimit: { enabled: false },
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      minPasswordLength: passwordLimits.min,
      maxPasswordLength: passwordLimits.max,
      autoSignIn: false,
      ...(options.password && { password: options.password }),
      // A real user's ID is a UUIDv7 from the database; Better Auth's own
      // would be a v4 and tell an existing address from a new one (ACC-2.5).
      // Its language is the request's, as a new user's is.
      customSyntheticUser: ({ coreFields, additionalFields }) => ({
        ...coreFields,
        ...additionalFields,
        language: requestLanguage(),
        id: uuidv7(),
      }),
      onExistingUserSignUp: ({ user }) => {
        if (muted.getStore()) return Promise.resolve();
        sendInBackground(
          email,
          {
            to: user.email,
            ...inLanguageOf(user, () =>
              existingAccountEmail(`${options.origin}/login`, forgotLink),
            ),
          },
          "existing-account",
          log,
        );
        return Promise.resolve();
      },
      resetPasswordTokenExpiresIn: 60 * 60,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: ({ user, token }) => {
        // The type leaves out the anonymous plugin's field. A guest's address
        // is made up, so nothing goes there.
        if ((user as { isAnonymous?: boolean | null }).isAnonymous) {
          return Promise.resolve();
        }
        sendInBackground(
          email,
          {
            to: user.email,
            ...inLanguageOf(user, () =>
              resetPasswordEmail(
                `${options.origin}/reset-password?token=${encodeURIComponent(token)}`,
              ),
            ),
          },
          "password-reset",
          log,
        );
        return Promise.resolve();
      },
      // The new password is already set: a part that fails is only logged, and
      // the reset and the other parts go on.
      onPasswordReset: async ({ user }) => {
        sendInBackground(
          email,
          {
            to: user.email,
            ...inLanguageOf(user, () => passwordChangedEmail(forgotLink)),
          },
          "password-changed",
          log,
        );
        await Promise.all([
          limiter
            .clear(
              "passwordFailuresPerEmail",
              emailSubject(options.secret, user.email),
            )
            .catch((error: unknown) => {
              log.warn({ err: error }, "Limit update failed");
            }),
          deleteResetLinks(options.db, user.id).catch((error: unknown) => {
            log.warn({ err: error }, "Reset links not deleted");
          }),
        ]);
      },
    },
    emailVerification: {
      expiresIn: day,
      sendOnSignUp: true,
      autoSignInAfterVerification: true,
      beforeEmailVerification: beforeVerification(options.db),
      sendVerificationEmail: ({ user, token }) => {
        if (muted.getStore()) return Promise.resolve();
        sendInBackground(
          email,
          {
            to: user.email,
            ...inLanguageOf(user, () =>
              verificationEmail(
                `${options.origin}/verify?token=${encodeURIComponent(token)}`,
              ),
            ),
          },
          "verification",
          log,
        );
        return Promise.resolve();
      },
    },
    user: {
      modelName: "users",
      // Only the language is returned: an answer carrying the registering guest
      // would tell a new address from an existing one (ACC-2.5).
      additionalFields: {
        registeredByGuest: {
          type: "string",
          required: false,
          input: false,
          returned: false,
        },
        keepGuestData: {
          type: "boolean",
          required: false,
          input: true,
          returned: false,
        },
        // Checked by the sign-up hook; /update-user is not an open endpoint.
        currency: {
          type: "string",
          required: false,
          input: true,
          returned: false,
        },
        convertedAt: {
          type: "date",
          required: false,
          input: false,
          returned: false,
        },
        language: { type: "string", required: false, input: false },
      },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user, ctx) => {
            const data = { ...user, language: requestLanguage() };
            if (ctx?.path !== "/sign-up/email") return { data };
            const guest = await registeringGuest(options.db, ctx);
            return {
              data: guest ? { ...data, registeredByGuest: guest } : data,
            };
          },
        },
      },
    },
    hooks: {
      before: signUpBefore(options.db, log, options.breachFetch),
      after: signUpAfter,
    },
    // Message only: the arguments can hold an address or a database error
    // quoting one. "info" is off since its sign-up line holds the address.
    logger: {
      level: "warn",
      log: (level, message) => {
        log[level](message);
      },
    },
    plugins: [
      anonymous({
        disableDeleteAnonymousUser: true,
        onLinkAccount: rememberGuest(options.db, log),
      }),
      // Its own plugin, since `hooks.after` above holds only one hook.
      {
        id: "verify-answer",
        hooks: {
          after: [
            {
              matcher: (ctx) => ctx.path === "/verify-email",
              handler: verifyAfter,
            },
          ],
        },
      },
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;
