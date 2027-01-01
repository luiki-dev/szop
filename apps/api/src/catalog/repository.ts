// Purpose: the database queries of the catalog (categories, products, units).
// Logic: copies a whole catalog into a new workspace, reads a workspace's
// catalog back in the shape of the API (units in alphabetical order), reads the
// workspace's currency, counts how often each product is on the lists, and
// creates, changes and deletes one product, always inside the given workspace.
// Exports: `insertCatalog` (used by the access layer when it creates a
// workspace), `readCatalog` (used by the catalog route and the import),
// `readListCatalog` (what a shared list shows of its owner's catalog) and, for
// the catalog routes, `readCurrency`, `readTimesListed`, `findProduct`,
// `insertProduct`, `updateProduct`, `deleteProduct`, `storedNameOf` and
// `isNameTaken`.

import {
  compareNames,
  type Catalog,
  type CatalogProduct,
  type CreateProduct,
  type CurrencyCode,
  defaultCurrency,
  type UpdateProduct,
} from "@szop/shared";
import { and, count, eq, sql } from "drizzle-orm";
import type {
  Executor,
  ListContext,
  WorkspaceContext,
} from "../access/workspace.ts";
import {
  categories,
  listItems,
  products,
  units,
  workspaces,
} from "../db/schema.ts";
import { isForeignKeyViolation } from "../items/repository.ts";

const productColumns = {
  id: products.id,
  name: products.name,
  categoryId: products.categoryId,
  unitId: products.unitId,
  price: products.price,
};

// Copies a catalog into a workspace: units, categories, then products, so each
// insert finds what it references. An empty array is skipped, since Drizzle
// rejects an insert with no rows.
export async function insertCatalog(
  db: Executor,
  { workspaceId }: WorkspaceContext,
  catalog: Catalog,
): Promise<void> {
  if (catalog.units.length > 0) {
    await db
      .insert(units)
      .values(catalog.units.map((row) => ({ workspaceId, ...row })));
  }
  if (catalog.categories.length > 0) {
    await db
      .insert(categories)
      .values(catalog.categories.map((row) => ({ workspaceId, ...row })));
  }
  if (catalog.products.length > 0) {
    await db
      .insert(products)
      .values(catalog.products.map((row) => ({ workspaceId, ...row })));
  }
}

export async function readCurrency(
  db: Executor,
  { workspaceId }: WorkspaceContext,
): Promise<CurrencyCode> {
  const [row] = await db
    .select({ currency: workspaces.currency })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId));
  return row?.currency ?? defaultCurrency;
}

// What the others on a list see of its owner's catalog: the categories and
// units its items refer to, and never the products (SHR-5.1). In the flat
// shape of the API. Units are sorted by `compareNames` here, not in SQL, so
// the server's order is the browser's (UNT-1.8); the order of the other rows
// is not meaningful.
export async function readListCatalog(
  db: Executor,
  { workspaceId }: Pick<ListContext, "workspaceId">,
): Promise<Pick<Catalog, "units" | "categories">> {
  const [unitRows, categoryRows] = await Promise.all([
    db
      .select({ id: units.id, name: units.name, step: units.step })
      .from(units)
      .where(eq(units.workspaceId, workspaceId)),
    db
      .select({
        id: categories.id,
        parentId: categories.parentId,
        position: categories.position,
        name: categories.name,
        icon: categories.icon,
      })
      .from(categories)
      .where(eq(categories.workspaceId, workspaceId)),
  ]);
  return {
    units: unitRows.toSorted((a, b) => compareNames(a.name, b.name)),
    categories: categoryRows,
  };
}

// The workspace's whole catalog.
export async function readCatalog(
  db: Executor,
  { workspaceId }: WorkspaceContext,
): Promise<Catalog> {
  const [rest, productRows] = await Promise.all([
    readListCatalog(db, { workspaceId }),
    db
      .select(productColumns)
      .from(products)
      .where(eq(products.workspaceId, workspaceId)),
  ]);
  return { ...rest, products: productRows };
}

// Product ID to the number of items on the workspace's lists with its name,
// checked or not, only where above 0. Names meet in `lower()`, as the unique
// index does.
export async function readTimesListed(
  db: Executor,
  { workspaceId }: WorkspaceContext,
): Promise<Record<string, number>> {
  const rows = await db
    .select({ id: products.id, n: count() })
    .from(products)
    .innerJoin(
      listItems,
      and(
        eq(listItems.workspaceId, products.workspaceId),
        sql`lower(${listItems.name}) = lower(${products.name})`,
      ),
    )
    .where(eq(products.workspaceId, workspaceId))
    .groupBy(products.id);
  return Object.fromEntries(rows.map((row) => [row.id, row.n]));
}

export async function findProduct(
  db: Executor,
  { workspaceId }: WorkspaceContext,
  id: string,
): Promise<CatalogProduct | null> {
  const [row] = await db
    .select(productColumns)
    .from(products)
    .where(and(eq(products.workspaceId, workspaceId), eq(products.id, id)));
  return row ?? null;
}

// A repeated ID, also after a lost answer or at the same time, gives the
// stored product with created false, whatever the new name is. Only the key
// conflict is skipped: a taken name still throws 23505 (see `isNameTaken`), and
// so may the same ID and name at the same time, which the route settles.
// Null when the database refuses the category or unit, which are not the
// workspace's or are gone; the transaction is then aborted.
export async function insertProduct(
  db: Executor,
  context: WorkspaceContext,
  input: CreateProduct,
): Promise<{ product: CatalogProduct; created: boolean } | null> {
  // Stryker disable next-line ObjectLiteral: any conflict that is skipped here is on the key, so `{}` does the same
  const onKeyConflict = { target: [products.workspaceId, products.id] };
  let inserted;
  try {
    inserted = await db
      .insert(products)
      // The real time, not the transaction's: a first write makes the workspace
      // in the same transaction, and the import must not take this row for a
      // seed copy.
      .values({
        workspaceId: context.workspaceId,
        ...input,
        createdAt: sql`clock_timestamp()`,
      })
      .onConflictDoNothing(onKeyConflict)
      .returning(productColumns);
  } catch (error) {
    if (isForeignKeyViolation(error)) return null;
    throw error;
  }
  const [row] = inserted;
  if (row) return { product: row, created: true };
  // The ID was stored before, or at the same time and has committed by now.
  const product = await findProduct(db, context, input.id);
  // Stryker disable next-line CallExpression,ConditionalExpression,StringLiteral: unreachable, the row exists after a conflict
  if (product === null) throw new Error("Product vanished after a conflict");
  return { product, created: false };
}

export async function updateProduct(
  db: Executor,
  { workspaceId }: WorkspaceContext,
  id: string,
  fields: UpdateProduct,
): Promise<CatalogProduct | null> {
  try {
    const [row] = await db
      .update(products)
      .set(fields)
      .where(and(eq(products.workspaceId, workspaceId), eq(products.id, id)))
      .returning(productColumns);
    return row ?? null;
  } catch (error) {
    if (isForeignKeyViolation(error)) return null;
    throw error;
  }
}

export async function deleteProduct(
  db: Executor,
  { workspaceId }: WorkspaceContext,
  id: string,
): Promise<boolean> {
  const rows = await db
    .delete(products)
    .where(and(eq(products.workspaceId, workspaceId), eq(products.id, id)))
    .returning({ id: products.id });
  return rows.length > 0;
}

// The name as it is stored, which may differ in case from the one asked for.
export async function storedNameOf(
  db: Executor,
  { workspaceId }: WorkspaceContext,
  name: string,
): Promise<string | null> {
  const [row] = await db
    .select({ name: products.name })
    .from(products)
    .where(
      and(
        eq(products.workspaceId, workspaceId),
        sql`lower(${products.name}) = lower(${name})`,
      ),
    );
  return row?.name ?? null;
}

// A unique violation (23505) on a name index (products, categories, units,
// templates, saved orders), possibly wrapped by Drizzle. Only this one is a
// taken name; a key conflict is skipped by `insertProduct`.
export function isNameTaken(error: unknown): boolean {
  for (let e = error; e instanceof Error; e = e.cause) {
    const { code, constraint } = e as { code?: string; constraint?: string };
    if (
      code === "23505" &&
      (constraint === "products_workspace_id_name_key" ||
        constraint === "categories_workspace_id_parent_id_name_key" ||
        constraint === "units_workspace_id_name_key" ||
        constraint === "templates_workspace_id_name_key" ||
        constraint === "category_orders_workspace_id_name_key")
    ) {
      return true;
    }
  }
  return false;
}
