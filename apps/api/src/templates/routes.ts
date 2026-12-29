// Purpose: the routes of the templates, under /api/templates: show all or one,
// create (empty or from a list), change, delete one or several; and the
// routes that add, change and delete a template's items.
// Logic: a visitor without a session has no templates, and every other address
// needs a session (401 [Unauthorized]); a missing or
// foreign template, list, item, category or unit is one 404 [Not found] (a
// change of an item names the category or unit in its code). The first
// template creates the workspace. Creating copies the source list and checks
// the quota in the same transaction, and a list shared with the user is
// refused as a source, 403 [Forbidden]; a name another template has, in any
// letter case, is 409 [Conflict] name_taken, unless it is the same template,
// sent twice at once: that is a 200 [OK]. Adding items checks the quota in the
// same transaction, and a batch is all or nothing. The session is read before
// the body is parsed, since a batch takes up to 256 KiB.
// Exports: `templatesRoutes`, the plugin registered by app.ts, and its options
// `TemplatesRoutesOptions`.

import {
  createTemplateItemSchema,
  createTemplateItemsSchema,
  createTemplateSchema,
  deleteTemplatesSchema,
  templateItemSchema,
  templateSchema,
  templatesResponseSchema,
  templateWithItemsSchema,
  updateTemplateItemSchema,
  updateTemplateSchema,
} from "@szop/shared";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import type { Seed } from "../catalog/seed.ts";
import {
  findOwnWorkspace,
  ownWorkspace,
  refuseSharedLists,
  requireTemplateAccess,
} from "../access/workspace.ts";
import type { Auth } from "../auth/auth.ts";
import { sessionHook } from "../auth/session.ts";
import { findCategoryOrderRef } from "../catalog/orders.ts";
import { isNameTaken } from "../catalog/repository.ts";
import type { Database } from "../db/database.ts";
import { ClientError, sendError } from "../errors.ts";
import { i18n } from "../i18n/i18n.ts";
import { ItemNotFound } from "../items/repository.ts";
import type { Limits } from "../limits/limits.ts";
import {
  checkTemplateItemQuota,
  checkTemplateQuota,
} from "../limits/quotas.ts";
import {
  copyFromList,
  deleteTemplate,
  deleteTemplateItem,
  deleteTemplates,
  findTemplate,
  insertTemplate,
  insertTemplateItem,
  insertTemplateItems,
  listTemplates,
  templateItemsOf,
  updateTemplate,
  updateTemplateItem,
} from "./repository.ts";

export interface TemplatesRoutesOptions {
  db: Database;
  auth: Auth;
  catalog: Seed;
  limits: Limits;
}

const idParams = z.object({ id: z.string() });
const templateParams = z.object({ templateId: z.string() });
const itemParams = z.object({ templateId: z.string(), id: z.string() });

export function templatesRoutes(
  app: FastifyInstance,
  { db, auth, catalog, limits }: TemplatesRoutesOptions,
): void {
  // onRequest, before the body is parsed: see the batch route's larger limit.
  app.addHook("onRequest", sessionHook(auth, db));
  const typed = app.withTypeProvider<ZodTypeProvider>();

  typed.get(
    "/templates",
    // Stryker disable next-line ObjectLiteral: the response schema documents and strips; the handler already returns exactly its fields, so `{}` behaves the same
    { schema: { response: { 200: templatesResponseSchema } } },
    async (request) => {
      const context = await findOwnWorkspace(db, request.user);
      return { templates: context ? await listTemplates(db, context) : [] };
    },
  );

  typed.post(
    "/templates",
    {
      schema: {
        body: createTemplateSchema,
        // Stryker disable next-line ObjectLiteral: the response schema documents and strips; the handler already returns exactly its fields, so `{}` behaves the same
        response: { 200: templateSchema, 201: templateSchema },
      },
    },
    async (request, reply) => {
      const { user } = request;
      if (user === null) return unauthorized(reply);
      const { sourceListId, ...fields } = request.body;
      try {
        const { template, created } = await db.transaction(async (tx) => {
          if (sourceListId !== undefined)
            await refuseSharedLists(tx, user, [sourceListId]);
          const context = await ownWorkspace(tx, user, catalog);
          const inserted = await insertTemplate(tx, context, fields);
          // A repeated ID copies nothing again and checks no quota.
          if (!inserted.created) return inserted;
          const template =
            sourceListId === undefined
              ? inserted.template
              : await copyFromList(tx, context, fields.id, sourceListId);
          // The throw rolls the new template back.
          if (template === null)
            throw new ClientError(404, "not_found", "Not found");
          await checkTemplateQuota(tx, context.workspaceId, limits.templates);
          return { template, created: true };
        });
        return await reply.code(created ? 201 : 200).send(template);
      } catch (error) {
        // Two creates with one ID at once: the second may fail on the name's
        // index before the key's, and the first has committed by then.
        const context = isNameTaken(error)
          ? await findOwnWorkspace(db, user)
          : null;
        const stored = context && (await findTemplate(db, context, fields.id));
        if (stored) return reply.code(200).send(stored);
        return nameTaken(error, reply);
      }
    },
  );

  typed.get(
    "/templates/:id",
    // Stryker disable next-line ObjectLiteral: a path parameter is always a string, so `{}` behaves the same
    {
      schema: {
        params: idParams,
        // Stryker disable next-line ObjectLiteral: the response schema documents and strips; the handler already returns exactly its fields, so `{}` behaves the same
        response: { 200: templateWithItemsSchema },
      },
    },
    async (request, reply) => {
      if (request.user === null) return unauthorized(reply);
      const id = z.uuid().safeParse(request.params.id);
      // Stryker disable next-line ConditionalExpression: an invalid ID would reach the access layer as undefined and end in the same 404; the guard keeps it from the query
      if (!id.success) return notFound(reply);
      const { context, template } = await requireTemplateAccess(
        db,
        request.user,
        id.data,
      );
      return {
        ...template,
        items: await templateItemsOf(db, context, id.data),
        categoryOrder: await findCategoryOrderRef(
          db,
          context.workspaceId,
          template.categoryOrderId,
        ),
      };
    },
  );

  typed.patch(
    "/templates/:id",
    {
      schema: {
        params: idParams,
        body: updateTemplateSchema,
        // Stryker disable next-line ObjectLiteral: the response schema documents and strips; the handler already returns exactly its fields, so `{}` behaves the same
        response: { 200: templateSchema },
      },
    },
    async (request, reply) => {
      if (request.user === null) return unauthorized(reply);
      const id = z.uuid().safeParse(request.params.id);
      // Stryker disable next-line ConditionalExpression: an invalid ID would reach the access layer as undefined and end in the same 404; the guard keeps it from the query
      if (!id.success) return notFound(reply);
      const { context } = await requireTemplateAccess(
        db,
        request.user,
        id.data,
      );
      try {
        const template = await updateTemplate(
          db,
          context,
          id.data,
          request.body,
        );
        return await (template ?? notFound(reply));
      } catch (error) {
        return nameTaken(error, reply);
      }
    },
  );

  typed.delete(
    "/templates/:id",
    // Stryker disable next-line ObjectLiteral: a path parameter is always a string, so `{}` behaves the same
    { schema: { params: idParams } },
    async (request, reply) => {
      if (request.user === null) return unauthorized(reply);
      const id = z.uuid().safeParse(request.params.id);
      // Stryker disable next-line ConditionalExpression: an invalid ID would reach the access layer as undefined and end in the same 404; the guard keeps it from the query
      if (!id.success) return notFound(reply);
      const { context } = await requireTemplateAccess(
        db,
        request.user,
        id.data,
      );
      return (await deleteTemplate(db, context, id.data))
        ? reply.code(204).send()
        : notFound(reply);
    },
  );

  // A POST, not a DELETE with a body: some proxies drop a DELETE's body.
  typed.post(
    "/templates/delete",
    { schema: { body: deleteTemplatesSchema } },
    async (request, reply) => {
      if (request.user === null) return unauthorized(reply);
      const context = await findOwnWorkspace(db, request.user);
      if (context) await deleteTemplates(db, context, request.body.ids);
      return reply.code(204).send();
    },
  );

  typed.post(
    "/templates/:templateId/items",
    {
      // Stryker disable next-line ObjectLiteral: a path parameter is always a string, so `{}` behaves the same
      schema: {
        params: templateParams,
        body: createTemplateItemSchema,
        // Stryker disable next-line ObjectLiteral: the response schema documents and strips; the handler already returns exactly its fields, so `{}` behaves the same
        response: { 200: templateItemSchema, 201: templateItemSchema },
      },
    },
    async (request, reply) => {
      if (request.user === null) return unauthorized(reply);
      const templateId = z.uuid().safeParse(request.params.templateId);
      // Stryker disable next-line ConditionalExpression: an invalid ID would reach the access layer as undefined and end in the same 404; the guard keeps it from the query
      if (!templateId.success) return notFound(reply);
      const { context } = await requireTemplateAccess(
        db,
        request.user,
        templateId.data,
      );
      // A null from insertTemplateItem leaves the transaction aborted, so it
      // ends here without a check.
      const result = await db.transaction(async (tx) => {
        const inserted = await insertTemplateItem(
          tx,
          context,
          templateId.data,
          request.body,
        );
        if (inserted?.created) {
          await checkTemplateItemQuota(
            tx,
            { workspaceId: context.workspaceId, id: templateId.data },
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
    "/templates/:templateId/items/batch",
    {
      // As the list's batch: 500 items take 143 KB (spec 2.2).
      bodyLimit: 256 * 1024,
      // Runs after the plugin's session hook and before the body is parsed.
      onRequest: (request, reply) => {
        if (request.user === null) return Promise.resolve(unauthorized(reply));
        return Promise.resolve();
      },
      // Stryker disable next-line ObjectLiteral: a path parameter is always a string, so `{}` behaves the same
      schema: {
        params: templateParams,
        body: createTemplateItemsSchema,
        // Stryker disable next-line ObjectLiteral: the response schema documents and strips; the handler already returns exactly its fields, so `{}` behaves the same
        response: { 201: z.object({ items: z.array(templateItemSchema) }) },
      },
    },
    async (request, reply) => {
      if (request.user === null) return unauthorized(reply);
      const templateId = z.uuid().safeParse(request.params.templateId);
      // Stryker disable next-line ConditionalExpression: an invalid ID would reach the access layer as undefined and end in the same 404; the guard keeps it from the query
      if (!templateId.success) return notFound(reply);
      const { context } = await requireTemplateAccess(
        db,
        request.user,
        templateId.data,
      );
      try {
        const items = await db.transaction(async (tx) => {
          const batch = await insertTemplateItems(
            tx,
            context,
            templateId.data,
            request.body.items,
          );
          // A repeated batch inserts nothing, so it is never refused.
          if (batch.created > 0) {
            await checkTemplateItemQuota(
              tx,
              { workspaceId: context.workspaceId, id: templateId.data },
              limits.itemsPerList,
              (n) =>
                i18n._({
                  id: "Nothing was added. This template has {items, plural, one {# item} other {# items}} and the limit is {max, number}.",
                  values: {
                    items: n - batch.created,
                    max: limits.itemsPerList,
                  },
                }),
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

  typed.patch(
    "/templates/:templateId/items/:id",
    {
      // Stryker disable next-line ObjectLiteral: a path parameter is always a string, so `{}` behaves the same
      schema: {
        params: itemParams,
        body: updateTemplateItemSchema,
        // Stryker disable next-line ObjectLiteral: the response schema documents and strips; the handler already returns exactly its fields, so `{}` behaves the same
        response: { 200: templateItemSchema },
      },
    },
    async (request, reply) => {
      if (request.user === null) return unauthorized(reply);
      const ids = parseIds(request.params);
      // Stryker disable next-line ConditionalExpression: an invalid ID would reach the access layer as undefined and end in the same 404; the guard keeps it from the query
      if (!ids) return notFound(reply);
      const { context } = await requireTemplateAccess(
        db,
        request.user,
        ids.templateId,
      );
      const item = await updateTemplateItem(
        db,
        context,
        ids.templateId,
        ids.id,
        request.body,
      );
      return item ?? notFound(reply);
    },
  );

  typed.delete(
    "/templates/:templateId/items/:id",
    // Stryker disable next-line ObjectLiteral: a path parameter is always a string, so `{}` behaves the same
    { schema: { params: itemParams } },
    async (request, reply) => {
      if (request.user === null) return unauthorized(reply);
      const ids = parseIds(request.params);
      // Stryker disable next-line ConditionalExpression: an invalid ID would reach the access layer as undefined and end in the same 404; the guard keeps it from the query
      if (!ids) return notFound(reply);
      const { context } = await requireTemplateAccess(
        db,
        request.user,
        ids.templateId,
      );
      return (await deleteTemplateItem(db, context, ids.templateId, ids.id))
        ? reply.code(204).send()
        : notFound(reply);
    },
  );
}

function parseIds(params: { templateId: string; id: string }) {
  const parsed = z
    .object({ templateId: z.uuid(), id: z.uuid() })
    .safeParse(params);
  return parsed.success ? parsed.data : null;
}

// The unique index on (workspace, lower(name)) answers a taken name.
function nameTaken(error: unknown, reply: Parameters<typeof sendError>[0]) {
  if (!isNameTaken(error)) throw error;
  return sendError(
    reply,
    409,
    "name_taken",
    i18n._({ id: "A template with this name already exists." }),
  );
}

function unauthorized(reply: Parameters<typeof sendError>[0]) {
  return sendError(reply, 401, "unauthorized", "Sign-in required");
}

function notFound(reply: Parameters<typeof sendError>[0]) {
  return sendError(reply, 404, "not_found", "Not found");
}
