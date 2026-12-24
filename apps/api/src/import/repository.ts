// Purpose: the database queries of the import of a guest's lists, templates
// and own products into an account.
// Logic: finds the guest remembered on the session and can lock it, counts and
// reads its lists and templates, counts its products the account lacks and the
// categories, units and saved orders it added or changed, inserts the copies
// in chunks, and deletes the guest.
// Exports: seven functions, all used by import/routes.ts: `findImportGuest`,
// `readSummary`, `readGuestLists`, `readGuestTemplates`, `insertCopies`,
// `countGuestLists`, `deleteUser` (used by account/routes.ts too).

import { uuidv7, type Catalog, type ImportSummary } from "@szop/shared";
import {
  and,
  count,
  desc,
  eq,
  inArray,
  isNull,
  ne,
  notInArray,
  or,
  sql,
  type AnyColumn,
  type SQL,
} from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import {
  findOwnWorkspace,
  type Executor,
  type WorkspaceContext,
} from "../access/workspace.ts";
import { readCatalog } from "../catalog/repository.ts";
import {
  categories as categoriesTable,
  categoryOrders,
  listItems,
  lists,
  products as productsTable,
  sessions,
  templateItems,
  templates,
  units as unitsTable,
  users,
  workspaces,
} from "../db/schema.ts";
import { categoryMatcher, unitMatcher } from "./matching.ts";
import {
  remapLists,
  remapTemplates,
  type GuestItem,
  type GuestList,
  type GuestTemplate,
  type GuestTemplateItem,
} from "./remap.ts";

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

// A copied seed row has its workspace's time, and an untouched one equal
// created_at and updated_at; anything else was added or changed.
const changedByGuest = (table: {
  createdAt: AnyColumn;
  updatedAt: AnyColumn;
}) =>
  or(
    ne(table.createdAt, workspaces.createdAt),
    ne(table.updatedAt, table.createdAt),
  );

// Only a product whose name the account lacks is copied (ACC-4.11).
const lackedBy = (db: Executor, accountWorkspaceId: string) =>
  notInArray(
    sql`lower(${productsTable.name})`,
    db
      .select({ name: sql<string>`lower(${productsTable.name})` })
      .from(productsTable)
      .where(eq(productsTable.workspaceId, accountWorkspaceId)),
  );

// The guest's lists and templates, newest first, with their item counts, and
// how many of its own products the import would copy; null when the guest has
// no workspace, or no list, template or product to copy. An account without a
// workspace gets the seed's products first, so their names count as its own.
export async function readSummary(
  db: Executor,
  guestId: string,
  accountId: string,
  seed: Catalog,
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
  const guestTemplates = await db
    .select({
      id: templates.id,
      name: templates.name,
      itemCount: count(templateItems.id),
    })
    .from(workspaces)
    .innerJoin(templates, eq(templates.workspaceId, workspaces.id))
    .leftJoin(
      templateItems,
      and(
        eq(templateItems.workspaceId, templates.workspaceId),
        eq(templateItems.templateId, templates.id),
      ),
    )
    .where(eq(workspaces.userId, guestId))
    .groupBy(templates.workspaceId, templates.id)
    .orderBy(desc(templates.createdAt), desc(templates.id));

  const ownCount = async (
    table: PgTable & {
      workspaceId: AnyColumn;
      createdAt: AnyColumn;
      updatedAt: AnyColumn;
    },
    only?: SQL,
  ) => {
    const [row] = await db
      .select({ n: count() })
      .from(workspaces)
      .innerJoin(table, eq(table.workspaceId, workspaces.id))
      .where(and(eq(workspaces.userId, guestId), changedByGuest(table), only));
    // Stryker disable next-line OptionalChaining: a count with no GROUP BY always answers one row
    return row?.n ?? 0;
  };
  const account = await findOwnWorkspace(db, { id: accountId });
  const ownProductCount = await ownCount(
    productsTable,
    account
      ? lackedBy(db, account.workspaceId)
      : notInArray(
          sql`lower(${productsTable.name})`,
          seed.products.map((product) => product.name.toLowerCase()),
        ),
  );
  // Saved orders alone are not worth a question: nothing of them is kept.
  if (guestLists.length + guestTemplates.length + ownProductCount === 0) {
    return null;
  }
  const [orders] = await db
    .select({ n: count() })
    .from(workspaces)
    .innerJoin(categoryOrders, eq(categoryOrders.workspaceId, workspaces.id))
    .where(eq(workspaces.userId, guestId));
  return {
    lists: guestLists,
    ownProductCount,
    ownCategoryCount: await ownCount(categoriesTable),
    ownUnitCount: await ownCount(unitsTable),
    templates: guestTemplates,
    // Stryker disable next-line OptionalChaining: a count with no GROUP BY always answers one row
    ownOrderCount: orders?.n ?? 0,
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
      archivedAt: lists.archivedAt,
      templateName: lists.templateName,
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

// The guest's templates with these IDs and their items; null when any ID is not
// a template of `from`.
export async function readGuestTemplates(
  tx: Executor,
  from: WorkspaceContext,
  templateIds: string[],
): Promise<{ templates: GuestTemplate[]; items: GuestTemplateItem[] } | null> {
  const guestTemplates = await tx
    .select({
      id: templates.id,
      name: templates.name,
      sortByCategory: templates.sortByCategory,
      createdAt: templates.createdAt,
    })
    .from(templates)
    .where(
      and(
        eq(templates.workspaceId, from.workspaceId),
        inArray(templates.id, templateIds),
      ),
    );
  if (guestTemplates.length !== templateIds.length) return null;
  const items = await tx
    .select({
      id: templateItems.id,
      templateId: templateItems.templateId,
      name: templateItems.name,
      quantity: templateItems.quantity,
      unitId: templateItems.unitId,
      unitLabel: templateItems.unitLabel,
      price: templateItems.price,
      categoryId: templateItems.categoryId,
      note: templateItems.note,
      createdAt: templateItems.createdAt,
    })
    .from(templateItems)
    .where(
      and(
        eq(templateItems.workspaceId, from.workspaceId),
        inArray(templateItems.templateId, templateIds),
      ),
    );
  return { templates: guestTemplates, items };
}

// Copies the rows into `to`, categories and units matched by name, and the
// guest's own products the account lacks (by lower-case name), and answers the
// number of lists and of templates. Items go in chunks to stay under the
// driver's limit of bound parameters.
export async function insertCopies(
  tx: Executor,
  from: WorkspaceContext,
  to: WorkspaceContext,
  rows: {
    lists: GuestList[];
    items: GuestItem[];
    templates: GuestTemplate[];
    templateItems: GuestTemplateItem[];
  },
): Promise<{ lists: number; templates: number }> {
  const [guestCatalog, accountCatalog] = await Promise.all([
    readCatalog(tx, from),
    readCatalog(tx, to),
  ]);
  const matching = {
    start: Date.now(),
    category: categoryMatcher(
      guestCatalog.categories,
      accountCatalog.categories,
    ),
    unit: unitMatcher(guestCatalog.units, accountCatalog.units),
    unitName: (id: string | null) =>
      guestCatalog.units.find((u) => u.id === id)?.name ?? null,
  };
  const copies = remapLists({
    lists: rows.lists,
    items: rows.items,
    ...matching,
  });
  if (copies.lists.length > 0) {
    await tx
      .insert(lists)
      .values(copies.lists.map((l) => ({ ...l, workspaceId: to.workspaceId })));
  }
  for (let i = 0; i < copies.items.length; i += 1000) {
    await tx
      .insert(listItems)
      .values(
        copies.items
          .slice(i, i + 1000)
          .map((item) => ({ ...item, workspaceId: to.workspaceId })),
      );
  }
  const taken = await tx
    .select({ name: templates.name })
    .from(templates)
    .where(eq(templates.workspaceId, to.workspaceId));
  const templateCopies = remapTemplates({
    templates: rows.templates,
    items: rows.templateItems,
    taken: taken.map((t) => t.name),
    ...matching,
  });
  if (templateCopies.templates.length > 0) {
    await tx.insert(templates).values(
      templateCopies.templates.map((t) => ({
        ...t,
        workspaceId: to.workspaceId,
      })),
    );
  }
  for (let i = 0; i < templateCopies.items.length; i += 1000) {
    await tx
      .insert(templateItems)
      .values(
        templateCopies.items
          .slice(i, i + 1000)
          .map((item) => ({ ...item, workspaceId: to.workspaceId })),
      );
  }
  await insertOwnProducts(tx, from, to, matching);
  return {
    lists: copies.lists.length,
    templates: templateCopies.templates.length,
  };
}

// The guest's own products (ACC-4.11) whose name the account lacks; on a clash
// the account's product stays.
async function insertOwnProducts(
  tx: Executor,
  from: WorkspaceContext,
  to: WorkspaceContext,
  matching: {
    category: (id: string | null) => string | null;
    unit: (id: string | null) => string | null;
  },
): Promise<void> {
  const own = await tx
    .select({
      name: productsTable.name,
      categoryId: productsTable.categoryId,
      unitId: productsTable.unitId,
      price: productsTable.price,
    })
    .from(workspaces)
    .innerJoin(productsTable, eq(productsTable.workspaceId, workspaces.id))
    .where(
      and(
        eq(workspaces.id, from.workspaceId),
        changedByGuest(productsTable),
        lackedBy(tx, to.workspaceId),
      ),
    );
  for (let i = 0; i < own.length; i += 1000) {
    await tx.insert(productsTable).values(
      own.slice(i, i + 1000).map((p) => ({
        ...p,
        id: uuidv7(),
        categoryId: matching.category(p.categoryId),
        unitId: matching.unit(p.unitId),
        workspaceId: to.workspaceId,
      })),
    );
  }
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
