// Purpose: the routes of the shopping lists, under /api/lists: show all or one,
// create (empty, a duplicate or from a template), change, save the note,
// archive and unarchive several, delete one or several, set the currency of the
// unarchived ones.
// Logic: all lists are the user's own and those shared with them, which need
// no workspace; one list comes with its items and people, and for a
// collaborator with the owner's categories and units. The first own list
// creates the workspace; creating copies the source and checks the quota in
// the same transaction. An editor may change the sort by category, everything
// else is the owner's: a shared list among the IDs of a duplicate or of a
// change of several lists is 403 [Forbidden], and nothing changes. A change to
// an archived list is 409 [Conflict] list_archived, except unarchiving it.
// Setting a saved order on several lists is all or nothing. A note is saved
// only over the base it was written from, else 409 note_changed.
// Exports: `listsRoutes`, the plugin registered by app.ts, and its options
// `ListsRoutesOptions`.

import {
  archiveListsSchema,
  createListSchema,
  currencyChangedSchema,
  deleteListsSchema,
  listIdsSchema,
  listSchema,
  listsResponseSchema,
  listWithItemsSchema,
  putNoteSchema,
  setCategoryOrderSchema,
  setCurrencySchema,
  updateListSchema,
} from "@szop/shared";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import { withStartingIcons, type Seed } from "../catalog/seed.ts";
import {
  findOwnWorkspace,
  ownWorkspace,
  refuseSharedLists,
  requireListAccess,
} from "../access/workspace.ts";
import type { Auth } from "../auth/auth.ts";
import { sessionHook } from "../auth/session.ts";
import { findCategoryOrderRef } from "../catalog/orders.ts";
import { readListCatalog } from "../catalog/repository.ts";
import type { Database } from "../db/database.ts";
import type { Bus } from "../live/bus.ts";
import {
  announceLists,
  listOf,
  readRecipients,
  recipients,
} from "../live/recipients.ts";
import { lockList } from "../sharing/repository.ts";
import { ClientError, sendError } from "../errors.ts";
import { i18n } from "../i18n/i18n.ts";
import { checkListQuota } from "../limits/quotas.ts";
import type { Limits } from "../limits/limits.ts";
import { listItemsOf, noteChanged } from "../items/repository.ts";
import { peopleOf } from "../sharing/people.ts";
import {
  archiveLists,
  copyIntoList,
  deleteList,
  deleteLists,
  insertList,
  listLists,
  listSharedLists,
  saveNote,
  setListsCategoryOrder,
  setListsCurrency,
  unarchiveLists,
  updateList,
} from "./repository.ts";

export interface ListsRoutesOptions {
  db: Database;
  auth: Auth;
  catalog: Seed;
  limits: Limits;
  bus: Bus;
}

const idParams = z.object({ id: z.string() });

// The lists API (PH-16a spec). Every route reads the session and goes
// through the access layer; a missing or foreign list is one 404.
export function listsRoutes(
  app: FastifyInstance,
  { db, auth, catalog, limits, bus }: ListsRoutesOptions,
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
      const own = context ? await listLists(db, context) : [];
      const shared = request.user
        ? await listSharedLists(db, request.user)
        : [];
      // An ID that is also my own list's opens mine, so the other is left out.
      const ids = new Set(own.map((list) => list.id));
      return {
        lists: own
          .concat(shared.filter((list) => !ids.has(list.id)))
          .toSorted((a, b) => b.createdAt.localeCompare(a.createdAt)),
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
        if (request.user && sourceListId !== undefined)
          await refuseSharedLists(tx, request.user, [sourceListId]);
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
      // A new list has nobody on it but its owner.
      if (created && request.user) {
        await bus.announce([request.user.id], list.id);
      }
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
        "read",
        "allow",
      );
      const owners =
        context.role === "owner" ? null : await readListCatalog(db, context);
      return {
        ...list,
        items: await listItemsOf(db, context),
        categoryOrder: await findCategoryOrderRef(
          db,
          context.workspaceId,
          list.categoryOrderId,
        ),
        people: await peopleOf(db, context),
        catalog: owners && {
          ...owners,
          categories: withStartingIcons(catalog, owners.categories),
        },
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
      const { archived, sortByCategory } = request.body;
      const only = Object.keys(request.body).length === 1;
      const { context } = await requireListAccess(
        db,
        request.user,
        id.data,
        // The one setting an editor may change (SHR-4.2).
        only && sortByCategory !== undefined ? "edit" : "own",
        // Unarchiving is the one change an archived list takes (LST-3.4).
        only && archived === false ? "allow" : "refuse",
      );
      const list = await updateList(db, context, request.body);
      if (!list) return notFound(reply);
      await announceLists(bus, request.log, db, context.workspaceId, [id.data]);
      return list;
    },
  );

  // Everyone on the list writes its note (SHR-4.1).
  typed.put(
    "/lists/:id/note",
    { schema: { params: idParams, body: putNoteSchema } },
    async (request, reply) => {
      if (request.user === null) return unauthorized(reply);
      const id = z.uuid().safeParse(request.params.id);
      // Stryker disable next-line ConditionalExpression: an invalid ID would reach the access layer as undefined and end in the same 404; the guard keeps it from the query
      if (!id.success) return notFound(reply);
      const { context } = await requireListAccess(
        db,
        request.user,
        id.data,
        "shop",
        "refuse",
      );
      if (!(await saveNote(db, context, request.body))) throw noteChanged();
      await announceLists(bus, request.log, db, context.workspaceId, [id.data]);
      return reply.code(204).send();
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
        "own",
        "allow",
      );
      // Read before the deletion takes the people off the list.
      const people = await db.transaction(async (tx) => {
        await lockList(tx, context);
        const found = await readRecipients(tx, request.log, (inner) =>
          recipients(inner, context.workspaceId, [context.listId]),
        );
        return (await deleteList(tx, context)) ? found : null;
      });
      if (people === null) return notFound(reply);
      await bus.announce(people, context.listId);
      return reply.code(204).send();
    },
  );

  // A POST, not a DELETE with a body: some proxies drop a DELETE's body.
  typed.post(
    "/lists/delete",
    { schema: { body: deleteListsSchema } },
    async (request, reply) => {
      const { user } = request;
      if (user === null) return unauthorized(reply);
      const { ids } = request.body;
      const people = await db.transaction(async (tx) => {
        await refuseSharedLists(tx, user, ids);
        const context = await findOwnWorkspace(tx, user);
        if (!context) return [];
        const { workspaceId } = context;
        // In the order of their IDs, so two such requests cannot deadlock.
        for (const listId of ids.toSorted()) {
          await lockList(tx, { workspaceId, listId });
        }
        const found = await readRecipients(tx, request.log, (inner) =>
          recipients(inner, workspaceId, ids),
        );
        await deleteLists(tx, context, ids);
        return found;
      });
      await bus.announce(people, listOf(ids));
      return reply.code(204).send();
    },
  );

  typed.post(
    "/lists/archive",
    { schema: { body: archiveListsSchema } },
    async (request, reply) => {
      if (request.user === null) return unauthorized(reply);
      await refuseSharedLists(
        db,
        request.user,
        request.body.lists.map((list) => list.id),
      );
      const context = await findOwnWorkspace(db, request.user);
      if (context) {
        await archiveLists(db, context, request.body.lists);
        await announceLists(
          bus,
          request.log,
          db,
          context.workspaceId,
          request.body.lists.map((list) => list.id),
        );
      }
      return reply.code(204).send();
    },
  );

  typed.post(
    "/lists/unarchive",
    { schema: { body: listIdsSchema } },
    async (request, reply) => {
      if (request.user === null) return unauthorized(reply);
      await refuseSharedLists(db, request.user, request.body.ids);
      const context = await findOwnWorkspace(db, request.user);
      if (context) {
        await unarchiveLists(db, context, request.body.ids);
        await announceLists(
          bus,
          request.log,
          db,
          context.workspaceId,
          request.body.ids,
        );
      }
      return reply.code(204).send();
    },
  );

  // Without a workspace there is no list to change, and none is made.
  typed.post(
    "/lists/currency",
    {
      schema: {
        body: setCurrencySchema,
        response: { 200: currencyChangedSchema },
      },
    },
    async (request, reply) => {
      if (request.user === null) return unauthorized(reply);
      const context = await findOwnWorkspace(db, request.user);
      const changed = context
        ? await setListsCurrency(db, context, request.body.currency)
        : 0;
      if (context && changed > 0) {
        // Which ones changed is not asked: every list's people are told.
        const people = await readRecipients(db, request.log, async (tx) => {
          const own = await listLists(tx, context);
          const ids = own.map((list) => list.id);
          return recipients(tx, context.workspaceId, ids);
        });
        await bus.announce(people, null);
      }
      return { changed };
    },
  );

  typed.post(
    "/lists/category-order",
    { schema: { body: setCategoryOrderSchema } },
    async (request, reply) => {
      if (request.user === null) return unauthorized(reply);
      const { ids, categoryOrderId } = request.body;
      await refuseSharedLists(db, request.user, ids);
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
      if (result !== "ok") return notFound(reply);
      if (context) {
        await announceLists(bus, request.log, db, context.workspaceId, ids);
      }
      return reply.code(204).send();
    },
  );
}

function unauthorized(reply: Parameters<typeof sendError>[0]) {
  return sendError(reply, 401, "unauthorized", "Sign-in required");
}

function notFound(reply: Parameters<typeof sendError>[0]) {
  return sendError(reply, 404, "not_found", "Not found");
}
