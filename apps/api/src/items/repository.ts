// Purpose: the database queries of the items on a list.
// Logic: every query is limited to the one list of its context. An item keeps
// who last checked it, which is answered while it is checked. Adding an item
// twice with one ID keeps the first; a reference to a category or unit that is
// not there gives null instead of an error (a batch throws instead, to roll
// back, and an item's change throws a 404 [Not found] that names which one).
// An increase is one UPDATE, so two at once add up. A note with its base is
// replaced only while it is that base or the new text, else 409 [Conflict]
// note_changed.
// Exports:
// - `listItemsOf`: the items of a list, for the lists routes
// - `insertItem`, `insertItems`, `updateItem`, `checkItems`, `increaseItem`,
//   `deleteItem`: for the items routes
// - `ItemNotFound`: thrown by `insertItems` and `checkItems` to roll their
//   transaction back
// - `isForeignKeyViolation`: recognizes the database's refusal, for the items
//   and catalog repositories and the tests
// - `refusedReference`: names the refused unit or category, for the changes of
//   list and template items
// - `noteFree`, `noteChanged`: the comparison of a note with its base and its
//   refusal, for the notes of items, templates' items and lists

import {
  itemLimits,
  type CreateItem,
  type ListItem,
  type UpdateItem,
} from "@szop/shared";
import { and, asc, eq, inArray, sql, type SQLWrapper } from "drizzle-orm";
import type { Executor, ListContext } from "../access/workspace.ts";
import { listItems, listMembers, workspaces } from "../db/schema.ts";
import { ClientError } from "../errors.ts";
import { i18n } from "../i18n/i18n.ts";

function toItem(row: typeof listItems.$inferSelect): ListItem {
  return {
    id: row.id,
    name: row.name,
    quantity: row.quantity,
    unitId: row.unitId,
    unitLabel: row.unitLabel,
    price: row.price,
    categoryId: row.categoryId,
    note: row.note,
    checkedAt: row.checkedAt?.toISOString() ?? null,
    checkedBy: row.checkedAt ? row.checkedBy : null,
  };
}

// PostgreSQL's foreign-key violation (23503), on the error or, as Drizzle
// wraps it, its cause. A category or unit of another workspace ends here.
export function isForeignKeyViolation(error: unknown): boolean {
  const code = (e: unknown) => (e as { code?: unknown } | null)?.code;
  const cause = (error as { cause?: unknown } | null)?.cause;
  return code(error) === "23503" || code(cause) === "23503";
}

// For a foreign-key violation of an item's change: throws unit_not_found or
// category_not_found by the constraint's name, else null. A missing and a
// foreign row read the same.
export function refusedReference(error: unknown): null {
  const { constraint, cause } = error as {
    constraint?: string;
    cause?: { constraint?: string };
  };
  const name = constraint ?? cause?.constraint;
  for (const what of ["unit", "category"]) {
    if (name?.endsWith(`_${what}_id_fkey`))
      throw new ClientError(404, `${what}_not_found`, "Not found");
  }
  return null;
}

// Whether a note may be replaced by `note`: it is still `base`, or is the new
// text already. In the UPDATE's WHERE, so two writes at once can't both pass.
export const noteFree = (
  column: SQLWrapper,
  base: string | null,
  note: string | null,
) =>
  sql`(${column} IS NOT DISTINCT FROM ${base} OR ${column} IS NOT DISTINCT FROM ${note})`;

export const noteChanged = () =>
  new ClientError(
    409,
    "note_changed",
    i18n._({ id: "Someone else changed the note." }),
  );

const inList = ({ workspaceId, listId }: ListContext) =>
  and(eq(listItems.workspaceId, workspaceId), eq(listItems.listId, listId));

// In the order added: IDs are time-ordered.
export async function listItemsOf(
  db: Executor,
  context: ListContext,
): Promise<ListItem[]> {
  const rows = await db
    .select()
    .from(listItems)
    .where(inList(context))
    .orderBy(asc(listItems.id));
  return rows.map(toItem);
}

async function findItem(
  db: Executor,
  context: ListContext,
  id: string,
): Promise<ListItem | null> {
  const [row] = await db
    .select()
    .from(listItems)
    .where(and(inList(context), eq(listItems.id, id)));
  return row ? toItem(row) : null;
}

// The check of new items: a checked one keeps the person it names (the "Undo"
// of a removal) while they are on the list, else nobody; without one, it is
// the user's.
async function checksOf(
  db: Executor,
  { user, workspaceId, listId }: ListContext,
  items: CreateItem[],
): Promise<
  (item: CreateItem) => { checkedAt: Date | null; checkedBy: string | null }
> {
  const people = new Set([user.id]);
  if (items.some(({ checkedBy }) => checkedBy && !people.has(checkedBy))) {
    const rows = await db
      .select({ id: workspaces.userId })
      .from(workspaces)
      .where(eq(workspaces.id, workspaceId))
      .union(
        db
          .select({ id: listMembers.userId })
          .from(listMembers)
          .where(
            and(
              eq(listMembers.workspaceId, workspaceId),
              eq(listMembers.listId, listId),
            ),
          ),
      );
    for (const { id } of rows) people.add(id);
  }
  return ({ checkedAt, checkedBy = user.id }) =>
    checkedAt
      ? {
          checkedAt: new Date(checkedAt),
          checkedBy: checkedBy && people.has(checkedBy) ? checkedBy : null,
        }
      : { checkedAt: null, checkedBy: null };
}

// A repeated ID keeps the stored item (a retried request is not an error).
// Null when the database refuses a reference, or the ID is another list's.
export async function insertItem(
  db: Executor,
  context: ListContext,
  body: CreateItem,
): Promise<{ item: ListItem; created: boolean } | null> {
  // Stryker disable next-line ObjectLiteral: any conflict here is on the composite key, so `{}` does the same
  const onKeyConflict = { target: [listItems.workspaceId, listItems.id] };
  const checkOf = await checksOf(db, context, [body]);
  let inserted;
  try {
    inserted = await db
      .insert(listItems)
      .values({
        ...body,
        unitLabel: body.unitId ? null : body.unitLabel,
        workspaceId: context.workspaceId,
        listId: context.listId,
        ...checkOf(body),
      })
      .onConflictDoNothing(onKeyConflict)
      .returning();
  } catch (error) {
    if (isForeignKeyViolation(error)) return null;
    throw error;
  }
  const [row] = inserted;
  if (row) return { item: toItem(row), created: true };
  const item = await findItem(db, context, body.id);
  return item && { item, created: false };
}

// Thrown inside the batch's transaction when an ID or a reference is not
// usable here, so that nothing of the batch is stored.
export class ItemNotFound extends Error {}

// All or nothing: call inside a transaction. A repeated ID keeps the stored
// item. Throws `ItemNotFound` for a foreign category or unit, or an ID that
// belongs to another list. `created` is the number of rows really inserted;
// `items` follow the order of `batch`.
export async function insertItems(
  tx: Executor,
  context: ListContext,
  batch: CreateItem[],
): Promise<{ items: ListItem[]; created: number }> {
  // Stryker disable next-line ObjectLiteral: any conflict here is on the composite key, so `{}` does the same
  const onKeyConflict = { target: [listItems.workspaceId, listItems.id] };
  const checkOf = await checksOf(tx, context, batch);
  let inserted;
  try {
    inserted = await tx
      .insert(listItems)
      .values(
        // Sorted by ID: a multi-row insert takes its key locks in row order,
        // so two batches with the same IDs in opposite orders could deadlock.
        batch
          .toSorted((a, b) => a.id.localeCompare(b.id))
          .map((body) => ({
            ...body,
            unitLabel: body.unitId ? null : body.unitLabel,
            workspaceId: context.workspaceId,
            listId: context.listId,
            ...checkOf(body),
          })),
      )
      .onConflictDoNothing(onKeyConflict)
      .returning({ id: listItems.id });
  } catch (error) {
    if (isForeignKeyViolation(error)) throw new ItemNotFound();
    throw error;
  }
  const rows = await tx
    .select()
    .from(listItems)
    .where(
      and(
        inList(context),
        inArray(
          listItems.id,
          batch.map((item) => item.id),
        ),
      ),
    );
  if (rows.length !== batch.length) throw new ItemNotFound();
  const byId = new Map(rows.map((row) => [row.id, toItem(row)]));
  return {
    // Stryker disable next-line ArrayDeclaration: unreachable, the lengths above are equal, so every ID has its row
    items: batch.flatMap((item) => byId.get(item.id) ?? []),
    created: inserted.length,
  };
}

// One UPDATE, so that two at once both count; a null quantity starts at `by`.
export async function increaseItem(
  db: Executor,
  context: ListContext,
  id: string,
  by: number,
): Promise<ListItem | null> {
  const [row] = await db
    .update(listItems)
    .set({
      quantity: sql`least(coalesce(${listItems.quantity}, ${by}::int) + ${by}::int, ${itemLimits.quantity.max}::int)`,
    })
    .where(and(inList(context), eq(listItems.id, id)))
    .returning();
  return row ? toItem(row) : null;
}

// Every check stores the time of that call (ITM-7.4) and the user; unchecking
// keeps who it was, for an "Undo" of "Put all back" that follows. Null when no
// item matched; a refused unit or category throws (`refusedReference`). With a
// `noteBase` the item's note must be free (`noteFree`), else nothing changes
// and it throws `noteChanged`.
export async function updateItem(
  db: Executor,
  context: ListContext,
  id: string,
  { checked, noteBase, ...changes }: UpdateItem,
): Promise<ListItem | null> {
  const compared = noteBase !== undefined && changes.note !== undefined;
  try {
    const [row] = await db
      .update(listItems)
      .set({
        ...changes,
        // A sent unit, or a sent "no unit" (null), replaces the label; an
        // absent one keeps it (UNT-1.3).
        ...(changes.unitId === undefined ? {} : { unitLabel: null }),
        ...(checked === undefined
          ? {}
          : checked
            ? { checkedAt: sql`now()`, checkedBy: context.user.id }
            : { checkedAt: null }),
      })
      .where(
        and(
          inList(context),
          eq(listItems.id, id),
          compared
            ? noteFree(listItems.note, noteBase, changes.note ?? null)
            : undefined,
        ),
      )
      .returning();
    if (row) return toItem(row);
    // No row: the item is gone, or its note is another one.
    if (compared && (await findItem(db, context, id))) throw noteChanged();
    return null;
  } catch (error) {
    if (isForeignKeyViolation(error)) return refusedReference(error);
    throw error;
  }
}

// Whether a row was deleted; a missing item is not an error here.
export async function deleteItem(
  db: Executor,
  context: ListContext,
  id: string,
): Promise<boolean> {
  const rows = await db
    .delete(listItems)
    .where(and(inList(context), eq(listItems.id, id)))
    .returning({ id: listItems.id });
  return rows.length > 0;
}

// Sets `checked_at` of each item in one UPDATE (a CASE on the ID), and leaves
// who checked it (SHR-4.6); call inside a transaction. Throws `ItemNotFound`,
// rolling everything back, when an ID is not an item of this list. The answer
// follows the order of `checks`.
export async function checkItems(
  tx: Executor,
  context: ListContext,
  checks: { id: string; checkedAt: string | null }[],
): Promise<ListItem[]> {
  const time = sql.join(
    checks.map(
      ({ id, checkedAt }) =>
        sql`WHEN ${id}::uuid THEN ${checkedAt}::timestamptz`,
    ),
    sql` `,
  );
  const rows = await tx
    .update(listItems)
    .set({ checkedAt: sql`CASE ${listItems.id} ${time} END` })
    .where(
      and(
        inList(context),
        inArray(
          listItems.id,
          checks.map((c) => c.id),
        ),
      ),
    )
    .returning();
  if (rows.length !== checks.length) throw new ItemNotFound();
  const byId = new Map(rows.map((row) => [row.id, row]));
  return checks.flatMap(({ id }) => byId.get(id) ?? []).map(toItem);
}
