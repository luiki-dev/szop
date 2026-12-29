// Purpose: the answers of a request that a limit stops.
// Logic: 429 [Too many requests] with the time to wait, in words and in the
// Retry-After header; 503 [Service unavailable] when Redis cannot count.
// Exports: `refuseTooMany` and `refuseUnavailable` (used by the account, auth,
// registration and password routes, the first also by the request limit and
// the sharing routes) and
// `waitText` (the text of the first, for its test).

import type { FastifyReply } from "fastify";
import { sendError } from "../errors.ts";
import { i18n } from "../i18n/i18n.ts";

// "1 minute", "12 minutes": rounded up, never below 1.
export const waitText = (waitMs: number): string =>
  i18n._({
    id: "Too many tries. Try again in {minutes, plural, one {# minute} other {# minutes}}.",
    values: { minutes: Math.max(1, Math.ceil(waitMs / 60_000)) },
  });

// The 429 [Too Many Requests] of every limit (PH-39 spec, 2.4, point 1).
export function refuseTooMany(
  reply: FastifyReply,
  waitMs: number,
  message = waitText(waitMs),
): FastifyReply {
  return sendError(
    reply.header("retry-after", Math.max(1, Math.ceil(waitMs / 1000))),
    429,
    "too_many_requests",
    message,
  );
}

// The 503 [Service Unavailable] of a limit that cannot be counted (PH-39 spec,
// 2.4, point 2).
export function refuseUnavailable(reply: FastifyReply): FastifyReply {
  return sendError(
    reply,
    503,
    "service_unavailable",
    i18n._({ id: "This isn't working right now. Try again in a few minutes." }),
  );
}
