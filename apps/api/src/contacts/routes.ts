// Purpose: the routes of a user's contacts, under /api/contacts: read, save,
// change and delete.
// Logic: only with an account: a guest is told 403 [Forbidden]
// account_required before anything is read. The first contact makes the
// workspace when there is none. Every new one locks the workspace's row, and
// the quota is counted after the insert. A repeated ID answers the stored
// contact. A taken address is 409 [Conflict] contact_exists, told by the unique
// constraint. Deleting a contact touches nobody's access, and nothing is
// announced: only its owner sees it.
// Exports: `contactRoutes`, the plugin registered by app.ts.

import {
  contactSchema,
  contactsResponseSchema,
  createContactSchema,
  updateContactSchema,
} from "@szop/shared";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  findOwnWorkspace,
  ownWorkspace,
  requireAccount,
  type Executor,
} from "../access/workspace.ts";
import type { Auth } from "../auth/auth.ts";
import { sessionHook } from "../auth/session.ts";
import { lockWorkspace } from "../catalog/categories.ts";
import type { Seed } from "../catalog/seed.ts";
import type { Database } from "../db/database.ts";
import { ClientError } from "../errors.ts";
import { i18n } from "../i18n/i18n.ts";
import type { Limits } from "../limits/limits.ts";
import { checkContactQuota } from "../limits/quotas.ts";
import {
  deleteContact,
  insertContact,
  isAddressTaken,
  readContacts,
  updateContact,
} from "./repository.ts";

export interface ContactRoutesOptions {
  db: Database;
  auth: Auth;
  catalog: Seed;
  limits: Limits;
}

const idParams = z.object({ id: z.string() });

const notFound = () => new ClientError(404, "not_found", "Not found");

// What a write of an address answers when another contact has it.
function addressTaken(error: unknown): never {
  if (!isAddressTaken(error)) throw error;
  throw new ClientError(
    409,
    "contact_exists",
    i18n._({ id: "You already have a contact with this address." }),
  );
}

export function contactRoutes(
  app: FastifyInstance,
  { db, auth, catalog, limits }: ContactRoutesOptions,
): void {
  app.addHook("preHandler", sessionHook(auth, db));
  const typed = app.withTypeProvider<ZodTypeProvider>();

  // The contact of this ID in the user's workspace, or undefined.
  const find = async (tx: Executor, workspaceId: string, id: string) =>
    (await readContacts(tx, workspaceId, id))[0];

  // The workspace and the ID that a change or a deletion is about.
  async function own(user: { id: string }, raw: string) {
    // PostgreSQL reads a UUID in either case.
    const id = z.uuid().safeParse(raw);
    const context = await findOwnWorkspace(db, user);
    if (!id.success || context === null) throw notFound();
    return { workspaceId: context.workspaceId, id: id.data };
  }

  typed.get(
    "/contacts",
    { schema: { response: { 200: contactsResponseSchema } } },
    async (request) => {
      const context = await findOwnWorkspace(db, requireAccount(request.user));
      return {
        contacts: context ? await readContacts(db, context.workspaceId) : [],
      };
    },
  );

  typed.post(
    "/contacts",
    {
      schema: {
        body: createContactSchema,
        response: { 200: contactSchema, 201: contactSchema },
      },
    },
    async (request, reply) => {
      const user = requireAccount(request.user);
      const contact = request.body;
      const result = await db
        .transaction(async (tx) => {
          const { workspaceId } = await ownWorkspace(tx, user, catalog);
          await lockWorkspace(tx, workspaceId);
          const stored = await find(tx, workspaceId, contact.id);
          if (stored) return { answer: stored, status: 200 as const };
          await insertContact(tx, workspaceId, contact);
          await checkContactQuota(tx, workspaceId, limits.contacts);
          const answer = await find(tx, workspaceId, contact.id);
          if (!answer) throw new Error("Contact not stored");
          return { answer, status: 201 as const };
        })
        .catch(addressTaken);
      return reply.code(result.status).send(result.answer);
    },
  );

  typed.patch(
    "/contacts/:id",
    {
      schema: {
        params: idParams,
        body: updateContactSchema,
        response: { 200: contactSchema },
      },
    },
    async (request) => {
      const user = requireAccount(request.user);
      const { workspaceId, id } = await own(user, request.params.id);
      await updateContact(db, workspaceId, id, request.body).catch(
        addressTaken,
      );
      const answer = await find(db, workspaceId, id);
      if (!answer) throw notFound();
      return answer;
    },
  );

  typed.delete(
    "/contacts/:id",
    { schema: { params: idParams } },
    async (request, reply) => {
      const user = requireAccount(request.user);
      const { workspaceId, id } = await own(user, request.params.id);
      if (!(await deleteContact(db, workspaceId, id))) throw notFound();
      return reply.code(204).send();
    },
  );
}
