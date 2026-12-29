// Purpose: joining a list by its link, under /api/join: the preview of what
// the link opens, and the joining itself.
// Logic: the preview changes nothing and needs no session, so a mail program
// that opens the address uses nothing up. Joining runs in one transaction:
// it locks the person, the list and the link, and decides on what it reads
// after the locks, so of two people with one emailed link, or for the last
// place, one joins. A person who has the list already just opens it. Every
// link that doesn't work answers the same 404 [Not found] link_dead.
// Exports: `joinRoutes`, the plugin registered by app.ts, and its options
// `JoinRoutesOptions`.

import {
  joinedSchema,
  joinPreviewSchema,
  joinSchema,
  type ListRole,
} from "@szop/shared";
import { and, eq, isNull } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import type { Executor } from "../access/workspace.ts";
import type { Auth } from "../auth/auth.ts";
import {
  sendGuestConverted,
  sendSessionEnded,
  sessionHook,
} from "../auth/session.ts";
import type { Database } from "../db/database.ts";
import {
  listLinks,
  listMembers,
  lists,
  sessions,
  users,
  workspaces,
} from "../db/schema.ts";
import { ClientError } from "../errors.ts";
import { i18n } from "../i18n/i18n.ts";
import type { Limits } from "../limits/limits.ts";
import type { Bus } from "../live/bus.ts";
import { announceLists } from "../live/recipients.ts";
import { listFull } from "./people.ts";
import { lockList } from "./repository.ts";
import { readToken } from "./token.ts";

export interface JoinRoutesOptions {
  db: Database;
  auth: Auth;
  limits: Limits;
  secret: string;
  bus: Bus;
}

type Link = typeof listLinks.$inferSelect;

// What a link opens for a person: a list they have, with their own level, or
// one to join, with the link's.
interface Opened {
  workspaceId: string;
  listId: string;
  role: ListRole;
  member: boolean;
  // The link that brings something: none when the person came by it before, or
  // owns the list.
  link?: Link;
}

const linkDead = () =>
  new ClientError(
    404,
    "link_dead",
    i18n._({ id: "This link no longer works." }),
  );

export function joinRoutes(
  app: FastifyInstance,
  { db, auth, limits, secret, bus }: JoinRoutesOptions,
): void {
  app.addHook("preHandler", sessionHook(auth, db));
  const typed = app.withTypeProvider<ZodTypeProvider>();

  // The steps of the PH-32 spec, 2.5 point 6, up to the writing. Joining asks
  // with `lock`, in a transaction: the first look at the link only says which
  // list to lock.
  async function open(
    tx: Executor,
    token: string,
    userId: string | undefined,
    lock: boolean,
  ): Promise<Opened> {
    const linkId = readToken(secret, token);
    // Stryker disable next-line ConditionalExpression: no link has the ID null, so it only saves a query
    if (linkId === null) throw linkDead();
    const findLink = () =>
      tx.select().from(listLinks).where(eq(listLinks.id, linkId));
    let [link] = await findLink();
    if (link && lock) {
      await lockList(tx, link);
      [link] = await findLink().for("update");
    }

    // Stryker disable next-line ConditionalExpression: without a user no membership is found, so it only saves a query
    if (userId !== undefined) {
      const [cameByIt] = await tx
        .select()
        .from(listMembers)
        .where(
          and(eq(listMembers.userId, userId), eq(listMembers.linkId, linkId)),
        );
      if (cameByIt) return { ...cameByIt, member: true };
    }
    // Stryker disable next-line EqualityOperator: a link opened at the very millisecond it ends
    if (!link || link.expiresAt <= new Date()) throw linkDead();

    const { workspaceId, listId } = link;
    // Stryker disable next-line ConditionalExpression: without a user no list and no membership is found, so it only saves two queries
    if (userId !== undefined) {
      // At most one list of an ID is open to a person: their own, or one shared
      // with them (2.5 point 1).
      const [own] = await tx
        .select({ workspaceId: lists.workspaceId })
        .from(lists)
        .innerJoin(workspaces, eq(workspaces.id, lists.workspaceId))
        .where(and(eq(workspaces.userId, userId), eq(lists.id, listId)));
      const [shared] = await tx
        .select()
        .from(listMembers)
        .where(
          and(eq(listMembers.userId, userId), eq(listMembers.listId, listId)),
        );
      const theirs = own ?? shared;
      if (theirs && theirs.workspaceId !== workspaceId) throw linkDead();
      if (own) return { workspaceId, listId, role: "owner", member: true };
      if (shared) {
        return { workspaceId, listId, role: shared.role, member: true, link };
      }
    }
    const people = await tx.$count(
      listMembers,
      and(
        eq(listMembers.workspaceId, workspaceId),
        eq(listMembers.listId, listId),
      ),
    );
    if (people >= limits.peoplePerList) throw listFull(limits);
    return { workspaceId, listId, role: link.role, member: false, link };
  }

  typed.get(
    "/join",
    {
      schema: {
        querystring: z.object({ token: z.string() }),
        // Stryker disable next-line ObjectLiteral: the response schema documents and strips; the handler already returns exactly its fields, so `{}` behaves the same
        response: { 200: joinPreviewSchema },
      },
    },
    async (request) => {
      const { workspaceId, listId, role, member } = await open(
        db,
        request.query.token,
        request.user?.id,
        // Stryker disable next-line BooleanLiteral: the preview only spares the locks
        false,
      );
      const [list] = await db
        .select({ listName: lists.name, sharedBy: users.name })
        .from(lists)
        .innerJoin(workspaces, eq(workspaces.id, lists.workspaceId))
        .innerJoin(users, eq(users.id, workspaces.userId))
        .where(and(eq(lists.workspaceId, workspaceId), eq(lists.id, listId)));
      // Deleted a moment ago, and its links with it.
      // Stryker disable next-line ConditionalExpression: unreachable without a race
      if (!list) throw linkDead();
      return { ...list, role, member };
    },
  );

  typed.post(
    "/join",
    {
      schema: {
        body: joinSchema,
        // Stryker disable next-line ObjectLiteral: the response schema documents and strips; the handler already returns exactly its fields, so `{}` behaves the same
        response: { 200: joinedSchema },
      },
    },
    async (request, reply) => {
      const { user } = request;
      if (user === null) {
        throw new ClientError(401, "unauthorized", "Sign-in required");
      }
      const { token, name } = request.body;
      // The workspace of the list, when the joining changed something on it.
      let changed: string | undefined;
      const joined = await db.transaction(async (tx) => {
        // Read again under a lock: a confirmation, a login or a deletion of
        // this person may have come first, and any later one waits for this.
        const [self] = await tx
          .select({ isGuest: users.isAnonymous, converted: users.convertedAt })
          .from(users)
          .where(eq(users.id, user.id))
          .for("share");
        if (!self) return sendSessionEnded;
        if (self.converted) return sendGuestConverted;
        // Logged in meanwhile: nothing would move this list to the account.
        const loggedIn = await tx.$count(
          sessions,
          eq(sessions.guestUserId, user.id),
        );
        if (loggedIn > 0) return sendSessionEnded;

        const { workspaceId, listId, member, link } = await open(
          tx,
          token,
          user.id,
          true,
        );
        if (!link) return { listId };
        const invitedEmail = link.email;
        if (!member) {
          const added = await tx
            .insert(listMembers)
            .values({
              userId: user.id,
              workspaceId,
              listId,
              role: link.role,
              guestName: self.isGuest ? name : null,
              invitedEmail,
              linkId: link.id,
            })
            .onConflictDoNothing()
            .returning({ listId: listMembers.listId });
          // They joined another list of the same ID at this moment.
          if (added.length === 0) throw linkDead();
        }
        if (invitedEmail !== null) {
          // For somebody on the list already.
          await tx
            .update(listMembers)
            .set({ invitedEmail })
            .where(
              and(
                eq(listMembers.userId, user.id),
                eq(listMembers.listId, listId),
                isNull(listMembers.invitedEmail),
              ),
            );
          // An emailed link takes one person.
          await tx.delete(listLinks).where(eq(listLinks.id, link.id));
        }
        if (!member || invitedEmail !== null) changed = workspaceId;
        return { listId };
      });
      if (typeof joined === "function") return joined(reply);
      // Stryker disable next-line ConditionalExpression: without a workspace nobody is found to tell
      if (changed !== undefined) {
        await announceLists(bus, request.log, db, changed, [joined.listId]);
      }
      return joined;
    },
  );
}
