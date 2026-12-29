// Purpose: a guest's shared lists become their account's, when the account is
// confirmed or logged in to (SHR-2.3).
// Logic: locks the lists, then merges in statements that pick only what cannot
// clash, since an error would end the caller's transaction. On a list both are
// on, the account's row stays, with the higher level. The guest's access goes
// where the account owns the list or has another one with that ID.
// Exports: `moveMemberships`, called by auth/verify.ts and
// auth/guest-at-sign-in.ts.

import { and, asc, eq, inArray, isNull, or } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Executor } from "../access/workspace.ts";
import { listItems, listMembers, lists, workspaces } from "../db/schema.ts";
import { lockList } from "./repository.ts";

// Run it in a transaction that holds both users' rows, the guest's taken first:
// then neither of them joins a list meanwhile.
export async function moveMemberships(
  tx: Executor,
  fromUserId: string,
  toUserId: string,
): Promise<void> {
  const shared = await tx
    .select({
      workspaceId: listMembers.workspaceId,
      listId: listMembers.listId,
    })
    .from(listMembers)
    .where(eq(listMembers.userId, fromUserId))
    .orderBy(asc(listMembers.workspaceId), asc(listMembers.listId));
  for (const list of shared) await lockList(tx, list);

  const guest = alias(listMembers, "guest");
  const bothOn = and(
    eq(listMembers.userId, toUserId),
    eq(guest.userId, fromUserId),
    eq(guest.workspaceId, listMembers.workspaceId),
    eq(guest.listId, listMembers.listId),
  );
  await tx
    .update(listMembers)
    .set({ role: guest.role, linkId: guest.linkId })
    .from(guest)
    .where(
      and(bothOn, eq(listMembers.role, "shopper"), eq(guest.role, "editor")),
    );
  await tx
    .update(listMembers)
    .set({ invitedEmail: guest.invitedEmail })
    .from(guest)
    .where(and(bothOn, isNull(listMembers.invitedEmail)));

  await tx
    .delete(listMembers)
    .where(
      and(
        eq(listMembers.userId, fromUserId),
        or(
          inArray(
            listMembers.listId,
            tx
              .select({ id: guest.listId })
              .from(guest)
              .where(eq(guest.userId, toUserId)),
          ),
          inArray(
            listMembers.listId,
            tx
              .select({ id: lists.id })
              .from(lists)
              .innerJoin(workspaces, eq(workspaces.id, lists.workspaceId))
              .where(eq(workspaces.userId, toUserId)),
          ),
        ),
      ),
    );
  await tx
    .update(listMembers)
    .set({ userId: toUserId, guestName: null })
    .where(eq(listMembers.userId, fromUserId));
  await tx
    .update(listItems)
    .set({ checkedBy: toUserId })
    .where(eq(listItems.checkedBy, fromUserId));
}
