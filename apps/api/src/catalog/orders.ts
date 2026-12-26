// Purpose: the routes of the saved orders of the categories, under
// /api/catalog/orders: list, read one with its positions, save, rename or save
// over, delete; and the read of an order as a list or template shows it.
// Logic: saving and saving over run under the workspace's tree lock, like
// every category write, and copy each category's current position. A repeated
// ID answers the stored order; a name another order has, in any letter case,
// is 409 [Conflict] name_taken; a full quota is 409 quota_exceeded. Deleting
// needs no lock: the foreign keys drop its positions and null the lists' and
// templates' order. A visitor without a session has no orders, and every
// other address needs a session (401 [Unauthorized]); a missing or foreign
// order is 404 [Not found].
// Exports: `categoryOrderRoutes`, the plugin registered by app.ts, and
// `findCategoryOrderRef`, which the lists and templates routes answer with.

import {
  categoryOrderPositionsSchema,
  categoryOrderSchema,
  categoryOrdersResponseSchema,
  compareNames,
  createCategoryOrderSchema,
  updateCategoryOrderSchema,
  type CategoryOrder,
  type CategoryOrderRef,
} from "@szop/shared";
import { and, count, eq, isNotNull, sql } from "drizzle-orm";
import type { FastifyInstance, FastifyReply } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import type { Seed } from "./seed.ts";
import {
  findOwnWorkspace,
  ownWorkspace,
  type Executor,
} from "../access/workspace.ts";
import type { Auth } from "../auth/auth.ts";
import { sessionHook } from "../auth/session.ts";
import type { Database } from "../db/database.ts";
import {
  categories,
  categoryOrderPositions,
  categoryOrders,
  lists,
  templates,
} from "../db/schema.ts";
import { sendError } from "../errors.ts";
import { i18n } from "../i18n/i18n.ts";
import type { Limits } from "../limits/limits.ts";
import { checkCategoryOrderQuota } from "../limits/quotas.ts";
import { lockWorkspace } from "./categories.ts";
import { isNameTaken } from "./repository.ts";

export interface CategoryOrderRoutesOptions {
  db: Database;
  auth: Auth;
  catalog: Seed;
  limits: Limits;
}

const idParams = z.object({ id: z.string() });

// The orders (one, or all) with how many lists and templates use each.
async function readOrders(
  tx: Executor,
  workspaceId: string,
  id?: string,
): Promise<CategoryOrder[]> {
  const rows = await tx
    .select({ id: categoryOrders.id, name: categoryOrders.name })
    .from(categoryOrders)
    .where(
      and(
        eq(categoryOrders.workspaceId, workspaceId),
        id === undefined ? undefined : eq(categoryOrders.id, id),
      ),
    );
  const usage = async (
    table: typeof lists | typeof templates,
  ): Promise<Map<string | null, number>> =>
    new Map(
      (
        await tx
          .select({ id: table.categoryOrderId, n: count() })
          .from(table)
          .where(
            and(
              eq(table.workspaceId, workspaceId),
              isNotNull(table.categoryOrderId),
            ),
          )
          .groupBy(table.categoryOrderId)
      ).map((row) => [row.id, row.n]),
    );
  const [onLists, onTemplates] = await Promise.all([
    usage(lists),
    usage(templates),
  ]);
  return rows
    .map((row) => ({
      ...row,
      listCount: onLists.get(row.id) ?? 0,
      templateCount: onTemplates.get(row.id) ?? 0,
    }))
    .sort((a, b) => compareNames(a.name, b.name));
}

// Replaces the order's positions with the categories' current ones.
async function writePositions(
  tx: Executor,
  workspaceId: string,
  orderId: string,
): Promise<void> {
  await tx
    .delete(categoryOrderPositions)
    .where(
      and(
        eq(categoryOrderPositions.workspaceId, workspaceId),
        eq(categoryOrderPositions.orderId, orderId),
      ),
    );
  const current = await tx
    .select({ id: categories.id, position: categories.position })
    .from(categories)
    .where(eq(categories.workspaceId, workspaceId));
  if (current.length === 0) return;
  await tx.insert(categoryOrderPositions).values(
    current.map(({ id, position }) => ({
      workspaceId,
      orderId,
      categoryId: id,
      position,
    })),
  );
}

// The order as a list or template shows it, or null for none.
export async function findCategoryOrderRef(
  db: Executor,
  workspaceId: string,
  orderId: string | null,
): Promise<CategoryOrderRef | null> {
  // Stryker disable next-line ConditionalExpression: the lookup of `id = NULL` finds nothing and answers null too; the guard only saves the query
  if (orderId === null) return null;
  const [order] = await db
    .select({ id: categoryOrders.id, name: categoryOrders.name })
    .from(categoryOrders)
    .where(
      and(
        eq(categoryOrders.workspaceId, workspaceId),
        eq(categoryOrders.id, orderId),
      ),
    );
  if (!order) return null;
  const rows = await db
    .select({
      id: categoryOrderPositions.categoryId,
      position: categoryOrderPositions.position,
    })
    .from(categoryOrderPositions)
    .where(
      and(
        eq(categoryOrderPositions.workspaceId, workspaceId),
        eq(categoryOrderPositions.orderId, orderId),
      ),
    );
  return {
    ...order,
    positions: Object.fromEntries(rows.map((row) => [row.id, row.position])),
  };
}

export function categoryOrderRoutes(
  app: FastifyInstance,
  { db, auth, catalog, limits }: CategoryOrderRoutesOptions,
): void {
  app.addHook("preHandler", sessionHook(auth, db));
  const typed = app.withTypeProvider<ZodTypeProvider>();

  typed.get(
    "/catalog/orders",
    // Stryker disable next-line ObjectLiteral: the response schema documents and strips; the handler already returns exactly its fields, so `{}` behaves the same
    { schema: { response: { 200: categoryOrdersResponseSchema } } },
    async (request) => {
      const context = await findOwnWorkspace(db, request.user);
      return {
        orders: context ? await readOrders(db, context.workspaceId) : [],
      };
    },
  );

  typed.get(
    "/catalog/orders/:id",
    // Stryker disable next-line ObjectLiteral: the options only describe the schema; without them the handler answers the same
    {
      // Stryker disable next-line ObjectLiteral: a path parameter is always a string and the response schema only strips what the handler already leaves out, so `{}` behaves the same
      schema: {
        params: idParams,
        // Stryker disable next-line ObjectLiteral: the response schema documents and strips; the handler already returns exactly its fields, so `{}` behaves the same
        response: { 200: categoryOrderPositionsSchema },
      },
    },
    async (request, reply) => {
      if (request.user === null) return unauthorized(reply);
      const id = z.uuid().safeParse(request.params.id);
      // Stryker disable next-line ConditionalExpression: a malformed ID matches no order either, so the lookup answers 404 too
      if (!id.success) return notFound(reply);
      const context = await findOwnWorkspace(db, request.user);
      if (context === null) return notFound(reply);
      const order = await findCategoryOrderRef(
        db,
        context.workspaceId,
        id.data,
      );
      if (order === null) return notFound(reply);
      return {
        id: order.id,
        name: order.name,
        positions: Object.entries(order.positions).map(([id, position]) => ({
          id,
          position,
        })),
      };
    },
  );

  typed.post(
    "/catalog/orders",
    {
      schema: {
        body: createCategoryOrderSchema,
        // Stryker disable next-line ObjectLiteral: the response schema documents and strips; the handler already returns exactly its fields, so `{}` behaves the same
        response: { 200: categoryOrderSchema, 201: categoryOrderSchema },
      },
    },
    async (request, reply) => {
      // Stryker disable next-line ConditionalExpression: ownWorkspace answers a missing user with the same 401, so the guard only saves the transaction
      if (request.user === null) return unauthorized(reply);
      const { id, name } = request.body;
      try {
        const { order, created } = await db.transaction(async (tx) => {
          const { workspaceId } = await ownWorkspace(tx, request.user, catalog);
          await lockWorkspace(tx, workspaceId);
          const [stored] = await readOrders(tx, workspaceId, id);
          if (stored) return { order: stored, created: false };
          await tx.insert(categoryOrders).values({ workspaceId, id, name });
          await writePositions(tx, workspaceId, id);
          await checkCategoryOrderQuota(tx, workspaceId, limits.categoryOrders);
          return {
            order: { id, name, listCount: 0, templateCount: 0 },
            created: true,
          };
        });
        return await reply.code(created ? 201 : 200).send(order);
      } catch (error) {
        return await nameTaken(db, request.user, error, reply, name);
      }
    },
  );

  typed.patch(
    "/catalog/orders/:id",
    {
      schema: {
        params: idParams,
        body: updateCategoryOrderSchema,
        // Stryker disable next-line ObjectLiteral: the response schema documents and strips; the handler already returns exactly its fields, so `{}` behaves the same
        response: { 200: categoryOrderSchema },
      },
    },
    async (request, reply) => {
      if (request.user === null) return unauthorized(reply);
      // Stryker disable next-line MethodExpression: Postgres reads a uuid in either case, so upper-casing finds the same row
      const id = z.uuid().toLowerCase().safeParse(request.params.id);
      // Stryker disable next-line ConditionalExpression: a malformed ID matches no order either, so the lookup answers 404 too
      if (!id.success) return notFound(reply);
      const { name, overwrite } = request.body;
      try {
        const order = await db.transaction(async (tx) => {
          const context = await findOwnWorkspace(tx, request.user);
          if (context === null) return null;
          const { workspaceId } = context;
          await lockWorkspace(tx, workspaceId);
          const [stored] = await readOrders(tx, workspaceId, id.data);
          if (!stored) return null;
          await tx
            .update(categoryOrders)
            .set({ name, updatedAt: new Date() })
            .where(
              and(
                eq(categoryOrders.workspaceId, workspaceId),
                eq(categoryOrders.id, id.data),
              ),
            );
          if (overwrite) await writePositions(tx, workspaceId, id.data);
          return { ...stored, name: name ?? stored.name };
        });
        return order ?? (await notFound(reply));
      } catch (error) {
        return await nameTaken(db, request.user, error, reply, name);
      }
    },
  );

  typed.delete(
    "/catalog/orders/:id",
    // Stryker disable next-line ObjectLiteral: the parameter is a string either way, and the handler checks it is a UUID
    { schema: { params: idParams } },
    async (request, reply) => {
      if (request.user === null) return unauthorized(reply);
      const id = z.uuid().safeParse(request.params.id);
      // Stryker disable next-line ConditionalExpression: a malformed ID matches no order either, so the lookup answers 404 too
      if (!id.success) return notFound(reply);
      const context = await findOwnWorkspace(db, request.user);
      if (context === null) return notFound(reply);
      const deleted = await db
        .delete(categoryOrders)
        .where(
          and(
            eq(categoryOrders.workspaceId, context.workspaceId),
            eq(categoryOrders.id, id.data),
          ),
        )
        .returning({ id: categoryOrders.id });
      return deleted.length > 0 ? reply.code(204).send() : notFound(reply);
    },
  );
}

// The stored name is the one in the message: "lidl" beside "Lidl" names "Lidl".
async function nameTaken(
  db: Database,
  user: Parameters<typeof findOwnWorkspace>[1],
  error: unknown,
  reply: FastifyReply,
  name: string | undefined,
) {
  if (!isNameTaken(error)) throw error;
  // Stryker disable next-line ConditionalExpression: a taken name comes only from the insert or the rename, which carry a name
  if (name === undefined) throw error;
  const context = await findOwnWorkspace(db, user);
  // Stryker disable next-line ConditionalExpression: a taken name means the workspace holds an order, so it exists
  if (context === null) throw error;
  const [row] = await db
    .select({ name: categoryOrders.name })
    .from(categoryOrders)
    .where(
      and(
        eq(categoryOrders.workspaceId, context.workspaceId),
        sql`lower(${categoryOrders.name}) = lower(${name})`,
      ),
    );
  return sendError(
    reply,
    409,
    "name_taken",
    // Stryker disable next-line OptionalChaining: unreachable without a race, the other order deleted between the failed write and this read; the mutant would then throw a 500 instead of using the typed name
    i18n._({
      id: "A saved order named {name} already exists.",
      values: { name: row?.name ?? name },
    }),
  );
}

function unauthorized(reply: FastifyReply) {
  return sendError(reply, 401, "unauthorized", "Sign-in required");
}

function notFound(reply: FastifyReply) {
  return sendError(reply, 404, "not_found", "Not found");
}
