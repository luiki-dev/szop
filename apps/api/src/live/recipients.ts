// Purpose: who is told of a change, and telling them.
// Logic: a change of lists concerns their owner and people; a change of a
// person's name or account concerns their circle: themselves, the people of
// their lists, and everybody on the lists they are on. Reading them never
// fails a change: it runs in a transaction of its own, or in a savepoint of
// the change's, and a failure is logged and names nobody.
// Exports: `recipients`, `circle` and `readRecipients` for who; `announceLists`
// and `announceCircle`, which the changing routes call once they are done; and
// `circleOfDeleted`, for the routes that delete a person.

import { and, eq, inArray, or } from "drizzle-orm";
import type { Executor } from "../access/workspace.ts";
import { listMembers, lists, users, workspaces } from "../db/schema.ts";
import type { RedisLog } from "../redis/redis.ts";
import { failureOf } from "../security/log.ts";
import type { Bus } from "./bus.ts";

type Log = Pick<RedisLog, "warn">;

// The owner and the people of these lists of one workspace.
export async function recipients(
  db: Executor,
  workspaceId: string,
  listIds: string[],
): Promise<string[]> {
  const owner = await db
    .select({ userId: workspaces.userId })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId));
  const members = await db
    .select({ userId: listMembers.userId })
    .from(listMembers)
    .where(
      and(
        eq(listMembers.workspaceId, workspaceId),
        inArray(listMembers.listId, listIds),
      ),
    );
  return [...new Set(owner.concat(members).map((row) => row.userId))];
}

export async function circle(db: Executor, userId: string): Promise<string[]> {
  // The lists they own or are on.
  const theirs = await db
    .select({ workspaceId: lists.workspaceId, listId: lists.id })
    .from(lists)
    .innerJoin(workspaces, eq(workspaces.id, lists.workspaceId))
    .where(eq(workspaces.userId, userId))
    .union(
      db
        .select({
          workspaceId: listMembers.workspaceId,
          listId: listMembers.listId,
        })
        .from(listMembers)
        .where(eq(listMembers.userId, userId)),
    );
  if (theirs.length === 0) return [userId];
  const owners = await db
    .select({ userId: workspaces.userId })
    .from(workspaces)
    .where(
      inArray(
        workspaces.id,
        theirs.map((list) => list.workspaceId),
      ),
    );
  const members = await db
    .select({ userId: listMembers.userId })
    .from(listMembers)
    .where(
      or(
        ...theirs.map((list) =>
          and(
            eq(listMembers.workspaceId, list.workspaceId),
            eq(listMembers.listId, list.listId),
          ),
        ),
      ),
    );
  return [
    ...new Set([userId, ...owners.concat(members).map((row) => row.userId)]),
  ];
}

export async function readRecipients(
  db: Executor,
  log: Log,
  read: (tx: Executor) => Promise<string[]>,
): Promise<string[]> {
  try {
    return await db.transaction(read);
  } catch (error) {
    log.warn({ err: failureOf(error) }, "Change not announced");
    return [];
  }
}

// One list is named; several are told as null.
export const listOf = (ids: string[]): string | null =>
  ids.length === 1 ? (ids[0] ?? null) : null;

export async function announceLists(
  bus: Bus,
  log: Log,
  db: Executor,
  workspaceId: string,
  listIds: string[],
): Promise<void> {
  const people = await readRecipients(db, log, (tx) =>
    recipients(tx, workspaceId, listIds),
  );
  await bus.announce(people, listOf(listIds));
}

export async function announceCircle(
  bus: Bus,
  log: Log,
  db: Executor,
  userId: string,
): Promise<void> {
  const people = await readRecipients(db, log, (tx) => circle(tx, userId));
  await bus.announce(people, null);
}

// The circle of a person the open transaction is about to delete. It takes the
// person's row and then their workspace, the locks' order, so nobody joins or
// leaves one of their lists between the read and the deletion.
export async function circleOfDeleted(
  tx: Executor,
  log: Log,
  userId: string,
): Promise<string[]> {
  await tx
    .select(
      // Stryker disable next-line ObjectLiteral: only the lock matters, nothing is read
      { id: users.id },
    )
    .from(users)
    .where(eq(users.id, userId))
    .for("update");
  await tx
    .select(
      // Stryker disable next-line ObjectLiteral: only the lock matters, nothing is read
      { id: workspaces.id },
    )
    .from(workspaces)
    .where(eq(workspaces.userId, userId))
    .for("update");
  return readRecipients(tx, log, (inner) => circle(inner, userId));
}
