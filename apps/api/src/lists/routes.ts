// Purpose: the routes of the shopping lists, under /api/lists: show all or one,
// create (empty, a duplicate or from a template), change, archive and
// unarchive several, delete one or several.
// Logic: without a workspace, reading all lists gives an empty answer and
// reading one gives a 404 [Not found]; the first list creates the workspace;
// creating copies the source and checks the quota in the same transaction; a
// change to an archived list is 409 [Conflict] list_archived, except
// unarchiving it. Setting a saved order on several lists is all or nothing.
// Exports: `listsRoutes`, the plugin registered by app.ts, and its options
// `ListsRoutesOptions`.

import {
  archiveListsSchema,
  createListSchema,
  deleteListsSchema,
  listIdsSchema,
  listSchema,
  listsResponseSchema,
  listWithItemsSchema,
  setCategoryOrderSchema,
  updateListSchema,
} from "@szop/shared";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import type { Seed } from "../catalog/seed.ts";
import {
  findOwnWorkspace,
  ownWorkspace,
  requireListAccess,
} from "../access/workspace.ts";
import type { Auth } from "../auth/auth.ts";
import { sessionHook } from "../auth/session.ts";
import { findCategoryOrderRef } from "../catalog/orders.ts";
import type { Database } from "../db/database.ts";
import { ClientError, sendError } from "../errors.ts";
import { i18n } from "../i18n/i18n.ts";
import { checkListQuota } from "../limits/quotas.ts";
import type { Limits } from "../limits/limits.ts";
import { listItemsOf } from "../items/repository.ts";
import {
  archiveLists,
  copyIntoList,
  deleteList,
  deleteLists,
  insertList,
  listLists,
  setListsCategoryOrder,
  unarchiveLists,
  updateList,
} from "./repository.ts";

export interface ListsRoutesOptions {
  db: Database;
  auth: Auth;
  catalog: Seed;
  limits: Limits;
}

const idParams = z.object({ id: z.string() });

// The lists API (PH-16a spec). Every route reads the session and goes
// through the access layer; a missing or foreign list is one 404.
export function listsRoutes(
  app: FastifyInstance,
  { db, auth, catalog, limits }: ListsRoutesOptions,
): void {
  // The lists plugin adds the hook to its own routes only; the catalog plugin
  // does the same for its route (ACC-1.3).
  app.addHook("preHandler", sessionHook(auth, db));
  const typed = app.withTypeProvider<ZodTypeProvider>();

  typed.get(
    "/lists",
    // Stryker disable next-line ObjectLiteral: the response schema documents and strips; the handlers already return exactly its fields, so `{}` behaves the same
    { schema: { response: { 200: listsResponseSchema } } },
    async (request) => {
      const context = await findOwnWorkspace(db, request.user);
      return {
        lists: context ? await listLists(db, context) : [],
        hasWorkspace: context !== null,
      };
    },
  );

  typed.post(
    "/lists",
    {
      schema: {
        body: createListSchema,
        // Stryker disable next-line ObjectLiteral: the response schema documents and strips; the handlers already return exactly its fields, so `{}` behaves the same
        response: { 200: listSchema, 201: listSchema },
      },
    },
    async (request, reply) => {
      const { sourceListId, templateId, ...fields } = request.body;
      const { list, created } = await db.transaction(async (tx) => {
        const context = await ownWorkspace(tx, request.user, catalog);
        const inserted = await insertList(tx, context, fields);
        // A repeated ID copies nothing again and checks no quota.
        if (!inserted.created) return inserted;
        const from =
          sourceListId !== undefined
            ? { sourceListId }
            : templateId !== undefined
              ? { templateId }
              : null;
        const list = from
          ? await copyIntoList(tx, context, fields.id, from)
          : inserted.list;
        // The throw rolls the new list back.
        if (list === null) throw new ClientError(404, "not_found", "Not found");
        await checkListQuota(tx, context.workspaceId, limits.lists);
        return { list, created: true };
      });
      return reply.code(created ? 201 : 200).send(list);
    },
  );

  typed.get(
    "/lists/:id",
    // Stryker disable next-line ObjectLiteral: a path parameter is always a string and the response schema only strips what the handler already leaves out, so `{}` behaves the same
    {
      // Stryker disable next-line ObjectLiteral: a path parameter is always a string, so `{}` behaves the same
      schema: {
        params: idParams,
        // Stryker disable next-line ObjectLiteral: the response schema documents and strips; the handler already returns exactly its fields, so `{}` behaves the same
        response: { 200: listWithItemsSchema },
      },
    },
    async (request, reply) => {
      const id = z.uuid().safeParse(request.params.id);
      // Stryker disable next-line ConditionalExpression: an invalid ID would reach the access layer as undefined and end in the same 404; the guard keeps it from the query
      if (!id.success) return notFound(reply);
      const { context, list } = await requireListAccess(
        db,
        request.user,
        id.data,
        // Stryker disable next-line StringLiteral: only "write" is checked against the mode, so any other string reads the same
        "read",
      );
      return {
        ...list,
        items: await listItemsOf(db, context, id.data),
        categoryOrder: await findCategoryOrderRef(
          db,
          context.workspaceId,
          list.categoryOrderId,
        ),
      };
    },
  );

  typed.patch(
    "/lists/:id",
    {
      schema: {
        params: idParams,
        body: updateListSchema,
        // Stryker disable next-line ObjectLiteral: the response schema documents and strips; the handlers already return exactly its fields, so `{}` behaves the same
        response: { 200: listSchema },
      },
    },
    async (request, reply) => {
      const id = z.uuid().safeParse(request.params.id);
      // Stryker disable next-line ConditionalExpression: an invalid ID would reach the access layer as undefined and end in the same 404; the guard keeps it from the query
      if (!id.success) return notFound(reply);
      // Unarchiving is the one change an archived list takes (LST-3.4).
      const { archived, ...rest } = request.body;
      const onlyUnarchive =
        archived === false && Object.keys(rest).length === 0;
      const { context } = await requireListAccess(
        db,
        request.user,
        id.data,
        onlyUnarchive
          ? // Stryker disable next-line StringLiteral: only "write" is checked against the mode, so any other string reads the same
            "read"
          : "write",
      );
      const list = await updateList(db, context, id.data, request.body);
      return list ?? notFound(reply);
    },
  );

  typed.delete(
    "/lists/:id",
    // Stryker disable next-line ObjectLiteral: a path parameter is always a string, so `{}` behaves the same
    { schema: { params: idParams } },
    async (request, reply) => {
      if (request.user === null) return unauthorized(reply);
      const id = z.uuid().safeParse(request.params.id);
      // Stryker disable next-line ConditionalExpression: an invalid ID would reach the access layer as undefined and end in the same 404; the guard keeps it from the query
      if (!id.success) return notFound(reply);
      const { context } = await requireListAccess(
        db,
        request.user,
        id.data,
        // Stryker disable next-line StringLiteral: only "write" is checked against the mode, so any other string reads the same
        "read",
      );
      return (await deleteList(db, context, id.data))
        ? reply.code(204).send()
        : notFound(reply);
    },
  );

  // A POST, not a DELETE with a body: some proxies drop a DELETE's body.
  typed.post(
    "/lists/delete",
    { schema: { body: deleteListsSchema } },
    async (request, reply) => {
      if (request.user === null) return unauthorized(reply);
      await db.transaction(async (tx) => {
        const context = await findOwnWorkspace(tx, request.user);
        if (context) await deleteLists(tx, context, request.body.ids);
      });
      return reply.code(204).send();
    },
  );

  typed.post(
    "/lists/archive",
    { schema: { body: archiveListsSchema } },
    async (request, reply) => {
      if (request.user === null) return unauthorized(reply);
      const context = await findOwnWorkspace(db, request.user);
      if (context) await archiveLists(db, context, request.body.lists);
      return reply.code(204).send();
    },
  );

  typed.post(
    "/lists/unarchive",
    { schema: { body: listIdsSchema } },
    async (request, reply) => {
      if (request.user === null) return unauthorized(reply);
      const context = await findOwnWorkspace(db, request.user);
      if (context) await unarchiveLists(db, context, request.body.ids);
      return reply.code(204).send();
    },
  );

  typed.post(
    "/lists/category-order",
    { schema: { body: setCategoryOrderSchema } },
    async (request, reply) => {
      if (request.user === null) return unauthorized(reply);
      const { ids, categoryOrderId } = request.body;
      const context = await findOwnWorkspace(db, request.user);
      // Without a workspace there is no order to set and no list to change.
      const result = context
        ? await setListsCategoryOrder(db, context, ids, categoryOrderId)
        : categoryOrderId === null
          ? "ok"
          : "not_found";
      if (result === "archived") {
        return sendError(
          reply,
          409,
          "list_archived",
          i18n._({ id: "This list is archived. Unarchive it to change it." }),
        );
      }
      return result === "ok" ? reply.code(204).send() : notFound(reply);
    },
  );
}

function unauthorized(reply: Parameters<typeof sendError>[0]) {
  return sendError(reply, 401, "unauthorized", "Sign-in required");
}

function notFound(reply: Parameters<typeof sendError>[0]) {
  return sendError(reply, 404, "not_found", "Not found");
}
