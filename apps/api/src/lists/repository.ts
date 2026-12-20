// Purpose: the database queries of the shopping lists.
// Logic: every query is limited to the caller's workspace; creating a list
// twice with one ID keeps the first, and a change writes only when something
// differs.
// Exports: one function per query: `findList`, used by the access layer's
// check, and `listLists`, `insertList`, `updateList`, `deleteList` and
// `deleteLists`, used by the lists routes.

import type { List, UpdateList } from "@szop/shared";
import { and, desc, eq, inArray, ne, or } from "drizzle-orm";
import type { Executor, WorkspaceContext } from "../access/workspace.ts";
import { lists } from "../db/schema.ts";

function toList(row: typeof lists.$inferSelect): List {
  return {
    id: row.id,
    name: row.name,
    sortByCategory: row.sortByCategory,
    createdAt: row.createdAt.toISOString(),
    // Task 2 fills these in.
    archivedAt: null,
    templateName: null,
    categoryOrderId: null,
    itemCount: 0,
    checkedCount: 0,
  };
}

export async function listLists(
  db: Executor,
  { workspaceId }: WorkspaceContext,
): Promise<List[]> {
  const rows = await db
    .select()
    .from(lists)
    .where(eq(lists.workspaceId, workspaceId))
    .orderBy(desc(lists.createdAt), desc(lists.id));
  return rows.map(toList);
}

export async function findList(
  db: Executor,
  { workspaceId }: WorkspaceContext,
  id: string,
): Promise<List | null> {
  const [row] = await db
    .select()
    .from(lists)
    .where(and(eq(lists.workspaceId, workspaceId), eq(lists.id, id)));
  return row ? toList(row) : null;
}

// A repeated ID keeps the stored list (a retried request is not an error).
export async function insertList(
  db: Executor,
  context: WorkspaceContext,
  { id, name }: { id: string; name: string },
): Promise<{ list: List; created: boolean }> {
  // Stryker disable next-line ObjectLiteral: any conflict here is on the composite key, so `{}` does the same
  const onKeyConflict = { target: [lists.workspaceId, lists.id] };
  const inserted = await db
    .insert(lists)
    .values({ workspaceId: context.workspaceId, id, name })
    .onConflictDoNothing(onKeyConflict)
    .returning();
  const [row] = inserted;
  if (row) return { list: toList(row), created: true };
  const list = await findList(db, context, id);
  // Stryker disable next-line CallExpression,ConditionalExpression,StringLiteral: unreachable, the row exists after a conflict
  if (list === null) throw new Error("List vanished after a conflict");
  return { list, created: false };
}

// Writes nothing, so updated_at stays, when no field changes.
export async function updateList(
  db: Executor,
  context: WorkspaceContext,
  id: string,
  { name, sortByCategory }: UpdateList,
): Promise<List | null> {
  const [row] = await db
    .update(lists)
    .set({ name, sortByCategory })
    .where(
      and(
        eq(lists.workspaceId, context.workspaceId),
        eq(lists.id, id),
        or(
          // Stryker disable next-line ConditionalExpression: only the `false` variant survives (the `true` variant is killed): `ne(column, undefined)` is SQL NULL, which `or` ignores
          name === undefined ? undefined : ne(lists.name, name),
          // Stryker disable next-line ConditionalExpression: same, only the `false` variant survives
          sortByCategory === undefined
            ? undefined
            : ne(lists.sortByCategory, sortByCategory),
        ),
      ),
    )
    .returning();
  return row ? toList(row) : findList(db, context, id);
}

// Whether a row was deleted; a missing list is not an error here.
export async function deleteList(
  db: Executor,
  { workspaceId }: WorkspaceContext,
  id: string,
): Promise<boolean> {
  const rows = await db
    .delete(lists)
    .where(and(eq(lists.workspaceId, workspaceId), eq(lists.id, id)))
    .returning({ id: lists.id });
  return rows.length > 0;
}

// IDs of lists outside the workspace match nothing and are skipped.
export async function deleteLists(
  db: Executor,
  { workspaceId }: WorkspaceContext,
  ids: string[],
): Promise<void> {
  await db
    .delete(lists)
    .where(and(eq(lists.workspaceId, workspaceId), inArray(lists.id, ids)));
}
