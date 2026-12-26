// Purpose: the routes and queries of the units, under /api/catalog/units:
// create, change and delete a unit.
// Logic: a create makes the workspace, locks its row (as a category write
// does) and counts the quota after the insert. A repeated ID answers the
// stored unit. A taken name, in any case, is 409 [Conflict], also when the
// unique index catches it. A delete first writes the unit's name as the label
// of the workspace's list and template items that use it, then removes the
// unit, in one transaction; the foreign keys null the unit of products and
// items.
// Exports: `unitRoutes`, the plugin registered by app.ts.

import {
  catalogUnitSchema,
  createUnitSchema,
  updateUnitSchema,
  type CatalogUnit,
} from "@szop/shared";
import { and, eq, ne, sql } from "drizzle-orm";
import type { FastifyInstance, FastifyReply } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import type { Seed } from "./seed.ts";
import { ownWorkspace, type Executor } from "../access/workspace.ts";
import type { Auth } from "../auth/auth.ts";
import { sessionHook } from "../auth/session.ts";
import type { Database } from "../db/database.ts";
import { listItems, templateItems, units } from "../db/schema.ts";
import { sendError } from "../errors.ts";
import { i18n } from "../i18n/i18n.ts";
import type { Limits } from "../limits/limits.ts";
import { checkUnitQuota } from "../limits/quotas.ts";
import { lockWorkspace } from "./categories.ts";
import { isNameTaken } from "./repository.ts";

export interface UnitRoutesOptions {
  db: Database;
  auth: Auth;
  catalog: Seed;
  limits: Limits;
}

const columns = { id: units.id, name: units.name, step: units.step };

const idParams = z.object({ id: z.string() });

// The stored name of another unit that has this name in any case, or null.
async function nameHolder(
  tx: Executor,
  workspaceId: string,
  name: string,
  exceptId: string,
): Promise<string | null> {
  const [row] = await tx
    .select({ name: units.name })
    .from(units)
    .where(
      and(
        eq(units.workspaceId, workspaceId),
        sql`lower(${units.name}) = lower(${name})`,
        ne(units.id, exceptId),
      ),
    );
  return row?.name ?? null;
}

export function unitRoutes(
  app: FastifyInstance,
  { db, auth, catalog, limits }: UnitRoutesOptions,
): void {
  app.addHook("preHandler", sessionHook(auth, db));
  const typed = app.withTypeProvider<ZodTypeProvider>();

  typed.post(
    "/catalog/units",
    {
      schema: {
        body: createUnitSchema,
        // Stryker disable next-line ObjectLiteral: the schema only documents and strips, and the handler returns exactly its fields
        response: { 200: catalogUnitSchema, 201: catalogUnitSchema },
      },
    },
    async (request, reply) => {
      const { id, name, step } = request.body;
      let result: { unit: CatalogUnit; created: boolean } | { taken: string };
      try {
        result = await db.transaction(async (tx) => {
          const { workspaceId } = await ownWorkspace(tx, request.user, catalog);
          await lockWorkspace(tx, workspaceId);
          const [stored] = await tx
            .select(columns)
            .from(units)
            .where(and(eq(units.workspaceId, workspaceId), eq(units.id, id)));
          if (stored) return { unit: stored, created: false };
          const taken = await nameHolder(tx, workspaceId, name, id);
          if (taken !== null) return { taken };
          const [unit] = await tx
            .insert(units)
            // The real time, as `insertProduct` does: the import tells a
            // workspace's own rows from its seed copy by it.
            .values({
              workspaceId,
              id,
              name,
              step,
              createdAt: sql`clock_timestamp()`,
            })
            .returning(columns);
          // Stryker disable next-line ConditionalExpression: unreachable, an insert returns its row
          // Stryker disable next-line StringLiteral: unreachable, an insert returns its row
          // Stryker disable next-line CallExpression: unreachable, an insert returns its row
          if (!unit) throw new Error("Unit not stored");
          await checkUnitQuota(tx, workspaceId, limits.units);
          return { unit, created: true };
        });
      } catch (error) {
        return nameTaken(error, reply, name);
      }
      if ("taken" in result) return taken(reply, result.taken);
      return reply.code(result.created ? 201 : 200).send(result.unit);
    },
  );

  typed.patch(
    "/catalog/units/:id",
    {
      schema: {
        params: idParams,
        body: updateUnitSchema,
        // Stryker disable next-line ObjectLiteral: the schema only documents and strips, and the handler returns exactly its fields
        response: { 200: catalogUnitSchema },
      },
    },
    async (request, reply) => {
      // PostgreSQL reads a UUID in either case.
      const id = z.uuid().safeParse(request.params.id);
      // Stryker disable next-line ConditionalExpression: a malformed ID matches no unit either, so the lookup answers 404 too
      if (!id.success) return notFound(reply);
      const { name, step } = request.body;
      let result: CatalogUnit | { taken: string } | null;
      try {
        result = await db.transaction(async (tx) => {
          const { workspaceId } = await ownWorkspace(tx, request.user, catalog);
          if (name !== undefined) {
            const taken = await nameHolder(tx, workspaceId, name, id.data);
            if (taken !== null) return { taken };
          }
          const [row] = await tx
            .update(units)
            .set({ name, step })
            .where(
              and(eq(units.workspaceId, workspaceId), eq(units.id, id.data)),
            )
            .returning(columns);
          return row ?? null;
        });
      } catch (error) {
        return nameTaken(error, reply, name);
      }
      if (result === null) return notFound(reply);
      if ("taken" in result) return taken(reply, result.taken);
      return result;
    },
  );

  typed.delete(
    "/catalog/units/:id",
    // Stryker disable next-line ObjectLiteral: the parameter is a string either way, and the handler checks it is a UUID
    { schema: { params: idParams } },
    async (request, reply) => {
      // PostgreSQL reads a UUID in either case.
      const id = z.uuid().safeParse(request.params.id);
      // Stryker disable next-line ConditionalExpression: a malformed ID matches no unit either, so the lookup answers 404 too
      if (!id.success) return notFound(reply);
      const found = await db.transaction(async (tx) => {
        const { workspaceId } = await ownWorkspace(tx, request.user, catalog);
        const inWorkspace = and(
          eq(units.workspaceId, workspaceId),
          eq(units.id, id.data),
        );
        // The row first, locked: an item that picks this unit now waits for
        // the commit and then fails its foreign key, and one stored before
        // gets its label below.
        await tx.select().from(units).where(inWorkspace).for("update");
        // The label before the delete: the foreign key nulls the unit on it.
        await tx
          .update(listItems)
          .set({
            unitLabel: sql`(select ${units.name} from ${units} where ${inWorkspace})`,
          })
          .where(
            and(
              eq(listItems.workspaceId, workspaceId),
              eq(listItems.unitId, id.data),
            ),
          );
        await tx
          .update(templateItems)
          .set({
            unitLabel: sql`(select ${units.name} from ${units} where ${inWorkspace})`,
          })
          .where(
            and(
              eq(templateItems.workspaceId, workspaceId),
              eq(templateItems.unitId, id.data),
            ),
          );
        const deleted = await tx
          .delete(units)
          .where(inWorkspace)
          .returning({ id: units.id });
        return deleted.length > 0;
      });
      return found ? reply.code(204).send() : notFound(reply);
    },
  );

  function nameTaken(
    error: unknown,
    reply: FastifyReply,
    name: string | undefined,
  ) {
    if (!isNameTaken(error)) throw error;
    // Stryker disable next-line ConditionalExpression: a taken name comes only from a write of a name, which is then known
    if (name === undefined) throw error;
    return taken(reply, name);
  }
}

function taken(reply: FastifyReply, name: string) {
  return sendError(
    reply,
    409,
    "name_taken",
    i18n._({ id: "A unit named {name} already exists.", values: { name } }),
  );
}

function notFound(reply: FastifyReply) {
  return sendError(reply, 404, "not_found", "Not found");
}
