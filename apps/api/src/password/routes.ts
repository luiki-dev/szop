// Purpose: the reset of a forgotten password by email: POST
// /api/password/forgot (send me a link), POST /api/password/reset/check (does
// the link still work) and POST /api/password/reset (set the new password).
// None needs a session.
// Logic: "forgot" counts tries per IP address and per email, then asks Better
// Auth for the link and answers without waiting for it; the answer is the same
// for every email, so it does not tell who has an account. "check" looks the
// link up as Better Auth does and leaves it usable. "reset" refuses a
// breached password before the link is used up, lets Better Auth set the
// password, and ends the block of the caller's IP address. The rest of a reset
// is in auth.ts (`onPasswordReset`).
// Exports: `passwordRoutes`, the plugin registered by app.ts.

import {
  forgotPasswordSchema,
  resetLinkSchema,
  resetPasswordSchema,
} from "@szop/shared";
import { isAPIError } from "better-auth/api";
import type { FastifyInstance, FastifyReply } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import type { Auth } from "../auth/auth.ts";
import { isBreached } from "../auth/breach.ts";
import { sendError } from "../errors.ts";
import { i18n } from "../i18n/i18n.ts";
import type { RateLimiter } from "../limits/limiter.ts";
import { refuseTooMany, refuseUnavailable } from "../limits/refuse.ts";
import { emailSubject, ipSubject } from "../limits/subjects.ts";

// What Better Auth answers for a link that is missing, old or used, and for
// one whose account is gone.
const invalidLinkCodes: (string | undefined)[] = [
  "INVALID_TOKEN",
  "USER_NOT_FOUND",
];

const refuseLink = (reply: FastifyReply) =>
  sendError(
    reply,
    400,
    "invalid_token",
    i18n._({ id: "This link no longer works." }),
  );

export function passwordRoutes(
  app: FastifyInstance,
  options: {
    auth: Auth;
    limiter: RateLimiter;
    secret: string;
    // The breach check's fetch; the global one when left out.
    breachFetch?: typeof fetch;
  },
): void {
  const { auth, limiter, secret, breachFetch } = options;
  const routes = app.withTypeProvider<ZodTypeProvider>();

  routes.post(
    "/password/forgot",
    { schema: { body: forgotPasswordSchema } },
    async (request, reply) => {
      const { email } = request.body;
      // The counters of "send the verification link again": one allowance for
      // both. A rejected consume may still have counted: no refund, no retry.
      let perIp: number;
      let perEmail = 0;
      try {
        perIp = await limiter.consume("resendsPerIp", ipSubject(request.ip));
        if (perIp === 0) {
          perEmail = await limiter.consume(
            "resendsPerEmail",
            emailSubject(secret, email),
          );
        }
      } catch (error) {
        request.log.warn({ err: error }, "Limit unavailable");
        return refuseUnavailable(reply);
      }
      if (perIp > 0) return refuseTooMany(reply, perIp);
      // Over the address's limit: the usual answer, nothing sent.
      if (perEmail > 0) return reply.code(204).send();
      // Not waited for: it takes longer for an address that has an account, so
      // the time of the answer would tell.
      auth.api
        .requestPasswordReset({ body: { email } })
        .catch((error: unknown) => {
          request.log.error({ err: error }, "Reset link not sent");
        });
      return reply.code(204).send();
    },
  );

  // A POST, so that the token stands in no address and no log.
  routes.post(
    "/password/reset/check",
    { schema: { body: resetLinkSchema } },
    async (request, reply) => {
      const { internalAdapter } = await auth.$context;
      const link = await internalAdapter.findVerificationValue(
        `reset-password:${request.body.token}`,
      );
      if (!link || link.expiresAt < new Date()) return refuseLink(reply);
      return reply.code(204).send();
    },
  );

  routes.post(
    "/password/reset",
    { schema: { body: resetPasswordSchema } },
    async (request, reply) => {
      const { token, password } = request.body;
      if (await isBreached(password, request.log, breachFetch)) {
        return sendError(
          reply,
          400,
          "password_breached",
          i18n._({
            id: "This password appears in known data leaks. Choose another.",
          }),
        );
      }
      try {
        await auth.api.resetPassword({
          body: { token, newPassword: password },
        });
      } catch (error) {
        if (
          isAPIError(error) &&
          // Stryker disable next-line OptionalChaining: every error of resetPassword has a body
          invalidLinkCodes.includes(error.body?.code)
        ) {
          return refuseLink(reply);
        }
        throw error;
      }
      // The password is set: a count that stays only delays the next login.
      try {
        await limiter.clear("loginsPerIp", ipSubject(request.ip));
      } catch (error) {
        request.log.warn({ err: error }, "Limit update failed");
      }
      return reply.code(204).send();
    },
  );
}
