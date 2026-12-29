// Purpose: the routes with which a list's owner shares it, under
// /api/lists/:id: who is on it and what is open, the link to copy, the
// invitations by email, and the people's levels; and leaving a list.
// Logic: only the owner, with an account: a guest is told 403 [Forbidden]
// account_required before the list is looked up; leaving is the exception,
// for any member. An invitation is refused in the order of the spec's 2.5,
// counts against the account's and the app's daily limit, and the email is
// awaited: until it is out, nothing changes that anybody sees. A try handed to
// the sender counts, sent or not; one that never got that far is given back to
// the account. A contact in the invitation is saved in the transaction that
// opens it; with no place left for a new contact no letter goes out, and a
// place taken while the letter was on its way only leaves the contact out.
// Exports: `sharingRoutes`, the plugin registered by app.ts, and its options
// `SharingRoutesOptions`.

import {
  inviteSchema,
  shareLinkSchema,
  shareRoleSchema,
  sharingResponseSchema,
  updatePersonSchema,
  type Invite,
  type ShareRole,
} from "@szop/shared";
import { eq } from "drizzle-orm";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  httpError,
  requireAccount,
  requireListAccess,
  type ListContext,
  type Executor,
} from "../access/workspace.ts";
import type { Auth } from "../auth/auth.ts";
import { sessionHook } from "../auth/session.ts";
import { lockWorkspace } from "../catalog/categories.ts";
import { hasContact, saveContact } from "../contacts/repository.ts";
import type { Database } from "../db/database.ts";
import { users } from "../db/schema.ts";
import type { EmailSender } from "../email/sender.ts";
import { invitationEmail } from "../email/templates.ts";
import { ClientError, sendError } from "../errors.ts";
import { i18n, inLanguageOf } from "../i18n/i18n.ts";
import type { RateLimiter } from "../limits/limiter.ts";
import type { CounterName, Limits } from "../limits/limits.ts";
import { contactsFull, countContacts } from "../limits/quotas.ts";
import { refuseTooMany } from "../limits/refuse.ts";
import type { Bus } from "../live/bus.ts";
import {
  announceLists,
  readRecipients,
  recipients,
} from "../live/recipients.ts";
import { listFull, peopleOf } from "./people.ts";
import {
  addressesOf,
  changeRole,
  deleteCopiedLink,
  deleteInvitation,
  leaveList,
  lockList,
  invitationRow,
  openCopiedLinks,
  openInvitation,
  openInvitations,
  removePerson,
  touchInvitation,
  writeCopiedLink,
} from "./repository.ts";
import { linkToken } from "./token.ts";

export interface SharingRoutesOptions {
  db: Database;
  auth: Auth;
  limiter: RateLimiter;
  limits: Limits;
  email: EmailSender;
  secret: string;
  // The app's public address, for the links.
  origin: string;
  bus: Bus;
}

const listParams = z.object({ id: z.string() });
const roleParams = listParams.extend({ role: shareRoleSchema });
const invitationParams = listParams.extend({ invitationId: z.string() });
const personParams = listParams.extend({ userId: z.string() });

const isId = (value: string): boolean => z.uuid().safeParse(value).success;

const notFound = () => new ClientError(404, "not_found", "Not found");

class InvitationCapReached extends Error {
  override name = "InvitationCapReached";
}

export function sharingRoutes(
  app: FastifyInstance,
  options: SharingRoutesOptions,
): void {
  const { db, auth, limiter, limits, email, secret, origin, bus } = options;
  app.addHook("preHandler", sessionHook(auth, db));
  const typed = app.withTypeProvider<ZodTypeProvider>();

  function signedIn(request: FastifyRequest) {
    if (request.user === null) {
      throw new ClientError(401, "unauthorized", "Sign-in required");
    }
    return request.user;
  }

  // The list, for its owner with an account.
  async function ownList(
    request: FastifyRequest,
    listId: string,
    archived: "refuse" | "allow",
  ): Promise<ListContext> {
    const user = requireAccount(request.user);
    if (!isId(listId)) throw notFound();
    const access = await requireListAccess(db, user, listId, "own", archived);
    return access.context;
  }

  // Tells the list's people, once the change is committed.
  const announce = (request: FastifyRequest, context: ListContext) =>
    announceLists(bus, request.log, db, context.workspaceId, [context.listId]);

  // The list's people, read under its lock while nobody is off it yet.
  const peopleUnder = (
    tx: Executor,
    request: FastifyRequest,
    { workspaceId, listId }: ListContext,
  ) =>
    readRecipients(tx, request.log, (inner) =>
      recipients(inner, workspaceId, [listId]),
    );

  const shareUrl = (linkId: string) =>
    `${origin}/join?token=${linkToken(secret, linkId)}`;

  // Sends the invitation of an address, after the checks of the spec's 2.5
  // point 3, in its order. A resend names its invitation, and then no row is
  // made, the level stays and no contact comes with it.
  async function sendInvitation(
    request: FastifyRequest,
    reply: FastifyReply,
    context: ListContext,
    to: string,
    role: ShareRole,
    resent?: string,
    contact?: Invite["contact"],
  ): Promise<FastifyReply> {
    const [sender] = await db
      .select({ email: users.email, language: users.language })
      .from(users)
      .where(eq(users.id, context.user.id));
    // Deleted by another request a moment ago.
    // Stryker disable next-line ConditionalExpression: unreachable without a race, the session was read just before
    if (!sender) throw notFound();
    if (to === sender.email.toLowerCase()) {
      throw new ClientError(
        400,
        "own_address",
        i18n._({ id: "That's your address. Enter another person's address." }),
      );
    }
    const { members, addresses } = await addressesOf(db, context);
    if ([...addresses.values()].some((known) => known.includes(to))) {
      throw new ClientError(
        409,
        "already_member",
        i18n._({ id: "This person already has access to this list." }),
      );
    }
    if (members >= limits.peoplePerList) throw listFull(limits);
    if (
      contact &&
      (await countContacts(db, context.workspaceId)) >= limits.contacts &&
      !(await hasContact(db, context.workspaceId, to))
    ) {
      throw contactsFull(limits.contacts);
    }

    const account: [CounterName, string] = [
      "invitationsPerAccount",
      context.user.id,
    ];
    let waitMs: number;
    let id: string | undefined;
    // Whether the account's try is taken and nothing was handed to the sender.
    let unused = false;
    try {
      // A rejected consume may still have counted: no refund of that one.
      waitMs = await limiter.consume(...account);
      if (waitMs === 0) {
        unused = true;
        // Stryker disable next-line StringLiteral: any key no counter uses counts the same
        if ((await limiter.consume("invitationEmails", "app")) > 0) {
          throw new InvitationCapReached();
        }
        if (resent === undefined) {
          id = await invitationRow(db, context, to, role);
        } else if (await touchInvitation(db, context, resent)) {
          id = resent;
        }
        if (id !== undefined) {
          const url = shareUrl(id);
          const letter = inLanguageOf(sender, () =>
            invitationEmail({ sender: sender.email, url }),
          );
          unused = false;
          await email.send({ to, ...letter });
        }
      }
    } catch (reason) {
      // Never the message, which can quote the address (ADR 0078, decision 5).
      const { name, code } = reason as { name?: unknown; code?: unknown };
      request.log.warn(
        { errorName: name, errorCode: code },
        "invitation not sent",
      );
      if (unused) await giveBack(request, account);
      return sendError(
        reply,
        503,
        "invitation_not_sent",
        i18n._({
          id: "The invitation wasn't sent. Try again or copy the link.",
        }),
      );
    }
    if (waitMs > 0) {
      return refuseTooMany(
        reply,
        waitMs,
        i18n._({
          id: "You can't send any more invitations today. You can copy the link.",
        }),
      );
    }
    // The resent invitation was turned off before its letter could go.
    if (id === undefined) {
      await giveBack(request, account);
      throw notFound();
    }
    const newRole = resent === undefined ? role : undefined;
    const opened = await db.transaction(async (tx) => {
      // The workspace first, as the order of locks has it (see `lockList`).
      // Stryker disable next-line ConditionalExpression: only a lock, whose order matters when two transactions meet
      if (contact) await lockWorkspace(tx, context.workspaceId);
      if (!(await openInvitation(tx, context, id, newRole))) return false;
      // An error would undo the opening of a letter that is out already.
      if (
        contact &&
        !(await saveContact(
          tx,
          context.workspaceId,
          { ...contact, email: to },
          limits.contacts,
        ))
      ) {
        request.log.warn("contact not saved");
      }
      return true;
    });
    // Turned off while the letter was on its way: it stays off.
    if (!opened) throw notFound();
    await announce(request, context);
    return reply.code(resent === undefined ? 201 : 200).send({ id });
  }

  async function giveBack(
    request: FastifyRequest,
    counter: [CounterName, string],
  ): Promise<void> {
    try {
      await limiter.refund(...counter);
    } catch (error) {
      request.log.warn({ err: error }, "Invitation try not given back");
    }
  }

  typed.get(
    "/lists/:id/sharing",
    // Stryker disable next-line ObjectLiteral: a path parameter is always a string and the response schema only strips what the handler already leaves out, so `{}` behaves the same
    {
      // Stryker disable next-line ObjectLiteral: a path parameter is always a string and the response schema only strips what the handler already leaves out, so `{}` behaves the same
      schema: {
        params: listParams,
        // Stryker disable next-line ObjectLiteral: the response schema documents and strips; the handler already returns exactly its fields, so `{}` behaves the same
        response: { 200: sharingResponseSchema },
      },
    },
    async (request) => {
      // Stryker disable next-line StringLiteral: only "refuse" is compared with, so any other text allows
      const context = await ownList(request, request.params.id, "allow");
      const { addresses, guests } = await addressesOf(db, context);
      const people = await peopleOf(db, context);
      const invitations = await openInvitations(db, context);
      const links = await openCopiedLinks(db, context);
      return {
        people: people.map((person) => ({
          ...person,
          // Stryker disable next-line OptionalChaining: everybody read as a person has an entry, unless they left meanwhile
          address: addresses.get(person.id)?.[0] ?? null,
          ...(guests.has(person.id) && { guest: true }),
        })),
        invitations: invitations.map((invitation) => ({
          ...invitation,
          // Only rows with an address are read.
          // Stryker disable next-line StringLiteral: unreachable, the query asks for rows with an address
          email: invitation.email ?? "",
          expiresAt: invitation.expiresAt.toISOString(),
        })),
        links: links.map(({ id, role, expiresAt }) => ({
          url: shareUrl(id),
          role,
          expiresAt: expiresAt.toISOString(),
        })),
      };
    },
  );

  typed.put(
    "/lists/:id/links/:role",
    {
      schema: {
        params: roleParams,
        // Stryker disable next-line ObjectLiteral: the response schema documents and strips; the handler already returns exactly its fields, so `{}` behaves the same
        response: { 200: shareLinkSchema },
      },
    },
    async (request) => {
      const { id, role } = request.params;
      const context = await ownList(request, id, "refuse");
      const link = await writeCopiedLink(db, context, role);
      await announce(request, context);
      return {
        url: shareUrl(link.id),
        role,
        expiresAt: link.expiresAt.toISOString(),
      };
    },
  );

  typed.delete(
    "/lists/:id/links/:role",
    { schema: { params: roleParams } },
    async (request, reply) => {
      const { id, role } = request.params;
      // Stryker disable next-line StringLiteral: only "refuse" is compared with, so any other text allows
      const context = await ownList(request, id, "allow");
      await deleteCopiedLink(db, context, role);
      await announce(request, context);
      return reply.code(204).send();
    },
  );

  typed.post(
    "/lists/:id/invitations",
    { schema: { params: listParams, body: inviteSchema } },
    async (request, reply) => {
      const context = await ownList(request, request.params.id, "refuse");
      const { email: to, role, contact } = request.body;
      return sendInvitation(
        request,
        reply,
        context,
        to,
        role,
        undefined,
        contact,
      );
    },
  );

  typed.post(
    "/lists/:id/invitations/:invitationId/resend",
    // Stryker disable next-line ObjectLiteral: a path parameter is always a string, so `{}` behaves the same
    { schema: { params: invitationParams } },
    async (request, reply) => {
      const context = await ownList(request, request.params.id, "refuse");
      const invitations = await openInvitations(db, context);
      const found = invitations.find(
        (invitation) => invitation.id === request.params.invitationId,
      );
      if (!found?.email) throw notFound();
      return sendInvitation(
        request,
        reply,
        context,
        found.email,
        found.role,
        found.id,
      );
    },
  );

  typed.delete(
    "/lists/:id/invitations/:invitationId",
    // Stryker disable next-line ObjectLiteral: a path parameter is always a string, so `{}` behaves the same
    { schema: { params: invitationParams } },
    async (request, reply) => {
      const { id, invitationId } = request.params;
      // Stryker disable next-line StringLiteral: only "refuse" is compared with, so any other text allows
      const context = await ownList(request, id, "allow");
      if (isId(invitationId)) {
        await deleteInvitation(db, context, invitationId);
        await announce(request, context);
      }
      return reply.code(204).send();
    },
  );

  typed.patch(
    "/lists/:id/people/:userId",
    { schema: { params: personParams, body: updatePersonSchema } },
    async (request, reply) => {
      const { id, userId } = request.params;
      const context = await ownList(request, id, "refuse");
      const { role } = request.body;
      if (!isId(userId) || !(await changeRole(db, context, userId, role))) {
        throw notFound();
      }
      await announce(request, context);
      return reply.code(204).send();
    },
  );

  typed.delete(
    "/lists/:id/people/:userId",
    // Stryker disable next-line ObjectLiteral: a path parameter is always a string, so `{}` behaves the same
    { schema: { params: personParams } },
    async (request, reply) => {
      const { id, userId } = request.params;
      // Stryker disable next-line StringLiteral: only "refuse" is compared with, so any other text allows
      const context = await ownList(request, id, "allow");
      const people = isId(userId)
        ? await removePerson(db, context, userId, (tx) =>
            peopleUnder(tx, request, context),
          )
        : null;
      if (people === null) throw notFound();
      await bus.announce(people, context.listId);
      return reply.code(204).send();
    },
  );

  // A guest too may leave a list (PH-32 spec, task 4).
  typed.delete(
    "/lists/:id/people/me",
    // Stryker disable next-line ObjectLiteral: a path parameter is always a string, so `{}` behaves the same
    { schema: { params: listParams } },
    async (request, reply) => {
      const user = signedIn(request);
      if (!isId(request.params.id)) throw notFound();
      const { context } = await requireListAccess(
        db,
        user,
        request.params.id,
        "read",
        // Stryker disable next-line StringLiteral: only "refuse" is compared with, so any other text allows
        "allow",
      );
      // The owner cannot leave their own list.
      if (context.role === "owner") {
        throw httpError(403, "Forbidden");
      }
      const people = await db.transaction(async (tx) => {
        await lockList(tx, context);
        const found = await peopleUnder(tx, request, context);
        await leaveList(tx, context);
        return found;
      });
      await bus.announce(people, context.listId);
      return reply.code(204).send();
    },
  );
}
