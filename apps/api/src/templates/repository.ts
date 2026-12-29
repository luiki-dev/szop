// Purpose: the database queries of the templates and their items.
// Logic: every query is limited to the caller's workspace; a template comes
// with its item count; creating a template twice with one ID keeps the first,
// and a change writes only when something differs. Saving from a list copies
// its items, unchecked, in its order, with its sort, categories order and
// currency; any other new template takes the workspace's currency.
// Adding an item twice with one ID keeps the first; a reference to a category
// or unit that is not there gives null (a batch throws `ItemNotFound` instead,
// to roll back, and an item's change a 404 [Not found] that names which one).
// An item's note sent with a `noteBase` replaces only that one, else 409
// [Conflict] `note_changed`.
// Exports: for the templates routes and the access layer: `findTemplate`,
// `listTemplates`, `insertTemplate`, `copyFromList`, `updateTemplate`,
// `deleteTemplate`, `deleteTemplates`, `templateItemsOf`, `insertTemplateItem`,
// `insertTemplateItems`, `updateTemplateItem` and `deleteTemplateItem`.

import {
  type CreateItem,
  type ListItem,
  type Template,
  type UpdateItem,
  type UpdateTemplate,
  uuidv7,
} from "@szop/shared";
import { and, asc, count, eq, inArray, or, sql } from "drizzle-orm";
import type { Executor, WorkspaceContext } from "../access/workspace.ts";
import { readCurrency } from "../catalog/repository.ts";
import { listItems, lists, templateItems, templates } from "../db/schema.ts";
import {
  isForeignKeyViolation,
  ItemNotFound,
  refusedReference,
  noteChanged,
  noteFree,
} from "../items/repository.ts";
import { copiedFields, differs } from "../lists/repository.ts";

// A list item without the check.
export type TemplateItem = Omit<ListItem, "checkedAt" | "checkedBy">;
type NewTemplateItem = Omit<CreateItem, "checkedAt" | "checkedBy">;
type TemplateItemChanges = Omit<UpdateItem, "checked">;

function toTemplate(
  row: typeof templates.$inferSelect,
  itemCount: number,
): Template {
  return {
    id: row.id,
    name: row.name,
    sortByCategory: row.sortByCategory,
    categoryOrderId: row.categoryOrderId,
    currency: row.currency,
    itemCount,
    createdAt: row.createdAt.toISOString(),
  };
}

function toItem(row: typeof templateItems.$inferSelect): TemplateItem {
  return {
    id: row.id,
    name: row.name,
    quantity: row.quantity,
    unitId: row.unitId,
    unitLabel: row.unitLabel,
    price: row.price,
    categoryId: row.categoryId,
    note: row.note,
  };
}

// By name, letter case aside.
async function selectTemplates(
  db: Executor,
  workspaceId: string,
  where?: ReturnType<typeof eq>,
): Promise<Template[]> {
  const rows = await db
    .select({ template: templates, itemCount: count(templateItems.id) })
    .from(templates)
    .leftJoin(
      templateItems,
      and(
        eq(templateItems.workspaceId, templates.workspaceId),
        eq(templateItems.templateId, templates.id),
      ),
    )
    .where(and(eq(templates.workspaceId, workspaceId), where))
    .groupBy(templates.workspaceId, templates.id)
    .orderBy(asc(sql`lower(${templates.name})`), asc(templates.id));
  return rows.map(({ template, itemCount }) => toTemplate(template, itemCount));
}

export function listTemplates(
  db: Executor,
  { workspaceId }: WorkspaceContext,
): Promise<Template[]> {
  return selectTemplates(db, workspaceId);
}

export async function findTemplate(
  db: Executor,
  { workspaceId }: WorkspaceContext,
  id: string,
): Promise<Template | null> {
  const [template] = await selectTemplates(
    db,
    workspaceId,
    eq(templates.id, id),
  );
  return template ?? null;
}

// A repeated ID keeps the stored template (a retried request is not an
// error); a name another template has throws the unique index's 23505, and so
// may the same ID and name at the same time, which the route settles.
export async function insertTemplate(
  db: Executor,
  context: WorkspaceContext,
  { id, name }: { id: string; name: string },
): Promise<{ template: Template; created: boolean }> {
  // Stryker disable next-line ObjectLiteral: any conflict skipped here is on the composite key, so `{}` does the same
  const onKeyConflict = { target: [templates.workspaceId, templates.id] };
  const [row] = await db
    .insert(templates)
    .values({
      workspaceId: context.workspaceId,
      id,
      name,
      currency: await readCurrency(db, context),
    })
    .onConflictDoNothing(onKeyConflict)
    .returning();
  if (row) return { template: toTemplate(row, 0), created: true };
  const template = await findTemplate(db, context, id);
  // Stryker disable next-line CallExpression,ConditionalExpression,StringLiteral: unreachable, the row exists after a conflict
  if (template === null) throw new Error("Template vanished after a conflict");
  return { template, created: false };
}

// Fills the new template from a list (archived or not) of the workspace: its
// sort, its categories order, its currency and its items, unchecked, in its
// order; null when the list is not there. Run it in the creating transaction,
// before the quota check, so a refusal leaves nothing.
export async function copyFromList(
  db: Executor,
  context: WorkspaceContext,
  templateId: string,
  sourceListId: string,
): Promise<Template | null> {
  const { workspaceId } = context;
  const [settings] = await db
    .select({
      sortByCategory: lists.sortByCategory,
      categoryOrderId: lists.categoryOrderId,
      currency: lists.currency,
    })
    .from(lists)
    .where(and(eq(lists.workspaceId, workspaceId), eq(lists.id, sourceListId)));
  if (!settings) return null;
  const items = await db
    .select(copiedFields(listItems))
    .from(listItems)
    .where(
      and(
        eq(listItems.workspaceId, workspaceId),
        eq(listItems.listId, sourceListId),
      ),
    )
    .orderBy(asc(listItems.id));
  await db
    .update(templates)
    .set(settings)
    .where(
      and(eq(templates.workspaceId, workspaceId), eq(templates.id, templateId)),
    );
  // New IDs in the source's order, each its own millisecond, ending now.
  const start = Date.now() - items.length;
  if (items.length > 0) {
    // shortcut: one insert, under the driver's 65,535 parameters up to about
    // 6,500 items; chunk it if the items per list limit ever passes that.
    await db.insert(templateItems).values(
      items.map((item, i) => ({
        ...item,
        workspaceId,
        templateId,
        id: uuidv7(start + i),
      })),
    );
  }
  return findTemplate(db, context, templateId);
}

// Writes nothing, so updated_at stays, when no field changes. Null when the
// categories order is not the workspace's.
export async function updateTemplate(
  db: Executor,
  context: WorkspaceContext,
  id: string,
  { name, sortByCategory, categoryOrderId, currency }: UpdateTemplate,
): Promise<Template | null> {
  try {
    await db
      .update(templates)
      .set({ name, sortByCategory, categoryOrderId, currency })
      .where(
        and(
          eq(templates.workspaceId, context.workspaceId),
          eq(templates.id, id),
          or(
            differs(templates.name, name),
            differs(templates.sortByCategory, sortByCategory),
            differs(templates.categoryOrderId, categoryOrderId),
            differs(templates.currency, currency),
          ),
        ),
      );
  } catch (error) {
    if (isForeignKeyViolation(error)) return null;
    throw error;
  }
  // Read back for the count, whether or not a field changed.
  return findTemplate(db, context, id);
}

// Whether a row was deleted; a missing template is not an error here.
export async function deleteTemplate(
  db: Executor,
  { workspaceId }: WorkspaceContext,
  id: string,
): Promise<boolean> {
  const rows = await db
    .delete(templates)
    .where(and(eq(templates.workspaceId, workspaceId), eq(templates.id, id)))
    .returning({ id: templates.id });
  return rows.length > 0;
}

// IDs outside the workspace match nothing and are skipped.
export async function deleteTemplates(
  db: Executor,
  { workspaceId }: WorkspaceContext,
  ids: string[],
): Promise<void> {
  await db
    .delete(templates)
    .where(
      and(eq(templates.workspaceId, workspaceId), inArray(templates.id, ids)),
    );
}

const inTemplate = ({ workspaceId }: WorkspaceContext, templateId: string) =>
  and(
    eq(templateItems.workspaceId, workspaceId),
    eq(templateItems.templateId, templateId),
  );

// In the order added: IDs are time-ordered.
export async function templateItemsOf(
  db: Executor,
  context: WorkspaceContext,
  templateId: string,
): Promise<TemplateItem[]> {
  const rows = await db
    .select()
    .from(templateItems)
    .where(inTemplate(context, templateId))
    .orderBy(asc(templateItems.id));
  return rows.map(toItem);
}

// A repeated ID keeps the stored item. Null when the database refuses a
// reference, or the ID is another template's.
export async function insertTemplateItem(
  db: Executor,
  context: WorkspaceContext,
  templateId: string,
  body: NewTemplateItem,
): Promise<{ item: TemplateItem; created: boolean } | null> {
  // Stryker disable next-line ObjectLiteral: any conflict here is on the composite key, so `{}` does the same
  const onKeyConflict = {
    target: [templateItems.workspaceId, templateItems.id],
  };
  let inserted;
  try {
    inserted = await db
      .insert(templateItems)
      .values({
        ...body,
        unitLabel: body.unitId ? null : body.unitLabel,
        workspaceId: context.workspaceId,
        templateId,
      })
      .onConflictDoNothing(onKeyConflict)
      .returning();
  } catch (error) {
    if (isForeignKeyViolation(error)) return null;
    throw error;
  }
  const [row] = inserted;
  if (row) return { item: toItem(row), created: true };
  const [stored] = await db
    .select()
    .from(templateItems)
    .where(and(inTemplate(context, templateId), eq(templateItems.id, body.id)));
  return stored ? { item: toItem(stored), created: false } : null;
}

// All or nothing: call inside a transaction. A repeated ID keeps the stored
// item. Throws `ItemNotFound` for a foreign category or unit, or an ID that
// belongs to another template. `created` is the number of rows really
// inserted; `items` follow the order of `batch`.
export async function insertTemplateItems(
  tx: Executor,
  context: WorkspaceContext,
  templateId: string,
  batch: NewTemplateItem[],
): Promise<{ items: TemplateItem[]; created: number }> {
  // Stryker disable next-line ObjectLiteral: any conflict here is on the composite key, so `{}` does the same
  const onKeyConflict = {
    target: [templateItems.workspaceId, templateItems.id],
  };
  let inserted;
  try {
    inserted = await tx
      .insert(templateItems)
      .values(
        // Sorted by ID, so two batches with the same IDs in opposite orders
        // cannot deadlock.
        batch
          .toSorted((a, b) => a.id.localeCompare(b.id))
          .map((body) => ({
            ...body,
            unitLabel: body.unitId ? null : body.unitLabel,
            workspaceId: context.workspaceId,
            templateId,
          })),
      )
      .onConflictDoNothing(onKeyConflict)
      .returning({ id: templateItems.id });
  } catch (error) {
    if (isForeignKeyViolation(error)) throw new ItemNotFound();
    throw error;
  }
  const rows = await tx
    .select()
    .from(templateItems)
    .where(
      and(
        inTemplate(context, templateId),
        inArray(
          templateItems.id,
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

// Null when no item matched; a refused unit or category throws, and so does a
// `noteBase` the item's note has moved on from.
export async function updateTemplateItem(
  db: Executor,
  context: WorkspaceContext,
  templateId: string,
  id: string,
  { noteBase, ...changes }: TemplateItemChanges,
): Promise<TemplateItem | null> {
  const compared = noteBase !== undefined && changes.note !== undefined;
  const itsRow = and(inTemplate(context, templateId), eq(templateItems.id, id));
  try {
    const [row] = await db
      .update(templateItems)
      .set({
        ...changes,
        // A sent unit, or a sent "no unit" (null), replaces the label; an
        // absent one keeps it (UNT-1.3).
        ...(changes.unitId === undefined ? {} : { unitLabel: null }),
      })
      .where(
        and(
          itsRow,
          compared
            ? noteFree(templateItems.note, noteBase, changes.note ?? null)
            : undefined,
        ),
      )
      .returning();
    if (row) return toItem(row);
    if (compared) {
      // No row: the item is gone, or its note is another one.
      const [kept] = await db
        .select({ id: templateItems.id })
        .from(templateItems)
        .where(itsRow);
      if (kept) throw noteChanged();
    }
    return null;
  } catch (error) {
    if (isForeignKeyViolation(error)) return refusedReference(error);
    throw error;
  }
}

// Whether a row was deleted; a missing item is not an error here.
export async function deleteTemplateItem(
  db: Executor,
  context: WorkspaceContext,
  templateId: string,
  id: string,
): Promise<boolean> {
  const rows = await db
    .delete(templateItems)
    .where(and(inTemplate(context, templateId), eq(templateItems.id, id)))
    .returning({ id: templateItems.id });
  return rows.length > 0;
}
