// Purpose: limits how many lists, templates, saved orders, products,
// categories, units and contacts a workspace and how many items a list or
// template may hold.
// Logic: runs after the insert, in the same transaction, with the parent row
// locked, so that two inserts at once cannot both pass; throws when the count
// is over the limit.
// Exports: `checkListQuota` (lists and import routes), `checkTemplateQuota`
// (templates routes), `checkCategoryOrderQuota` (saved orders routes),
// `checkProductQuota`, `checkCategoryQuota` and `checkUnitQuota` (catalog
// routes), `checkItemQuota` (items routes), `checkTemplateItemQuota`
// (templates routes), `checkContactQuota` (contacts routes), `countContacts`
// and `contactsFull` (an invitation that saves a contact) and the error
// `QuotaExceeded`, which errors.ts turns into a 409 [Conflict].

import { and, count, eq } from "drizzle-orm";
import type { Executor } from "../access/workspace.ts";
import {
  categories,
  categoryOrders,
  contacts,
  listItems,
  lists,
  products,
  templateItems,
  templates,
  units,
  workspaces,
} from "../db/schema.ts";
import { i18n } from "../i18n/i18n.ts";

// Its message is the user's text; the error handler answers it with 409.
export class QuotaExceeded extends Error {}

// Call after the insert, in the same transaction: the parent row is locked,
// the rows counted, and a count over `max` rolls everything back. Two inserts
// queue on the lock, so the second counts the first's row. "No key update",
// not "update": the inserts' foreign keys already hold a key-share lock on
// the parent, and a full lock would make them wait for each other.
export async function checkListQuota(
  tx: Executor,
  workspaceId: string,
  max: number,
  message: (count: number) => string = () =>
    i18n._({
      id: "You've reached the limit of {max, number} lists. Delete some to make room.",
      values: { max },
    }),
): Promise<void> {
  await tx
    .select()
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .for("no key update");
  const [row] = await tx
    .select({ n: count() })
    .from(lists)
    .where(eq(lists.workspaceId, workspaceId));
  // Stryker disable next-line OptionalChaining: a count with no GROUP BY always answers one row
  const n = row?.n ?? 0;
  if (n > max) throw new QuotaExceeded(message(n));
}

export async function checkTemplateQuota(
  tx: Executor,
  workspaceId: string,
  max: number,
): Promise<void> {
  await tx
    .select()
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .for("no key update");
  const [row] = await tx
    .select({ n: count() })
    .from(templates)
    .where(eq(templates.workspaceId, workspaceId));
  // Stryker disable next-line OptionalChaining: a count with no GROUP BY always answers one row
  const n = row?.n ?? 0;
  if (n > max) {
    throw new QuotaExceeded(
      i18n._({
        id: "You've reached the limit of {max, number} templates. Delete some to make room.",
        values: { max },
      }),
    );
  }
}

export async function checkCategoryOrderQuota(
  tx: Executor,
  workspaceId: string,
  max: number,
): Promise<void> {
  await tx
    .select()
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .for("no key update");
  const [row] = await tx
    .select({ n: count() })
    .from(categoryOrders)
    .where(eq(categoryOrders.workspaceId, workspaceId));
  // Stryker disable next-line OptionalChaining: a count with no GROUP BY always answers one row
  const n = row?.n ?? 0;
  if (n > max) {
    throw new QuotaExceeded(
      i18n._({
        id: "You've reached the limit of {max, number} saved orders. Delete some to make room.",
        values: { max },
      }),
    );
  }
}

export async function checkTemplateItemQuota(
  tx: Executor,
  template: { workspaceId: string; id: string },
  max: number,
  message: (count: number) => string = () =>
    i18n._({
      id: "You've reached the limit of {max, number} items on this template. Delete some to make room.",
      values: { max },
    }),
): Promise<void> {
  const inTemplate = and(
    eq(templates.workspaceId, template.workspaceId),
    eq(templates.id, template.id),
  );
  await tx.select().from(templates).where(inTemplate).for("no key update");
  const [row] = await tx
    .select({ n: count() })
    .from(templateItems)
    .where(
      and(
        eq(templateItems.workspaceId, template.workspaceId),
        eq(templateItems.templateId, template.id),
      ),
    );
  // Stryker disable next-line OptionalChaining: a count with no GROUP BY always answers one row
  const n = row?.n ?? 0;
  if (n > max) throw new QuotaExceeded(message(n));
}

export async function checkItemQuota(
  tx: Executor,
  list: { workspaceId: string; id: string },
  max: number,
  message: (count: number) => string = () =>
    i18n._({
      id: "You've reached the limit of {max, number} items on this list. Delete some to make room.",
      values: { max },
    }),
): Promise<void> {
  const inList = and(
    eq(lists.workspaceId, list.workspaceId),
    eq(lists.id, list.id),
  );
  await tx.select().from(lists).where(inList).for("no key update");
  const [row] = await tx
    .select({ n: count() })
    .from(listItems)
    .where(
      and(
        eq(listItems.workspaceId, list.workspaceId),
        eq(listItems.listId, list.id),
      ),
    );
  // Stryker disable next-line OptionalChaining: a count with no GROUP BY always answers one row
  const n = row?.n ?? 0;
  if (n > max) throw new QuotaExceeded(message(n));
}

export async function checkProductQuota(
  tx: Executor,
  workspaceId: string,
  max: number,
): Promise<void> {
  await tx
    .select()
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .for("no key update");
  const [row] = await tx
    .select({ n: count() })
    .from(products)
    .where(eq(products.workspaceId, workspaceId));
  // Stryker disable next-line OptionalChaining: a count with no GROUP BY always answers one row
  const n = row?.n ?? 0;
  if (n > max) {
    throw new QuotaExceeded(
      i18n._({
        id: "You've reached the limit of {max, number} products. Remove some to make room.",
        values: { max },
      }),
    );
  }
}

export async function checkCategoryQuota(
  tx: Executor,
  workspaceId: string,
  max: number,
): Promise<void> {
  await tx
    .select()
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .for("no key update");
  const [row] = await tx
    .select({ n: count() })
    .from(categories)
    .where(eq(categories.workspaceId, workspaceId));
  // Stryker disable next-line OptionalChaining: a count with no GROUP BY always answers one row
  const n = row?.n ?? 0;
  if (n > max) {
    throw new QuotaExceeded(
      i18n._({
        id: "You've reached the limit of {max, number} categories. Remove some to make room.",
        values: { max },
      }),
    );
  }
}

export async function checkUnitQuota(
  tx: Executor,
  workspaceId: string,
  max: number,
): Promise<void> {
  await tx
    .select()
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .for("no key update");
  const [row] = await tx
    .select({ n: count() })
    .from(units)
    .where(eq(units.workspaceId, workspaceId));
  // Stryker disable next-line OptionalChaining: a count with no GROUP BY always answers one row
  const n = row?.n ?? 0;
  if (n > max) {
    throw new QuotaExceeded(
      i18n._({
        id: "You have {max, number} units, the most a workspace can hold. Delete one to add another.",
        values: { max },
      }),
    );
  }
}

export async function countContacts(
  tx: Executor,
  workspaceId: string,
): Promise<number> {
  const [row] = await tx
    .select({ n: count() })
    .from(contacts)
    .where(eq(contacts.workspaceId, workspaceId));
  // Stryker disable next-line OptionalChaining: a count with no GROUP BY always answers one row
  return row?.n ?? 0;
}

export const contactsFull = (max: number) =>
  new QuotaExceeded(
    i18n._({
      id: "You've reached the limit of {max, number} contacts. Delete some to make room.",
      values: { max },
    }),
  );

export async function checkContactQuota(
  tx: Executor,
  workspaceId: string,
  max: number,
): Promise<void> {
  await tx
    .select()
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .for("no key update");
  if ((await countContacts(tx, workspaceId)) > max) throw contactsFull(max);
}
