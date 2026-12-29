// Purpose: finds out who sent a request.
// Logic: reads the session cookie through Better Auth, sets `request.user`,
// passes a renewed or cleared cookie on, and answers 401 [Unauthorized]
// guest_converted when the guest has become an account, and session_ended when
// our cookie has no session any more. It also ends a session, and adds `user`
// to Fastify's request type.
// Exports: `sessionHook` (added by the account, catalog, lists, items, sharing,
// joining and import routes; the items routes run it on onRequest, the others
// on preHandler), `endSession` (for the account routes), `sendGuestConverted`
// (for joining), `sendSessionEnded` (for joining and the get-session route) and
// the type `SessionUser` (for the access layer, the account routes and the
// import).

import type {
  FastifyReply,
  FastifyRequest,
  preHandlerAsyncHookHandler,
} from "fastify";
import { fromNodeHeaders } from "better-auth/node";
import { and, eq, isNotNull } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import { users } from "../db/schema.ts";
import { sendError } from "../errors.ts";
import { i18n } from "../i18n/i18n.ts";
import { sessionSubject } from "../limits/subjects.ts";
import type { Auth } from "./auth.ts";

export interface SessionUser {
  id: string;
  sessionId: string;
  isAnonymous: boolean;
}

declare module "fastify" {
  interface FastifyRequest {
    user: SessionUser | null;
  }
}

// Sets request.user from the session cookie, or null. Better Auth slides the
// session on a read and answers a fresh Set-Cookie; forwarding it keeps the
// browser's cookie as long-lived as the row (PH-16a plan, Review Focus 1).
// Every request with the session of a guest converted by a verification in
// another browser answers 401 guest_converted; `converted_at` is not returned
// by Better Auth, so it is read with a query.
export function sessionHook(
  auth: Auth,
  db: Database,
): preHandlerAsyncHookHandler {
  return async (request, reply) => {
    const { headers, response } = await auth.api.getSession({
      headers: fromNodeHeaders(request.headers),
      returnHeaders: true,
    });
    if (response?.user.isAnonymous) {
      const rows = await db
        .select({ id: users.id })
        .from(users)
        .where(
          and(eq(users.id, response.user.id), isNotNull(users.convertedAt)),
        );
      if (rows.length > 0) {
        return sendGuestConverted(reply);
      }
    }
    // For a dead cookie these clear it.
    const cookies = headers.getSetCookie();
    if (cookies.length > 0) reply.header("set-cookie", cookies);
    if (
      !response &&
      sessionSubject(
        auth.options.secret,
        auth.options.baseURL,
        request.headers.cookie,
      )
    ) {
      return sendSessionEnded(reply);
    }
    request.user = response
      ? {
          id: response.user.id,
          sessionId: response.session.id,
          isAnonymous: Boolean(response.user.isAnonymous),
        }
      : null;
  };
}

// The answer to a guest who has become an account.
export function sendGuestConverted(reply: FastifyReply): FastifyReply {
  return sendError(
    reply,
    401,
    "guest_converted",
    i18n._({ id: "Your address was confirmed in another browser." }),
  );
}

// The answer to a cookie we signed whose session is gone (ACC-3.8), and to a
// guest's joining when their browser has logged in meanwhile (sharing/join.ts).
export function sendSessionEnded(reply: FastifyReply): FastifyReply {
  return sendError(
    reply,
    401,
    "session_ended",
    i18n._({ id: "You were logged out." }),
  );
}

// Ends the request's session, also one whose user is already deleted, and
// clears its cookie on the answer.
export async function endSession(
  auth: Auth,
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const { headers } = await auth.api.signOut({
    headers: fromNodeHeaders(request.headers),
    returnHeaders: true,
  });
  // Fastify adds a second Set-Cookie to the first, and sessionHook may have
  // put a renewed cookie there.
  reply.removeHeader("set-cookie");
  reply.header("set-cookie", headers.getSetCookie());
}
