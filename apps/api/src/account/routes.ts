// Purpose: the routes of the account's and the workspace's settings: today
// PATCH /api/workspace, the currency of the prices.
// Logic: the first change creates the workspace, as any first write does;
// without a session it is a 401 [Unauthorized] and nothing is created.
// Exports: `accountRoutes`, the plugin registered by app.ts, and its options
// `AccountRoutesOptions`.

import { type Catalog, updateWorkspaceSchema } from "@szop/shared";
import { eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { ownWorkspace } from "../access/workspace.ts";
import type { Auth } from "../auth/auth.ts";
import { sessionHook } from "../auth/session.ts";
import type { Database } from "../db/database.ts";
import { workspaces } from "../db/schema.ts";
import { sendError } from "../errors.ts";

export interface AccountRoutesOptions {
  db: Database;
  auth: Auth;
  catalog: Catalog;
}

export function accountRoutes(
  app: FastifyInstance,
  { db, auth, catalog }: AccountRoutesOptions,
): void {
  app.addHook("preHandler", sessionHook(auth, db));
  const typed = app.withTypeProvider<ZodTypeProvider>();

  typed.patch(
    "/workspace",
    { schema: { body: updateWorkspaceSchema } },
    async (request, reply) => {
      if (request.user === null) {
        return sendError(reply, 401, "unauthorized", "Sign-in required");
      }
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
}
