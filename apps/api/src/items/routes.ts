// Purpose: the routes that add, change and delete an item, under
// /api/lists/:listId/items.
// Logic: checks access to the list first, then writes; adding also checks the
// quota in the same transaction. A batch is one transaction, all or nothing,
// and takes a larger body than the rest of the API.
// Exports: `itemsRoutes`, the plugin registered by app.ts, and its options
// `ItemsRoutesOptions`.

import {
  createItemSchema,
  createItemsSchema,
  increaseItemSchema,
  listItemSchema,
  updateItemSchema,
} from "@szop/shared";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import { requireListAccess } from "../access/workspace.ts";
import type { Auth } from "../auth/auth.ts";
import { sessionHook } from "../auth/session.ts";
import type { Database } from "../db/database.ts";
import { sendError } from "../errors.ts";
import type { Limits } from "../limits/limits.ts";
import { checkItemQuota } from "../limits/quotas.ts";
import {
  deleteItem,
  increaseItem,
  insertItem,
  insertItems,
  ItemNotFound,
  updateItem,
} from "./repository.ts";

export interface ItemsRoutesOptions {
  db: Database;
  auth: Auth;
  limits: Limits;
}

const listParams = z.object({ listId: z.string() });
const itemParams = z.object({ listId: z.string(), id: z.string() });

// The items API (PH-17 spec). Items nest under their list; a missing or
// foreign list, item, category or unit is one 404.
export function itemsRoutes(
  app: FastifyInstance,
  { db, auth, limits }: ItemsRoutesOptions,
): void {
  app.addHook("preHandler", sessionHook(auth, db));
  const typed = app.withTypeProvider<ZodTypeProvider>();

  typed.post(
    "/lists/:listId/items",
    {
      // Stryker disable next-line ObjectLiteral: a path parameter is always a string, so `{}` behaves the same
      schema: {
        params: listParams,
        body: createItemSchema,
        // Stryker disable next-line ObjectLiteral: the response schema documents and strips; the handlers already return exactly its fields, so `{}` behaves the same
        response: { 200: listItemSchema, 201: listItemSchema },
      },
    },
    async (request, reply) => {
      if (request.user === null) return unauthorized(reply);
      const listId = z.uuid().safeParse(request.params.listId);
      // Stryker disable next-line ConditionalExpression: an invalid ID would reach the access layer as undefined and end in the same 404; the guard keeps it from the query
      if (!listId.success) return notFound(reply);
      const { context } = await requireListAccess(
        db,
        request.user,
        listId.data,
      );
      // A null from insertItem (the list is gone) leaves the transaction
      // aborted, so it ends here without a check.
      const result = await db.transaction(async (tx) => {
        const inserted = await insertItem(
          tx,
          context,
          listId.data,
          request.body,
        );
        if (inserted?.created) {
          await checkItemQuota(
            tx,
            { workspaceId: context.workspaceId, id: listId.data },
            limits.itemsPerList,
          );
        }
        return inserted;
      });
      if (result === null) return notFound(reply);
      return reply.code(result.created ? 201 : 200).send(result.item);
    },
  );

  typed.post(
    "/lists/:listId/items/batch",
    {
      // 500 items of 4-byte characters in every field are about 1.3 MB; the app's 16 KiB is too small.
      bodyLimit: 2 * 1024 * 1024,
      // Stryker disable next-line ObjectLiteral: a path parameter is always a string, so `{}` behaves the same
      schema: {
        params: listParams,
        body: createItemsSchema,
        // Stryker disable next-line ObjectLiteral: the response schema documents and strips; the handlers already return exactly its fields, so `{}` behaves the same
        response: { 201: z.object({ items: z.array(listItemSchema) }) },
      },
    },
    async (request, reply) => {
      if (request.user === null) return unauthorized(reply);
      const listId = z.uuid().safeParse(request.params.listId);
      // Stryker disable next-line ConditionalExpression: an invalid ID would reach the access layer as undefined and end in the same 404; the guard keeps it from the query
      if (!listId.success) return notFound(reply);
      const { context } = await requireListAccess(
        db,
        request.user,
        listId.data,
      );
      try {
        const items = await db.transaction(async (tx) => {
          const batch = await insertItems(
            tx,
            context,
            listId.data,
            request.body.items,
          );
          // A repeated batch inserts nothing, so it is never refused.
          if (batch.created > 0) {
            await checkItemQuota(
              tx,
              { workspaceId: context.workspaceId, id: listId.data },
              limits.itemsPerList,
              (n) =>
                `Nothing was added. This list has ${String(n - batch.created)} items and the limit is ${String(limits.itemsPerList)}. Untick some products here.`,
            );
          }
          return batch.items;
        });
        return await reply.code(201).send({ items });
      } catch (error) {
        if (error instanceof ItemNotFound) return notFound(reply);
        throw error;
      }
    },
  );

  typed.post(
    "/lists/:listId/items/:id/increase",
    {
      // Stryker disable next-line ObjectLiteral: a path parameter is always a string, so `{}` behaves the same
      schema: {
        params: itemParams,
        body: increaseItemSchema,
        // Stryker disable next-line ObjectLiteral: the response schema documents and strips; the handlers already return exactly its fields, so `{}` behaves the same
        response: { 200: listItemSchema },
      },
    },
    async (request, reply) => {
      if (request.user === null) return unauthorized(reply);
      const ids = parseIds(request.params);
      // Stryker disable next-line ConditionalExpression: an invalid ID would reach the access layer as undefined and end in the same 404; the guard keeps it from the query
      if (!ids) return notFound(reply);
      const { context } = await requireListAccess(db, request.user, ids.listId);
      const item = await increaseItem(
        db,
        context,
        ids.listId,
        ids.id,
        request.body.by,
      );
      return item ?? notFound(reply);
    },
  );

  typed.patch(
    "/lists/:listId/items/:id",
    {
      // Stryker disable next-line ObjectLiteral: a path parameter is always a string, so `{}` behaves the same
      schema: {
        params: itemParams,
        body: updateItemSchema,
        // Stryker disable next-line ObjectLiteral: the response schema documents and strips; the handlers already return exactly its fields, so `{}` behaves the same
        response: { 200: listItemSchema },
      },
    },
    async (request, reply) => {
      if (request.user === null) return unauthorized(reply);
      const ids = parseIds(request.params);
      // Stryker disable next-line ConditionalExpression: an invalid ID would reach the access layer as undefined and end in the same 404; the guard keeps it from the query
      if (!ids) return notFound(reply);
      const { context } = await requireListAccess(db, request.user, ids.listId);
      const item = await updateItem(
        db,
        context,
        ids.listId,
        ids.id,
        request.body,
      );
      return item ?? notFound(reply);
    },
  );

  typed.delete(
    "/lists/:listId/items/:id",
    // Stryker disable next-line ObjectLiteral: a path parameter is always a string, so `{}` behaves the same
    { schema: { params: itemParams } },
    async (request, reply) => {
      if (request.user === null) return unauthorized(reply);
      const ids = parseIds(request.params);
      // Stryker disable next-line ConditionalExpression: an invalid ID would reach the access layer as undefined and end in the same 404; the guard keeps it from the query
      if (!ids) return notFound(reply);
      const { context } = await requireListAccess(db, request.user, ids.listId);
      return (await deleteItem(db, context, ids.listId, ids.id))
        ? reply.code(204).send()
        : notFound(reply);
    },
  );
}

function parseIds(params: { listId: string; id: string }) {
  const parsed = z.object({ listId: z.uuid(), id: z.uuid() }).safeParse(params);
  return parsed.success ? parsed.data : null;
}

function unauthorized(reply: Parameters<typeof sendError>[0]) {
  return sendError(reply, 401, "unauthorized", "Sign-in required");
}

function notFound(reply: Parameters<typeof sendError>[0]) {
  return sendError(reply, 404, "not_found", "Not found");
}
