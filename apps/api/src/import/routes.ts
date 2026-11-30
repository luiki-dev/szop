import { importSummarySchema, type Catalog } from "@szop/shared";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import type { Auth } from "../auth/auth.ts";
import { sessionHook, type SessionUser } from "../auth/session.ts";
import type { Database } from "../db/database.ts";
import { sendError } from "../errors.ts";
import { findImportGuest, readSummary } from "./repository.ts";

export interface ImportRoutesOptions {
  db: Database;
  auth: Auth;
  catalog: Catalog;
}

// 401 without a session, 404 for a guest's session: only an account imports.
// Returns the account, or null after answering.
export function guard(
  request: FastifyRequest,
  reply: FastifyReply,
): SessionUser | null {
  if (request.user === null) {
    sendError(reply, 401, "unauthorized", "Sign-in required");
    return null;
  }
  if (request.user.isAnonymous) {
    sendError(reply, 404, "not_found", "Not found");
    return null;
  }
  return request.user;
}

// Importing the guest's lists after sign-in (PH-19 spec). The guest comes from
// the session's own guest_user_id, never from the request.
export function importRoutes(
  app: FastifyInstance,
  { db, auth }: ImportRoutesOptions,
): void {
  app.addHook("preHandler", sessionHook(auth, db));
  const typed = app.withTypeProvider<ZodTypeProvider>();

  typed.get(
    "/import",
    // Stryker disable next-line ObjectLiteral: the response schema documents and strips; the handler already returns exactly its fields, so `{}` behaves the same
    { schema: { response: { 200: importSummarySchema, 204: z.null() } } },
    async (request, reply) => {
      const user = guard(request, reply);
      if (user === null) return reply;
      const guestId = await findImportGuest(db, user.sessionId);
      const summary = guestId && (await readSummary(db, guestId, user));
      if (summary) return summary;
      reply.code(204);
      return null;
    },
  );
}
