// Purpose: the database queries of the shopping lists.
// Logic: every query is limited to one workspace: the caller's, or for one
// list, or the lists shared with the caller, its owner's. A list comes with
// its item and checked counts and the caller's level on it; who joined it,
// whether a link to it still works and its template's name only its owner
// gets. Creating a list twice with one ID keeps the first, and a change writes
// only when something differs; a note is written only over the base it was
// written from. Archiving never re-stamps an archived list. A copy fills a new
// list from a list or a template: its settings, the currency among them (from a
// list also the note), and its items, unchecked, in the source's order; any
// other new list takes the workspace's currency.
// Exports: one function per query: `findList`, used by the access layer's
// check, and `listLists`, `listSharedLists`, `insertList`, `copyIntoList`,
// `updateList`, `saveNote`, `archiveLists`, `unarchiveLists`,
// `setListsCategoryOrder`, `setListsCurrency`, `deleteList` and `deleteLists`,
// used by the lists routes; `copiedFields` and `differs`, shared with the
// templates repository.

import {
  type ArchiveLists,
  type List,
  type ListRole,
  type ListWithItems,
  type PutNote,
  type UpdateList,
  uuidv7,
  type CurrencyCode,
} from "@szop/shared";
import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  inArray,
  isNotNull,
  isNull,
  ne,
  or,
  sql,
  type SQLWrapper,
} from "drizzle-orm";
import type {
  Executor,
  ListContext,
  WorkspaceContext,
} from "../access/workspace.ts";
import { readCurrency } from "../catalog/repository.ts";
import {
  categoryOrders,
  listItems,
  listLinks,
  listMembers,
  lists,
  templateItems,
  templates,
} from "../db/schema.ts";
import { isForeignKeyViolation, noteFree } from "../items/repository.ts";

type ListRow = Pick<
  List,
  "itemCount" | "checkedCount" | "members" | "openLinks"
> & { list: typeof lists.$inferSelect };

// The list as a person with this level sees it: what is the owner's alone
// stays out of the others' answers.
function toList(
  { list: row, itemCount, checkedCount, members, openLinks }: ListRow,
  role: ListRole,
): List {
  const own = role === "owner";
  return {
    id: row.id,
    name: row.name,
    sortByCategory: row.sortByCategory,
    createdAt: row.createdAt.toISOString(),
    archivedAt: row.archivedAt?.toISOString() ?? null,
    templateName: own ? row.templateName : null,
    categoryOrderId: row.categoryOrderId,
    currency: row.currency,
    itemCount,
    checkedCount,
    role,
    members: own ? members : [],
    openLinks: own && openLinks,
  };
}

// A list's row with its counts and who else is on it, for a query that joins
// `itsItems` and groups by the list.
const listColumns = (db: Executor) => ({
  list: lists,
  itemCount: count(listItems.id),
  checkedCount: count(listItems.checkedAt),
  members: sql<string[]>`array(${db
    .select({ id: listMembers.userId })
    .from(listMembers)
    .where(
      and(
        eq(listMembers.workspaceId, lists.workspaceId),
        eq(listMembers.listId, lists.id),
      ),
    )
    .orderBy(asc(listMembers.createdAt), asc(listMembers.userId))})`,
  openLinks: sql<boolean>`exists(${db
    .select({ id: listLinks.id })
    .from(listLinks)
    .where(
      and(
        eq(listLinks.workspaceId, lists.workspaceId),
        eq(listLinks.listId, lists.id),
        gt(listLinks.expiresAt, sql`now()`),
      ),
    )})`,
});
const itsItems = and(
  eq(listItems.workspaceId, lists.workspaceId),
  eq(listItems.listId, lists.id),
);

export async function listLists(
  db: Executor,
  { workspaceId }: WorkspaceContext,
): Promise<List[]> {
  const rows = await db
    .select(listColumns(db))
    .from(lists)
    .leftJoin(listItems, itsItems)
    .where(eq(lists.workspaceId, workspaceId))
    .groupBy(lists.workspaceId, lists.id)
    .orderBy(desc(lists.createdAt), desc(lists.id));
  return rows.map((row) => toList(row, "owner"));
}

// The lists of others that the user is on.
export async function listSharedLists(
  db: Executor,
  user: ListContext["user"],
): Promise<List[]> {
  const rows = await db
    .select({ role: listMembers.role, ...listColumns(db) })
    .from(listMembers)
    .innerJoin(
      lists,
      and(
        eq(lists.workspaceId, listMembers.workspaceId),
        eq(lists.id, listMembers.listId),
      ),
    )
    .leftJoin(listItems, itsItems)
    .where(eq(listMembers.userId, user.id))
    .groupBy(lists.workspaceId, lists.id, listMembers.role)
    .orderBy(desc(lists.createdAt), desc(lists.id));
  return rows.map(({ role, ...row }) => toList(row, role));
}

// A list with its note, which only the answer of one list shows.
export type ListWithNote = List & Pick<ListWithItems, "note">;

// The list and nothing else of its workspace, as the context's level sees it.
export async function findList(
  db: Executor,
  { workspaceId, listId, role }: ListContext,
): Promise<ListWithNote | null> {
  const [row] = await db
    .select(listColumns(db))
    .from(lists)
    .leftJoin(listItems, itsItems)
    .where(and(eq(lists.workspaceId, workspaceId), eq(lists.id, listId)))
    .groupBy(lists.workspaceId, lists.id);
  return row ? { ...toList(row, role), note: row.list.note } : null;
}

// Replaces the list's note; false, and nothing changes, when it is neither
// `base` nor the new text already (LST-7.3).
export async function saveNote(
  db: Executor,
  { workspaceId, listId }: ListContext,
  { note, base }: PutNote,
): Promise<boolean> {
  const rows = await db
    .update(lists)
    .set({ note })
    .where(
      and(
        eq(lists.workspaceId, workspaceId),
        eq(lists.id, listId),
        noteFree(lists.note, base, note),
      ),
    )
    .returning({ id: lists.id });
  return rows.length > 0;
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
    .values({
      workspaceId: context.workspaceId,
      id,
      name,
      currency: await readCurrency(db, context),
    })
    .onConflictDoNothing(onKeyConflict)
    .returning();
  const [row] = inserted;
  if (row)
    return {
      list: toList(
        {
          list: row,
          itemCount: 0,
          checkedCount: 0,
          members: [],
          openLinks: false,
        },
        "owner",
      ),
      created: true,
    };
  const list = await findList(db, { ...context, listId: id });
  // Stryker disable next-line CallExpression,ConditionalExpression,StringLiteral: unreachable, the row exists after a conflict
  if (list === null) throw new Error("List vanished after a conflict");
  return { list, created: false };
}

// The fields a copy takes from an item (spec 1.3, point 5): never the check.
export const copiedFields = (
  table: typeof listItems | typeof templateItems,
) => ({
  name: table.name,
  quantity: table.quantity,
  unitId: table.unitId,
  unitLabel: table.unitLabel,
  price: table.price,
  categoryId: table.categoryId,
  note: table.note,
});

async function readSource(
  db: Executor,
  workspaceId: string,
  from: { sourceListId: string } | { templateId: string },
) {
  if ("sourceListId" in from) {
    const [settings] = await db
      .select({
        sortByCategory: lists.sortByCategory,
        categoryOrderId: lists.categoryOrderId,
        currency: lists.currency,
        templateName: lists.templateName,
        note: lists.note,
      })
      .from(lists)
      .where(
        and(
          eq(lists.workspaceId, workspaceId),
          eq(lists.id, from.sourceListId),
        ),
      );
    if (!settings) return null;
    const items = await db
      .select(copiedFields(listItems))
      .from(listItems)
      .where(
        and(
          eq(listItems.workspaceId, workspaceId),
          eq(listItems.listId, from.sourceListId),
        ),
      )
      .orderBy(asc(listItems.id));
    return { settings, items };
  }
  const [settings] = await db
    .select({
      sortByCategory: templates.sortByCategory,
      categoryOrderId: templates.categoryOrderId,
      currency: templates.currency,
      templateName: templates.name,
    })
    .from(templates)
    .where(
      and(
        eq(templates.workspaceId, workspaceId),
        eq(templates.id, from.templateId),
      ),
    );
  if (!settings) return null;
  const items = await db
    .select(copiedFields(templateItems))
    .from(templateItems)
    .where(
      and(
        eq(templateItems.workspaceId, workspaceId),
        eq(templateItems.templateId, from.templateId),
      ),
    )
    .orderBy(asc(templateItems.id));
  return { settings, items };
}

// Fills the new list `listId` from a list (archived or not) or a template of
// the workspace; null when the source is not there. Run it in the creating
// transaction, before the quota check, so a refusal leaves nothing.
export async function copyIntoList(
  db: Executor,
  context: WorkspaceContext,
  listId: string,
  from: { sourceListId: string } | { templateId: string },
): Promise<List | null> {
  const { workspaceId } = context;
  const source = await readSource(db, workspaceId, from);
  if (source === null) return null;
  await db
    .update(lists)
    .set(source.settings)
    .where(and(eq(lists.workspaceId, workspaceId), eq(lists.id, listId)));
  // New IDs in the source's order, each its own millisecond, ending now, so an
  // item added right after the copy still sorts after them.
  const start = Date.now() - source.items.length;
  if (source.items.length > 0) {
    // shortcut: one insert, under the driver's 65,535 parameters up to about
    // 6,500 items; chunk it if the items per list limit ever passes that.
    await db.insert(listItems).values(
      source.items.map((item, i) => ({
        ...item,
        workspaceId,
        listId,
        id: uuidv7(start + i),
      })),
    );
  }
  return findList(db, { ...context, listId });
}

// `IS DISTINCT FROM`, so setting a field to null counts as a change.
export const differs = (column: SQLWrapper, value: unknown) =>
  value === undefined ? undefined : sql`${column} IS DISTINCT FROM ${value}`;

// Writes nothing, so updated_at stays, when no field changes. Archiving keeps
// the date of a list already archived. An unknown categories order is null.
export async function updateList(
  db: Executor,
  context: ListContext,
  { name, sortByCategory, archived, categoryOrderId, currency }: UpdateList,
): Promise<List | null> {
  try {
    await db
      .update(lists)
      .set({
        name,
        sortByCategory,
        categoryOrderId,
        currency,
        archivedAt:
          archived === undefined
            ? undefined
            : archived
              ? sql`coalesce(${lists.archivedAt}, now())`
              : null,
      })
      .where(
        and(
          eq(lists.workspaceId, context.workspaceId),
          eq(lists.id, context.listId),
          or(
            differs(lists.name, name),
            differs(lists.sortByCategory, sortByCategory),
            differs(lists.categoryOrderId, categoryOrderId),
            differs(lists.currency, currency),
            archived === undefined
              ? undefined
              : archived
                ? isNull(lists.archivedAt)
                : isNotNull(lists.archivedAt),
          ),
        ),
      );
  } catch (error) {
    if (isForeignKeyViolation(error)) return null;
    throw error;
  }
  // Read back for the counts, whether or not a field changed.
  return findList(db, context);
}

// The workspace's unarchived lists in another currency take this one (LST-8.3).
export async function setListsCurrency(
  db: Executor,
  { workspaceId }: WorkspaceContext,
  currency: CurrencyCode,
): Promise<number> {
  const changed = await db
    .update(lists)
    .set({ currency })
    .where(
      and(
        eq(lists.workspaceId, workspaceId),
        isNull(lists.archivedAt),
        ne(lists.currency, currency),
      ),
    )
    .returning({ id: lists.id });
  return changed.length;
}

// One statement: each list at the date given (the "Undo" of an unarchive) or
// now. Lists already archived keep their date; foreign and missing IDs match
// nothing.
export async function archiveLists(
  db: Executor,
  { workspaceId }: WorkspaceContext,
  entries: ArchiveLists["lists"],
): Promise<void> {
  const dated = entries.filter((e) => e.archivedAt !== undefined);
  const at =
    dated.length === 0
      ? sql`now()`
      : sql`CASE ${lists.id} ${sql.join(
          dated.map(
            (e) => sql`WHEN ${e.id}::uuid THEN ${e.archivedAt}::timestamptz`,
          ),
          sql` `,
        )} ELSE now() END`;
  await db
    .update(lists)
    .set({ archivedAt: at })
    .where(
      and(
        eq(lists.workspaceId, workspaceId),
        inArray(
          lists.id,
          entries.map((e) => e.id),
        ),
        isNull(lists.archivedAt),
      ),
    );
}

// Sets the saved order of many lists, all or nothing: "archived" when one of
// them is archived, "not_found" when the order is not the workspace's, else
// "ok". Foreign and missing IDs match nothing. The check and the update run
// in one transaction, with the lists locked, so a list archived meanwhile
// is not changed.
export async function setListsCategoryOrder(
  db: Executor,
  { workspaceId }: WorkspaceContext,
  ids: string[],
  categoryOrderId: string | null,
): Promise<"ok" | "archived" | "not_found"> {
  return db.transaction(async (tx) => {
    const locked = await tx
      .select({ archivedAt: lists.archivedAt })
      .from(lists)
      .where(and(eq(lists.workspaceId, workspaceId), inArray(lists.id, ids)))
      .for("update");
    if (locked.some((row) => row.archivedAt !== null)) return "archived";
    if (categoryOrderId !== null) {
      const [order] = await tx
        // Stryker disable next-line ObjectLiteral: only whether a row exists is read
        .select({ id: categoryOrders.id })
        .from(categoryOrders)
        .where(
          and(
            eq(categoryOrders.workspaceId, workspaceId),
            eq(categoryOrders.id, categoryOrderId),
          ),
        )
        // A delete of the order waits for this transaction (or this waits for it).
        .for("share");
      if (!order) return "not_found";
    }
    await tx
      .update(lists)
      .set({ categoryOrderId })
      .where(and(eq(lists.workspaceId, workspaceId), inArray(lists.id, ids)));
    return "ok";
  });
}

// Active lists, foreign and missing IDs match nothing.
export async function unarchiveLists(
  db: Executor,
  { workspaceId }: WorkspaceContext,
  ids: string[],
): Promise<void> {
  await db
    .update(lists)
    .set({ archivedAt: null })
    .where(
      and(
        eq(lists.workspaceId, workspaceId),
        inArray(lists.id, ids),
        isNotNull(lists.archivedAt),
      ),
    );
}

// Whether a row was deleted; a missing list is not an error here.
export async function deleteList(
  db: Executor,
  { workspaceId, listId }: ListContext,
): Promise<boolean> {
  const rows = await db
    .delete(lists)
    .where(and(eq(lists.workspaceId, workspaceId), eq(lists.id, listId)))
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
