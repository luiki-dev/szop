// Purpose: the routes under /api/auth, which hand requests over to Better Auth.
// Logic: lets only the listed endpoints through, counts tries per IP address
// and per email and gives some of them back (a right password clears the
// email's count of wrong ones), turns the Fastify request into a Fetch request
// and copies Better Auth's status, body and cookies to the reply. A
// get-session with our cookie and no session is 401 [Unauthorized]
// session_ended instead.
// Exports: `authRoutes`, the plugin registered by app.ts.

import { fromNodeHeaders } from "better-auth/node";
import type { FastifyInstance } from "fastify";
import { sendError } from "../errors.ts";
import type { RateLimiter } from "../limits/limiter.ts";
import type { CounterName } from "../limits/limits.ts";
import { refuseTooMany, refuseUnavailable } from "../limits/refuse.ts";
import { emailSubject, ipSubject, sessionSubject } from "../limits/subjects.ts";
import type { Auth } from "./auth.ts";
import { muted } from "./muted.ts";
import { sendSessionEnded } from "./session.ts";

// The only endpoints the app uses (NFR-4.12). An allowlist, so an endpoint a
// Better Auth upgrade adds stays closed until it is listed here.
const allowed = new Set([
  "POST /api/auth/sign-in/anonymous",
  "POST /api/auth/sign-in/email",
  "GET /api/auth/get-session",
  "POST /api/auth/sign-out",
  "POST /api/auth/sign-up/email",
  "GET /api/auth/verify-email",
]);

// A counter taken for a request, and whether the answer's status gives it
// back (PH-39 spec, 2.4). The password's counter is also cleared or held
// (PH-29 spec, 2.4).
interface Count {
  name: CounterName;
  subject: string;
  refundIf: (status: number) => boolean;
}

// Better Auth's own endpoints under /api/auth/*, handed the request as a
// Fetch API Request. Registered after the web baseline, so the cross-site and
// JSON-only checks have run before Better Auth sees anything.
export function authRoutes(
  app: FastifyInstance,
  options: { auth: Auth; limiter: RateLimiter; secret: string },
) {
  const { auth, limiter, secret } = options;
  // createAuth always sets baseURL to the configured origin.
  const origin = auth.options.baseURL;

  app.route({
    method: ["GET", "POST"],
    url: "/auth/*",
    handler: async (request, reply) => {
      // The pathname of the URL Better Auth is given below, so every spelling
      // it routes to an endpoint (a query string, `/./`, a backslash) is the
      // endpoint here; the others it answers 404 [Not found] itself.
      const url = new URL(request.url, origin);
      const key = `${request.method} ${url.pathname}`;
      if (!allowed.has(key)) {
        return sendError(reply, 404, "not_found", "Not found");
      }

      const ip = ipSubject(request.ip);
      const counts: Count[] = [];
      if (key === "POST /api/auth/sign-in/anonymous") {
        counts.push({
          name: "guestsPerIp",
          subject: ip,
          refundIf: (status) => status !== 200,
        });
      } else if (key === "POST /api/auth/sign-in/email") {
        counts.push({
          name: "loginsPerIp",
          subject: ip,
          refundIf: () => false,
        });
        const email = (request.body as { email?: unknown } | null)?.email;
        if (typeof email === "string") {
          counts.push({
            name: "passwordFailuresPerEmail",
            // Taken before the password check, so parallel tries cannot pass.
            subject: emailSubject(secret, email),
            refundIf: (status) => status !== 401 && status !== 200,
          });
        }
      } else if (key === "POST /api/auth/sign-up/email") {
        counts.push({
          name: "registrationsPerIp",
          subject: ip,
          refundIf: (status) => status === 400 || status === 422,
        });
        const email = (request.body as { email?: unknown } | null)?.email;
        if (typeof email === "string") {
          counts.push({
            name: "registrationsPerEmail",
            subject: emailSubject(secret, email),
            refundIf: (status) => status === 400 || status === 422,
          });
        }
      }

      // A try that failed may still have counted in Redis: never refund or
      // retry after it, and the counters taken before stay taken.
      const taken: Count[] = [];
      let mute = false;
      for (const count of counts) {
        let waitMs: number;
        try {
          waitMs = await limiter.consume(count.name, count.subject);
        } catch (error) {
          request.log.warn({ err: error }, "Limit unavailable");
          return refuseUnavailable(reply);
        }
        if (waitMs > 0) {
          // Over the per-email limit the registration still goes through, but
          // sends nothing (2.4, point 5).
          if (count.name === "registrationsPerEmail") {
            mute = true;
            continue;
          }
          return refuseTooMany(reply, waitMs);
        }
        taken.push(count);
      }

      // A handler that throws counts as a 500.
      let status = 500;
      try {
        // Stryker disable next-line ConditionalExpression,LogicalOperator,StringLiteral: GET never has a body and a POST without one stringifies to undefined, so the guard only documents it
        const hasBody = request.method !== "GET" && request.body !== undefined;
        const authRequest = new Request(url, {
          method: request.method,
          headers: fromNodeHeaders(request.headers),
          body: hasBody ? JSON.stringify(request.body) : undefined,
        });
        const response = await (mute
          ? muted.run(true, () => auth.handler(authRequest))
          : auth.handler(authRequest));
        status = response.status;
        reply.status(response.status);
        response.headers.forEach((value, name) => {
          // Set-Cookie values must stay separate: forEach would join them.
          if (name !== "set-cookie") reply.header(name, value);
        });
        const cookies = response.headers.getSetCookie();
        // Stryker disable next-line ConditionalExpression,EqualityOperator: an empty set-cookie array sends no header, so setting it always is the same
        if (cookies.length > 0) reply.header("set-cookie", cookies);
        const body = await response.text();
        // Better Auth has cleared the dead cookie and answers `null`.
        if (
          key === "GET /api/auth/get-session" &&
          body === "null" &&
          sessionSubject(secret, origin, request.headers.cookie)
        ) {
          return await sendSessionEnded(reply);
        }
        return await reply.send(body);
      } finally {
        for (const { name, subject, refundIf } of taken) {
          const password = name === "passwordFailuresPerEmail";
          try {
            // Only a 200 says the password was right: Better Auth answers 403
            // also before it looks at it.
            if (password && status === 200) {
              await limiter.clear(name, subject);
            } else if (password && status === 401) {
              await limiter.holdIfFull(name, subject);
            } else if (refundIf(status)) {
              await limiter.refund(name, subject);
            }
          } catch (error) {
            request.log.warn({ err: error }, "Limit update failed");
          }
        }
      }
    },
  });
}
