// Purpose: the database queries of a user's contacts.
// Logic: every query stays in the user's workspace. What an answer says about a
// person comes only from the members of the user's own lists, so it tells
// nothing about which addresses have an account (SHR-1.3): a member meets a
// contact whose address is one of `knownAddresses`.
// Exports: `readContacts` (the answers), `insertContact`, `updateContact`,
// `deleteContact` and `isAddressTaken` for the contact routes, and
// `hasContact` and `saveContact` for an invitation.

import { compareNames, sharingLimits, type Contact } from "@szop/shared";
import { and, asc, eq, gt, isNotNull } from "drizzle-orm";
import type { Executor } from "../access/workspace.ts";
import {
  contacts,
  listLinks,
  listMembers,
  lists,
  users,
} from "../db/schema.ts";
import { countContacts } from "../limits/quotas.ts";
import { knownAddresses } from "../sharing/repository.ts";

type NewContact = Pick<Contact, "id" | "email" | "name">;

const contactOf = (workspaceId: string, id: string) =>
  and(eq(contacts.workspaceId, workspaceId), eq(contacts.id, id));

const linkMs = sharingLimits.linkDays * 24 * 60 * 60 * 1000;

// All the contacts, or one, the invited last first: by the newest of when the
// contact was saved, the letter of an open invitation to the address went out
// (its 7 days start then), and a person invited at it joined. The screen sorts
// by name itself.
export async function readContacts(
  db: Executor,
  workspaceId: string,
  id?: string,
): Promise<Contact[]> {
  const rows = await db
    .select()
    .from(contacts)
    .where(
      id === undefined
        ? eq(contacts.workspaceId, workspaceId)
        : contactOf(workspaceId, id),
    );
  const members = await db
    .select({
      listId: listMembers.listId,
      listName: lists.name,
      role: listMembers.role,
      invitedEmail: listMembers.invitedEmail,
      joinedAt: listMembers.createdAt,
      name: users.name,
      email: users.email,
      isGuest: users.isAnonymous,
    })
    .from(listMembers)
    .innerJoin(
      lists,
      and(
        eq(lists.workspaceId, listMembers.workspaceId),
        eq(lists.id, listMembers.listId),
      ),
    )
    .innerJoin(users, eq(users.id, listMembers.userId))
    .where(eq(listMembers.workspaceId, workspaceId))
    .orderBy(asc(listMembers.createdAt), asc(listMembers.userId));
  const invitations = await db
    .select({ email: listLinks.email, expiresAt: listLinks.expiresAt })
    .from(listLinks)
    .where(
      and(
        eq(listLinks.workspaceId, workspaceId),
        isNotNull(listLinks.email),
        gt(listLinks.expiresAt, new Date()),
      ),
    );
  const known = members.map((member) => ({
    ...member,
    addresses: knownAddresses(member),
  }));

  return rows
    .map((contact) => {
      const theirs = known.filter((member) =>
        member.addresses.includes(contact.email),
      );
      // The person whose own address it is, before one only invited at it.
      const accounts = theirs.filter((member) => !member.isGuest);
      const account =
        accounts.find(
          (member) => member.email.toLowerCase() === contact.email,
        ) ?? accounts[0];
      const shared = new Map<string, Contact["lists"][number]>();
      for (const { listId, listName, role } of theirs) {
        // Two people may meet one contact on a list; the higher level shows.
        if (shared.get(listId)?.role === "editor") continue;
        shared.set(listId, { id: listId, name: listName, role });
      }
      const invitedAt = Math.max(
        contact.createdAt.getTime(),
        ...invitations
          .filter((invitation) => invitation.email === contact.email)
          .map((invitation) => invitation.expiresAt.getTime() - linkMs),
        ...members
          .filter((member) => member.invitedEmail === contact.email)
          .map((member) => member.joinedAt.getTime()),
      );
      return {
        invitedAt,
        answer: {
          id: contact.id,
          email: contact.email,
          name: contact.name,
          accountName: account?.name ?? null,
          lists: [...shared.values()].sort((a, b) =>
            compareNames(a.name, b.name),
          ),
        },
      };
    })
    .sort(
      (a, b) =>
        b.invitedAt - a.invitedAt || b.answer.id.localeCompare(a.answer.id),
    )
    .map(({ answer }) => answer);
}

export async function insertContact(
  tx: Executor,
  workspaceId: string,
  contact: NewContact,
): Promise<void> {
  await tx.insert(contacts).values({ workspaceId, ...contact });
}

export async function hasContact(
  db: Executor,
  workspaceId: string,
  email: string,
): Promise<boolean> {
  const rows = await db
    .select(
      // Stryker disable next-line ObjectLiteral: only whether a row exists is read
      { id: contacts.id },
    )
    .from(contacts)
    .where(
      and(eq(contacts.workspaceId, workspaceId), eq(contacts.email, email)),
    );
  return rows.length > 0;
}

// The contact of an invitation; one that is there stays as it is. False when
// there is no place for it. Call it with the workspace's row locked.
export async function saveContact(
  tx: Executor,
  workspaceId: string,
  contact: NewContact,
  max: number,
): Promise<boolean> {
  if (await hasContact(tx, workspaceId, contact.email)) return true;
  if ((await countContacts(tx, workspaceId)) >= max) return false;
  await tx
    .insert(contacts)
    .values({ workspaceId, ...contact })
    .onConflictDoNothing();
  return true;
}

export async function updateContact(
  db: Executor,
  workspaceId: string,
  id: string,
  change: Partial<Pick<NewContact, "email" | "name">>,
): Promise<void> {
  await db.update(contacts).set(change).where(contactOf(workspaceId, id));
}

export async function deleteContact(
  db: Executor,
  workspaceId: string,
  id: string,
): Promise<boolean> {
  const rows = await db
    .delete(contacts)
    .where(contactOf(workspaceId, id))
    .returning({ id: contacts.id });
  return rows.length > 0;
}

// The unique constraint's error on the address, possibly wrapped by Drizzle.
export function isAddressTaken(error: unknown): boolean {
  for (let e = error; e instanceof Error; e = e.cause) {
    const { constraint } = e as { constraint?: string };
    if (constraint === "contacts_workspace_id_email_key") return true;
  }
  return false;
}
