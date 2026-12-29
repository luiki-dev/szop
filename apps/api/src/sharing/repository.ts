// Purpose: the database queries of sharing: a list's links and invitations,
// and the changes of its people.
// Logic: a link past its date counts as gone, and writing it again makes a new
// ID. An invitation's row starts not opened (its date is its creation), and
// gets its level and 7 days once the letter is out, so a failure has nothing
// to take back. Taking a level or the access away deletes the copied link the
// person came by and the invitations to their addresses. What adds, moves,
// lowers or removes a person takes the list's lock first; leaving and the
// deletion of a person don't need it.
// Exports: `lockList`, that lock (for join.ts and move.ts too),
// `knownAddresses`, the addresses a list's owner knows a person by, and the
// queries of the sharing routes.

import { sharingLimits, type ShareRole } from "@szop/shared";
import {
  and,
  asc,
  eq,
  gt,
  inArray,
  isNotNull,
  isNull,
  lte,
  or,
  type SQL,
} from "drizzle-orm";
import type { Executor, ListContext } from "../access/workspace.ts";
import type { Database } from "../db/database.ts";
import {
  contacts,
  listLinks,
  listMembers,
  lists,
  users,
  workspaces,
} from "../db/schema.ts";

// Until the transaction ends, nobody else adds, moves, lowers or removes a
// person; one can still leave or be deleted, which only takes them off. Locks
// go in one order everywhere: the person's own row, the list, links, members
// (PH-32 spec, task 5). The workspace comes before the list, since deleting
// the owner's account takes them in that order.
export async function lockList(
  tx: Executor,
  { workspaceId, listId }: Pick<ListContext, "workspaceId" | "listId">,
): Promise<void> {
  await tx
    .select(
      // Stryker disable next-line ObjectLiteral: only the lock matters, nothing is read
      { id: workspaces.id },
    )
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .for("key share");
  await tx
    .select(
      // Stryker disable next-line ObjectLiteral: only the lock matters, nothing is read
      { id: lists.id },
    )
    .from(lists)
    .where(and(eq(lists.workspaceId, workspaceId), eq(lists.id, listId)))
    .for("no key update");
}

// The account's own address, then the invited one: somebody invited at one
// address may join with an account of another. A guest's own is made up.
export function knownAddresses(member: {
  email: string;
  isGuest: boolean | null;
  invitedEmail: string | null;
}): string[] {
  const all = [
    member.isGuest ? null : member.email.toLowerCase(),
    member.invitedEmail,
  ];
  return [...new Set(all.filter((address) => address !== null))];
}

const linksOf = ({ workspaceId, listId }: ListContext) =>
  and(eq(listLinks.workspaceId, workspaceId), eq(listLinks.listId, listId));

const membersOf = ({ workspaceId, listId }: ListContext) =>
  and(eq(listMembers.workspaceId, workspaceId), eq(listMembers.listId, listId));

const memberOf = (context: ListContext, userId: string) =>
  and(membersOf(context), eq(listMembers.userId, userId));

// The owner and the members, with what their addresses are worked out from.
export async function addressesOf(db: Executor, context: ListContext) {
  const account = {
    id: users.id,
    email: users.email,
    isGuest: users.isAnonymous,
  };
  const owner = await db
    .select(account)
    .from(workspaces)
    .innerJoin(users, eq(users.id, workspaces.userId))
    .where(eq(workspaces.id, context.workspaceId));
  const members = await db
    .select({ ...account, invitedEmail: listMembers.invitedEmail })
    .from(listMembers)
    .innerJoin(users, eq(users.id, listMembers.userId))
    .where(membersOf(context));
  return {
    members: members.length,
    guests: new Set(members.filter((row) => row.isGuest).map((row) => row.id)),
    addresses: new Map(
      [...owner.map((row) => ({ ...row, invitedEmail: null })), ...members].map(
        (row) => [row.id, knownAddresses(row)],
      ),
    ),
  };
}

// The invitations that still work, oldest first, with the contact's name.
export function openInvitations(db: Executor, context: ListContext) {
  return db
    .select({
      id: listLinks.id,
      email: listLinks.email,
      name: contacts.name,
      role: listLinks.role,
      expiresAt: listLinks.expiresAt,
    })
    .from(listLinks)
    .leftJoin(
      contacts,
      and(
        eq(contacts.workspaceId, listLinks.workspaceId),
        eq(contacts.email, listLinks.email),
      ),
    )
    .where(
      and(
        linksOf(context),
        isNotNull(listLinks.email),
        gt(listLinks.expiresAt, new Date()),
      ),
    )
    .orderBy(asc(listLinks.id));
}

export function openCopiedLinks(db: Executor, context: ListContext) {
  return db
    .select({
      id: listLinks.id,
      role: listLinks.role,
      expiresAt: listLinks.expiresAt,
    })
    .from(listLinks)
    .where(
      and(
        linksOf(context),
        isNull(listLinks.email),
        gt(listLinks.expiresAt, new Date()),
      ),
    )
    .orderBy(asc(listLinks.role));
}

const newExpiry = (now: Date) =>
  new Date(now.getTime() + sharingLimits.linkDays * 24 * 60 * 60 * 1000);

// A row past its 7 days goes, so that a dead link never works again; one not
// opened (`expires_at` = `created_at`) stays.
const deleteExpired = (db: Executor, same: SQL | undefined, now: Date) =>
  db
    .delete(listLinks)
    .where(
      and(
        same,
        lte(listLinks.expiresAt, now),
        gt(listLinks.expiresAt, listLinks.createdAt),
      ),
    );

// Makes the link to copy of a level, or gives the open one 7 new days.
export async function writeCopiedLink(
  db: Executor,
  context: ListContext,
  role: ShareRole,
): Promise<{ id: string; expiresAt: Date }> {
  const now = new Date();
  const expiresAt = newExpiry(now);
  const { workspaceId, listId } = context;
  await deleteExpired(
    db,
    and(linksOf(context), isNull(listLinks.email), eq(listLinks.role, role)),
    now,
  );
  const [link] = await db
    .insert(listLinks)
    .values({ workspaceId, listId, role, expiresAt })
    .onConflictDoUpdate({
      target: [listLinks.workspaceId, listLinks.listId, listLinks.role],
      targetWhere: isNull(listLinks.email),
      set: { expiresAt, updatedAt: now },
    })
    .returning({ id: listLinks.id });
  // Stryker disable next-line CallExpression,ConditionalExpression,StringLiteral: unreachable, an insert with an update on conflict returns its row
  if (!link) throw new Error("No link written");
  return { id: link.id, expiresAt };
}

// The row an invitation's letter will point at, before it goes out. A new one
// is not opened yet, so it counts as gone; an open one keeps its level and
// date. `updated_at` keeps the cleanup off it while the letter is on its way.
export async function invitationRow(
  db: Executor,
  context: ListContext,
  email: string,
  role: ShareRole,
): Promise<string> {
  const now = new Date();
  const { workspaceId, listId } = context;
  await deleteExpired(
    db,
    and(linksOf(context), eq(listLinks.email, email)),
    now,
  );
  const [row] = await db
    .insert(listLinks)
    .values({
      workspaceId,
      listId,
      role,
      email,
      createdAt: now,
      expiresAt: now,
    })
    .onConflictDoUpdate({
      target: [listLinks.workspaceId, listLinks.listId, listLinks.email],
      targetWhere: isNotNull(listLinks.email),
      set: { updatedAt: now },
    })
    .returning({ id: listLinks.id });
  // Stryker disable next-line CallExpression,ConditionalExpression,StringLiteral: unreachable, an insert with an update on conflict returns its row
  if (!row) throw new Error("No invitation written");
  return row.id;
}

const invitationOf = (context: ListContext, id: string) =>
  and(linksOf(context), isNotNull(listLinks.email), eq(listLinks.id, id));

// As `invitationRow`, for a resend: false when the row has gone.
export async function touchInvitation(
  db: Executor,
  context: ListContext,
  id: string,
): Promise<boolean> {
  const rows = await db
    .update(listLinks)
    .set({ updatedAt: new Date() })
    .where(invitationOf(context, id))
    .returning({ id: listLinks.id });
  return rows.length > 0;
}

// The letter is out: 7 days from now, with the level it was sent for (a resend
// keeps the row's). False when the row was deleted meanwhile.
export async function openInvitation(
  db: Executor,
  context: ListContext,
  id: string,
  role?: ShareRole,
): Promise<boolean> {
  const rows = await db
    .update(listLinks)
    .set({ role, expiresAt: newExpiry(new Date()) })
    .where(invitationOf(context, id))
    .returning({ id: listLinks.id });
  return rows.length > 0;
}

export async function deleteCopiedLink(
  db: Executor,
  context: ListContext,
  role: ShareRole,
): Promise<void> {
  await db
    .delete(listLinks)
    .where(
      and(linksOf(context), isNull(listLinks.email), eq(listLinks.role, role)),
    );
}

export async function deleteInvitation(
  db: Executor,
  context: ListContext,
  id: string,
): Promise<void> {
  await db.delete(listLinks).where(invitationOf(context, id));
}

// The ways back to a level or to the list, closed with it (PH-32 spec, 2.5
// point 9): the copied link the person came by, and the invitations to their
// addresses; for a lowering only the editor's ones. Call it while the person
// is still on the list.
async function closeWaysBack(
  tx: Executor,
  context: ListContext,
  userId: string,
  only?: "editor",
): Promise<void> {
  const [member] = await tx
    .select({
      linkId: listMembers.linkId,
      invitedEmail: listMembers.invitedEmail,
      email: users.email,
      isGuest: users.isAnonymous,
    })
    .from(listMembers)
    .innerJoin(users, eq(users.id, listMembers.userId))
    .where(memberOf(context, userId));
  if (!member) return;
  const theirs = or(
    member.linkId
      ? and(isNull(listLinks.email), eq(listLinks.id, member.linkId))
      : undefined,
    inArray(listLinks.email, knownAddresses(member)),
  );
  await tx
    .delete(listLinks)
    .where(
      and(
        linksOf(context),
        theirs,
        only ? eq(listLinks.role, only) : undefined,
      ),
    );
}

// False when the person is not on the list.
export function changeRole(
  db: Database,
  context: ListContext,
  userId: string,
  role: ShareRole,
): Promise<boolean> {
  return db.transaction(async (tx) => {
    await lockList(tx, context);
    if (role === "shopper") {
      await closeWaysBack(tx, context, userId, "editor");
    }
    const changed = await tx
      .update(listMembers)
      .set({ role })
      .where(memberOf(context, userId))
      .returning({ userId: listMembers.userId });
    return changed.length > 0;
  });
}

// Takes the access away. False when the person is not on the list: a guest who
// has become an account is there under the account's ID.
export function removePerson<T>(
  db: Database,
  context: ListContext,
  userId: string,
  // Runs under the list's lock, while the person is still on it.
  before: (tx: Executor) => Promise<T>,
): Promise<T | null> {
  return db.transaction(async (tx) => {
    await lockList(tx, context);
    const read = await before(tx);
    await closeWaysBack(tx, context, userId);
    const removed = await tx
      .delete(listMembers)
      .where(memberOf(context, userId))
      .returning({ userId: listMembers.userId });
    return removed.length > 0 ? read : null;
  });
}

export async function leaveList(
  db: Executor,
  context: ListContext,
): Promise<void> {
  await db.delete(listMembers).where(memberOf(context, context.user.id));
}
