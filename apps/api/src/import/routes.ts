// Purpose: the routes under /api/import: what there is to import, import the
// chosen lists and templates and the guest's own products, or discard them all.
// Logic: both writes run in one transaction that locks the guest, so that two
// requests at once cannot copy the lists twice; the import checks the quotas,
// and both delete the guest at the end.
// Exports: `importRoutes` (the plugin registered by app.ts), its options
// `ImportRoutesOptions`, and `guard` (the check that the caller is an account,
// used by account/routes.ts too).

import {
  discardedSchema,
  discardListsSchema,
  importedSchema,
  importListsSchema,
  importSummarySchema,
} from "@szop/shared";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import type { Seed } from "../catalog/seed.ts";
import type { Auth } from "../auth/auth.ts";
import { sessionHook, type SessionUser } from "../auth/session.ts";
import type { Database } from "../db/database.ts";
import { sendError } from "../errors.ts";
import { i18n } from "../i18n/i18n.ts";
import type { Limits } from "../limits/limits.ts";
import type { Bus } from "../live/bus.ts";
import { circleOfDeleted } from "../live/recipients.ts";
import {
  checkListQuota,
  checkProductQuota,
  checkTemplateQuota,
  QuotaExceeded,
} from "../limits/quotas.ts";
import { findOwnWorkspace, ownWorkspace } from "../access/workspace.ts";
import {
  countGuestLists,
  deleteUser,
  findImportGuest,
  insertCopies,
  readGuestLists,
  readGuestTemplates,
  readSummary,
} from "./repository.ts";

export interface ImportRoutesOptions {
  db: Database;
  auth: Auth;
  catalog: Seed;
  limits: Limits;
  bus: Bus;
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
  { db, auth, catalog, limits, bus }: ImportRoutesOptions,
): void {
  app.addHook("preHandler", sessionHook(auth, db));
  const typed = app.withTypeProvider<ZodTypeProvider>();

  typed.get(
    "/import",
    // Stryker disable next-line ObjectLiteral: the response schema documents and strips; the handler already returns exactly its fields, so `{}` behaves the same
    { schema: { response: { 200: importSummarySchema, 204: z.void() } } },
    async (request, reply) => {
      const user = guard(request, reply);
      if (user === null) return reply;
      const guestId = await findImportGuest(db, user.sessionId);
      const summary =
        guestId && (await readSummary(db, guestId, user.id, catalog));
      if (summary) return summary;
      return reply.code(204).send();
    },
  );

  // Copies the ticked lists into the account and deletes the guest, all in one
  // transaction. The guest's row is locked first, so two tabs or two sessions import once.
  typed.post(
    "/import",
    {
      schema: {
        body: importListsSchema,
        // Stryker disable next-line ObjectLiteral: the schema only documents and strips, and the handler returns exactly its fields
        response: { 200: importedSchema },
      },
    },
    async (request, reply) => {
      const user = guard(request, reply);
      if (user === null) return reply;
      const { listIds, templateIds } = request.body;
      // Who saw the guest, and the account, which gets the lists.
      let people: string[] = [];
      const result = await db.transaction(async (tx) => {
        const guestId = await findImportGuest(tx, user.sessionId, {
          lock: true,
        });
        if (guestId === null) return "nothing_to_import" as const;
        const from = await findOwnWorkspace(tx, { id: guestId });
        // An empty choice reads nothing: it imports no list, or no template.
        const rows =
          from &&
          (listIds.length === 0
            ? { lists: [], items: [] }
            : await readGuestLists(tx, from, listIds));
        const templateRows =
          from &&
          (templateIds.length === 0
            ? { templates: [], items: [] }
            : await readGuestTemplates(tx, from, templateIds));
        if (!from || !rows || !templateRows) return "unknown_list" as const;
        // Reads only `rows`, so a refusal inserts nothing. Either check throws,
        // which rolls the whole import back.
        for (const list of rows.lists) {
          const items = rows.items.filter((i) => i.listId === list.id).length;
          if (items > limits.itemsPerList) {
            throw new QuotaExceeded(
              i18n._({
                id: "Nothing was imported. “{name}” has more than {max, number} items, the limit for a list. Untick it here.",
                values: { name: list.name, max: limits.itemsPerList },
              }),
            );
          }
        }
        for (const template of templateRows.templates) {
          const items = templateRows.items.filter(
            (i) => i.templateId === template.id,
          ).length;
          if (items > limits.itemsPerList) {
            throw new QuotaExceeded(
              i18n._({
                id: "Nothing was imported. “{name}” has more than {max, number} items, the limit for a template. Untick it here.",
                values: { name: template.name, max: limits.itemsPerList },
              }),
            );
          }
        }
        const to = await ownWorkspace(tx, user, catalog);
        const copied = await insertCopies(
          tx,
          from,
          to,
          {
            ...rows,
            templates: templateRows.templates,
            templateItems: templateRows.items,
          },
          catalog,
        );
        const imported = copied.lists;
        await checkListQuota(tx, to.workspaceId, limits.lists, (total) =>
          i18n._({
            id: "Nothing was imported. Your account has {lists, plural, one {# list} other {# lists}} and the limit is {max, number}. Untick some lists here, or delete some from your account first.",
            values: { lists: total - imported, max: limits.lists },
          }),
        );
        await checkTemplateQuota(tx, to.workspaceId, limits.templates);
        await checkProductQuota(tx, to.workspaceId, limits.products);
        people = [
          user.id,
          ...(await circleOfDeleted(tx, request.log, guestId)),
        ];
        await deleteUser(tx, guestId);
        return imported + copied.templates;
      });
      if (result === "nothing_to_import") {
        return sendError(reply, 409, "nothing_to_import", "Nothing to import");
      }
      if (result === "unknown_list") {
        return sendError(reply, 400, "unknown_list", "Unknown list");
      }
      await bus.announce(people, null);
      return { imported: result };
    },
  );

  // Deletes the guest and its lists without copying. The same lock as the
  // import, so a discard and an import at once do one of the two.
  typed.post(
    "/import/discard",
    {
      schema: {
        body: discardListsSchema,
        // Stryker disable next-line ObjectLiteral: the schema only documents and strips, and the handler returns exactly its fields
        response: { 200: discardedSchema },
      },
    },
    async (request, reply) => {
      const user = guard(request, reply);
      if (user === null) return reply;
      let people: string[] = [];
      const discarded = await db.transaction(async (tx) => {
        const guestId = await findImportGuest(tx, user.sessionId, {
          lock: true,
        });
        if (guestId === null) return null;
        const n = await countGuestLists(tx, guestId);
        people = [
          user.id,
          ...(await circleOfDeleted(tx, request.log, guestId)),
        ];
        await deleteUser(tx, guestId);
        return n;
      });
      if (discarded === null) {
        return sendError(reply, 409, "nothing_to_import", "Nothing to import");
      }
      await bus.announce(people, null);
      return { discarded };
    },
  );
}
