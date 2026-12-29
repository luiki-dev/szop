// Purpose: the routes that add, change and delete an item, under
// /api/lists/:listId/items.
// Logic: reads the session before the body is parsed (the batch takes up to
// 256 KiB, the other routes 16 KiB); checks access to the list first, then
// writes. Checking items and writing their notes is for everybody on the
// list, the rest for its owner and editors; an archived list is refused (409
// list_archived). Adding also checks the quota in the same transaction. A
// batch is one transaction, all or nothing; so is checking many items at once.
// A change that names a unit or category that is not there is 404 [Not found]
// unit_not_found or category_not_found. A note sent with the noteBase it
// replaces is 409 note_changed when someone else has written another.
// Exports: `itemsRoutes`, the plugin registered by app.ts, and its options
// `ItemsRoutesOptions`.

import {
  checkItemsSchema,
  createItemSchema,
  createItemsSchema,
  increaseItemSchema,
  listItemSchema,
  updateItemSchema,
} from "@szop/shared";
import type { FastifyInstance, FastifyRequest } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import { requireListAccess, type ListContext } from "../access/workspace.ts";
import type { Auth } from "../auth/auth.ts";
import { sessionHook } from "../auth/session.ts";
import type { Database } from "../db/database.ts";
import type { Bus } from "../live/bus.ts";
import { announceLists } from "../live/recipients.ts";
import { sendError } from "../errors.ts";
import { i18n } from "../i18n/i18n.ts";
import type { Limits } from "../limits/limits.ts";
import { checkItemQuota } from "../limits/quotas.ts";
import {
  checkItems,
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
  bus: Bus;
}

const listParams = z.object({ listId: z.string() });
const itemParams = z.object({ listId: z.string(), id: z.string() });

// The items API (PH-17 spec). Items nest under their list; a missing or
// foreign list, item, category or unit is one 404 (a change of an item names
// the category or unit in its code).
export function itemsRoutes(
  app: FastifyInstance,
  { db, auth, limits, bus }: ItemsRoutesOptions,
): void {
  // Tells the list's people, once the change is committed.
  const announce = (request: FastifyRequest, context: ListContext) =>
    announceLists(bus, request.log, db, context.workspaceId, [context.listId]);

  // onRequest, before the body is parsed: the batch route's larger body limit
  // must not make the server buffer, parse or validate 256 KiB for a caller
  // without a session (NFR-4.13). Node still drains and discards what arrives.
  app.addHook("onRequest", sessionHook(auth, db));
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
        "edit",
        "refuse",
      );
      // A null from insertItem (the list is gone) leaves the transaction
      // aborted, so it ends here without a check.
      const result = await db.transaction(async (tx) => {
        const inserted = await insertItem(tx, context, request.body);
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
      if (result.created) await announce(request, context);
      return reply.code(result.created ? 201 : 200).send(result.item);
    },
  );

  typed.post(
    "/lists/:listId/items/batch",
    {
      // 500 items take 143 KB with names of 100 one-byte characters and no notes
      // (spec 2.2); the only route above 16 KiB.
      bodyLimit: 256 * 1024,
      // Runs after the plugin's session hook and before the body is parsed.
      onRequest: (request, reply) => {
        if (request.user === null) return Promise.resolve(unauthorized(reply));
        return Promise.resolve();
      },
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
        "edit",
        "refuse",
      );
      try {
        const { items, created } = await db.transaction(async (tx) => {
          const batch = await insertItems(tx, context, request.body.items);
          // A repeated batch inserts nothing, so it is never refused.
          if (batch.created > 0) {
            await checkItemQuota(
              tx,
              { workspaceId: context.workspaceId, id: listId.data },
              limits.itemsPerList,
              (n) =>
                i18n._({
                  id: "Nothing was added. This list has {items, plural, one {# item} other {# items}} and the limit is {max, number}. Untick some products here.",
                  values: {
                    items: n - batch.created,
                    max: limits.itemsPerList,
                  },
                }),
            );
          }
          return batch;
        });
        if (created > 0) await announce(request, context);
        return await reply.code(201).send({ items });
      } catch (error) {
        if (error instanceof ItemNotFound) return notFound(reply);
        throw error;
      }
    },
  );

  typed.patch(
    "/lists/:listId/items",
    {
      // 500 items of an ID and a time take about 60 KB (spec 2.2).
      bodyLimit: 256 * 1024,
      onRequest: (request, reply) => {
        if (request.user === null) return Promise.resolve(unauthorized(reply));
        return Promise.resolve();
      },
      // Stryker disable next-line ObjectLiteral: a path parameter is always a string, so `{}` behaves the same
      schema: {
        params: listParams,
        body: checkItemsSchema,
        // Stryker disable next-line ObjectLiteral: the response schema documents and strips; the handlers already return exactly its fields, so `{}` behaves the same
        response: { 200: z.object({ items: z.array(listItemSchema) }) },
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
        "shop",
        "refuse",
      );
      try {
        const items = await db.transaction((tx) =>
          checkItems(tx, context, request.body.items),
        );
        await announce(request, context);
        return { items };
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
      const { context } = await requireListAccess(
        db,
        request.user,
        ids.listId,
        "edit",
        "refuse",
      );
      const item = await increaseItem(db, context, ids.id, request.body.by);
      if (!item) return notFound(reply);
      await announce(request, context);
      return item;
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
      // What a shopper may change (SHR-4.1).
      const onlyShopping = Object.keys(request.body).every((field) =>
        ["checked", "note", "noteBase"].includes(field),
      );
      const { context } = await requireListAccess(
        db,
        request.user,
        ids.listId,
        onlyShopping ? "shop" : "edit",
        "refuse",
      );
      const item = await updateItem(db, context, ids.id, request.body);
      if (!item) return notFound(reply);
      await announce(request, context);
      return item;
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
      const { context } = await requireListAccess(
        db,
        request.user,
        ids.listId,
        "edit",
        "refuse",
      );
      if (!(await deleteItem(db, context, ids.id))) return notFound(reply);
      await announce(request, context);
      return reply.code(204).send();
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
