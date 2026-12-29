// Purpose: the route that sends the verification link again, POST
// /api/registration/resend.
// Logic: counts tries per IP address and per email, then asks Better Auth to
// send. The answer is the same for every email, so it does not tell who has an
// account.
// Exports: `registrationRoutes`, the plugin registered by app.ts.

import { registrationSchema } from "@szop/shared";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import type { Auth } from "../auth/auth.ts";
import type { RateLimiter } from "../limits/limiter.ts";
import { refuseTooMany, refuseUnavailable } from "../limits/refuse.ts";
import { emailSubject, ipSubject } from "../limits/subjects.ts";

// POST /api/registration/resend: sends the verification link again. Called
// from the app, auth.api skips Better Auth's own routes, so the limits are
// counted here (PH-39 spec, 2.4).
export function registrationRoutes(
  app: FastifyInstance,
  options: { auth: Auth; limiter: RateLimiter; secret: string },
): void {
  const { auth, limiter, secret } = options;

  app.withTypeProvider<ZodTypeProvider>().post(
    "/registration/resend",
    {
      schema: { body: registrationSchema.pick({ email: true }) },
    },
    async (request, reply) => {
      // A rejected consume may still have counted: no refund, no retry.
      let perIp: number;
      let perEmail = 0;
      try {
        perIp = await limiter.consume("resendsPerIp", ipSubject(request.ip));
        if (perIp === 0) {
          perEmail = await limiter.consume(
            "resendsPerEmail",
            emailSubject(secret, request.body.email),
          );
        }
      } catch (error) {
        request.log.warn({ err: error }, "Limit unavailable");
        return refuseUnavailable(reply);
      }
      if (perIp > 0) return refuseTooMany(reply, perIp);
      // Over the address's limit: the usual answer, nothing sent.
      if (perEmail > 0) return reply.code(204).send();
      // No headers: Better Auth takes its no-session path, sends only to an
      // unverified account and answers alike for any address.
      await auth.api.sendVerificationEmail({
        body: { email: request.body.email },
      });
      return reply.code(204).send();
    },
  );
}
