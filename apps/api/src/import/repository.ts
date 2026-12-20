// Purpose: the database queries of the import of a guest's lists into an
// account.
// Logic: finds the guest remembered on the session and can lock it, counts and
// reads its lists and counts the products, categories and units it added or
// changed, inserts the copies in chunks, and deletes the guest.
// Exports: six functions, all used by import/routes.ts: `findImportGuest`,
// `readSummary`, `readGuestLists`, `insertCopies`, `countGuestLists`,
// `deleteUser`.

import type { ImportSummary } from "@szop/shared";
import {
  and,
  count,
  desc,
  eq,
  inArray,
  isNull,
  ne,
  or,
  type AnyColumn,
} from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import {
  findOwnWorkspace,
  type Executor,
  type WorkspaceContext,
} from "../access/workspace.ts";
import type { SessionUser } from "../auth/session.ts";
import { readCatalog } from "../catalog/repository.ts";
import {
  categories as categoriesTable,
  listItems,
  lists,
  products as productsTable,
  sessions,
  units as unitsTable,
  users,
  workspaces,
} from "../db/schema.ts";
import { categoryMatcher, unitMatcher } from "./matching.ts";
import { remapLists, type GuestItem, type GuestList } from "./remap.ts";

// The guest this session's sign-in remembered, or null when there is none,
// it is gone, or its address was confirmed (converted). With `lock` the
// guest's row is locked, so two imports of one session, or of two sessions
// that remember one guest, run one after the other. Not the session row:
// deleting the guest updates the sessions that remember it, so a transaction
// holding another session's lock would deadlock with it.
export async function findImportGuest(
  db: Executor,
  sessionId: string,
  { lock = false }: { lock?: boolean } = {},
): Promise<string | null> {
  const query = db
    .select({ id: users.id })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.guestUserId))
    .where(
      and(
        eq(sessions.id, sessionId),
        eq(users.isAnonymous, true),
        isNull(users.convertedAt),
      ),
    )
    .$dynamic();
  const [row] = await (lock ? query.for("update", { of: users }) : query);
  return row?.id ?? null;
}

// The guest's lists, newest first, with their item counts, and how many of its
// products it added or changed; null when the guest has no workspace or no
// list.
export async function readSummary(
  db: Executor,
  guestId: string,
  account: Pick<SessionUser, "id">,
): Promise<ImportSummary | null> {
  const guestLists = await db
    .select({
      id: lists.id,
      name: lists.name,
      itemCount: count(listItems.id),
    })
    .from(workspaces)
    .innerJoin(lists, eq(lists.workspaceId, workspaces.id))
    .leftJoin(
      listItems,
      and(
        eq(listItems.workspaceId, lists.workspaceId),
        eq(listItems.listId, lists.id),
      ),
    )
    .where(eq(workspaces.userId, guestId))
    .groupBy(lists.workspaceId, lists.id)
    .orderBy(desc(lists.createdAt), desc(lists.id));
  if (guestLists.length === 0) return null;

  const context = await findOwnWorkspace(db, account);
  const [own] = context
    ? await db
        .select({ n: count() })
        .from(lists)
        .where(eq(lists.workspaceId, context.workspaceId))
    : // Stryker disable next-line ArrayDeclaration: destructuring any other array leaves `own` without `n`, which reads as 0 as well
      [];
  // A copied seed row has its workspace's time, and an untouched one equal
  // created_at and updated_at; anything else was added or changed.
  const ownCount = async (
    table: PgTable & {
      workspaceId: AnyColumn;
      createdAt: AnyColumn;
      updatedAt: AnyColumn;
    },
  ) => {
    const [row] = await db
      .select({ n: count() })
      .from(workspaces)
      .innerJoin(table, eq(table.workspaceId, workspaces.id))
      .where(
        and(
          eq(workspaces.userId, guestId),
          or(
            ne(table.createdAt, workspaces.createdAt),
            ne(table.updatedAt, table.createdAt),
          ),
        ),
      );
    // Stryker disable next-line OptionalChaining: a count with no GROUP BY always answers one row
    return row?.n ?? 0;
  };
  return {
    lists: guestLists,
    accountListCount: own?.n ?? 0,
    ownProductCount: await ownCount(productsTable),
    ownCategoryCount: await ownCount(categoriesTable),
    ownUnitCount: await ownCount(unitsTable),
    // Task 6 fills these in.
    templates: [],
    ownOrderCount: 0,
  };
}

// The guest's lists with these IDs and their items; null when any ID is not a
// list of `from`, so nothing foreign is ever copied.
export async function readGuestLists(
  tx: Executor,
  from: WorkspaceContext,
  listIds: string[],
): Promise<{ lists: GuestList[]; items: GuestItem[] } | null> {
  const guestLists = await tx
    .select({
      id: lists.id,
      name: lists.name,
      sortByCategory: lists.sortByCategory,
      createdAt: lists.createdAt,
    })
    .from(lists)
    .where(
      and(eq(lists.workspaceId, from.workspaceId), inArray(lists.id, listIds)),
    );
  if (guestLists.length !== listIds.length) return null;
  const items = await tx
    .select({
      id: listItems.id,
      listId: listItems.listId,
      name: listItems.name,
      quantity: listItems.quantity,
      unitId: listItems.unitId,
      unitLabel: listItems.unitLabel,
      price: listItems.price,
      categoryId: listItems.categoryId,
      note: listItems.note,
      checkedAt: listItems.checkedAt,
      createdAt: listItems.createdAt,
    })
    .from(listItems)
    .where(
      and(
        eq(listItems.workspaceId, from.workspaceId),
        inArray(listItems.listId, listIds),
      ),
    );
  return { lists: guestLists, items };
}

// Copies the rows into `to`, categories and units matched by name, and answers
// the number of lists. Items go in chunks to stay under the driver's limit of
// bound parameters.
export async function insertCopies(
  tx: Executor,
  from: WorkspaceContext,
  to: WorkspaceContext,
  rows: { lists: GuestList[]; items: GuestItem[] },
): Promise<number> {
  const [guestCatalog, accountCatalog] = await Promise.all([
    readCatalog(tx, from),
    readCatalog(tx, to),
  ]);
  const copies = remapLists({
    ...rows,
    start: Date.now(),
    category: categoryMatcher(
      guestCatalog.categories,
      accountCatalog.categories,
    ),
    unit: unitMatcher(guestCatalog.units, accountCatalog.units),
    unitName: (id) => guestCatalog.units.find((u) => u.id === id)?.name ?? null,
  });
  await tx
    .insert(lists)
    .values(copies.lists.map((l) => ({ ...l, workspaceId: to.workspaceId })));
  for (let i = 0; i < copies.items.length; i += 1000) {
    await tx
      .insert(listItems)
      .values(
        copies.items
          .slice(i, i + 1000)
          .map((item) => ({ ...item, workspaceId: to.workspaceId })),
      );
  }
  return copies.lists.length;
}

// How many lists the guest has; 0 when it has no workspace.
export async function countGuestLists(
  tx: Executor,
  guestId: string,
): Promise<number> {
  const [row] = await tx
    .select({ n: count() })
    .from(workspaces)
    .innerJoin(lists, eq(lists.workspaceId, workspaces.id))
    .where(eq(workspaces.userId, guestId));
  // Stryker disable next-line OptionalChaining: a count with no GROUP BY always answers one row
  return row?.n ?? 0;
}

// Deleting the user takes its workspace, lists, items and sessions with it.
export async function deleteUser(tx: Executor, id: string): Promise<void> {
  await tx.delete(users).where(eq(users.id, id));
}
