// Purpose: the people of a list, as one of them sees them, and the answer when
// no more fit.
// Logic: the owner first, then the others as they joined. A person is named by
// their account, a guest by the name they typed on joining; the owner also
// sees a guest by the name of their own contact. A guest without a name gets a
// number, the same for everyone. Neither an address nor the name Better Auth
// makes up for a guest leaves this file (SHR-3.4).
// Exports: `peopleOf`, for GET /api/lists/:id and its /sharing, and `listFull`,
// for an invitation and for joining.

import type { Person } from "@szop/shared";
import { and, asc, eq } from "drizzle-orm";
import type { Executor, ListContext } from "../access/workspace.ts";
import { contacts, listMembers, users, workspaces } from "../db/schema.ts";
import { ClientError } from "../errors.ts";
import { i18n } from "../i18n/i18n.ts";
import type { Limits } from "../limits/limits.ts";

export const listFull = ({ peoplePerList }: Limits) =>
  new ClientError(
    409,
    "list_full",
    i18n._({
      id: "{max, plural, one {The list already has # person, no more will fit.} other {The list already has # people, no more will fit.}}",
      values: { max: peoplePerList },
    }),
  );

export async function peopleOf(
  db: Executor,
  { user, workspaceId, listId, role }: ListContext,
): Promise<Person[]> {
  const [owner] = await db
    .select({ id: users.id, name: users.name, isGuest: users.isAnonymous })
    .from(workspaces)
    .innerJoin(users, eq(users.id, workspaces.userId))
    .where(eq(workspaces.id, workspaceId));
  const members = await db
    .select({
      id: users.id,
      name: users.name,
      isGuest: users.isAnonymous,
      guestName: listMembers.guestName,
      contactName: contacts.name,
      role: listMembers.role,
    })
    .from(listMembers)
    .innerJoin(users, eq(users.id, listMembers.userId))
    .leftJoin(
      contacts,
      and(
        eq(contacts.workspaceId, listMembers.workspaceId),
        eq(contacts.email, listMembers.invitedEmail),
      ),
    )
    .where(
      and(
        eq(listMembers.workspaceId, workspaceId),
        eq(listMembers.listId, listId),
      ),
    )
    .orderBy(asc(listMembers.createdAt), asc(listMembers.userId));

  let nameless = 0;
  const people = members.map((member): Person => {
    const name = member.isGuest ? member.guestName : member.name;
    // Counted before the contact's name, so the owner and the others mean the
    // same person by a number.
    const guestNumber = name === null ? ++nameless : null;
    const shown = name ?? (role === "owner" ? member.contactName : null);
    return {
      id: member.id,
      name: shown,
      guestNumber: shown === null ? guestNumber : null,
      role: member.role,
      you: member.id === user.id,
    };
  });
  // The workspace may go between the check and this read, with its list.
  // Stryker disable next-line ConditionalExpression: unreachable without a race
  if (!owner) return people;
  return [
    {
      id: owner.id,
      name: owner.isGuest ? null : owner.name,
      guestNumber: null,
      role: "owner",
      you: owner.id === user.id,
    },
    ...people,
  ];
}
