// Purpose: the database queries of the catalog (categories, products, units).
// Logic: copies a whole catalog into a new workspace, reads a workspace's
// catalog back in the shape of the API, counts how often each product is on
// the lists, and creates, changes and deletes one product, always inside the
// given workspace.
// Exports: `insertCatalog` (used by the access layer when it creates a
// workspace), `readCatalog` (used by the catalog route and the import) and,
// for the catalog routes, `readTimesListed`, `insertProduct`, `updateProduct`,
// `deleteProduct`, `refsExist`, `storedNameOf` and `isNameTaken`.

import type {
  Catalog,
  CatalogProduct,
  CreateProduct,
  UpdateProduct,
} from "@szop/shared";
import { and, count, eq, sql } from "drizzle-orm";
import type { Executor, WorkspaceContext } from "../access/workspace.ts";
import { categories, listItems, products, units } from "../db/schema.ts";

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

// The workspace's catalog in the flat shape of the API. Row order is not
// meaningful: the page orders what it shows.
export async function readCatalog(
  db: Executor,
  { workspaceId }: WorkspaceContext,
): Promise<Catalog> {
  const [unitRows, categoryRows, productRows] = await Promise.all([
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
      })
      .from(categories)
      .where(eq(categories.workspaceId, workspaceId)),
    db
      .select(productColumns)
      .from(products)
      .where(eq(products.workspaceId, workspaceId)),
  ]);
  return { units: unitRows, categories: categoryRows, products: productRows };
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

async function findProduct(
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

// False when a given category or unit is not the workspace's own: the
// composite foreign keys would refuse it, but with an error, not a 404.
export async function refsExist(
  db: Executor,
  { workspaceId }: WorkspaceContext,
  {
    categoryId,
    unitId,
  }: { categoryId?: string | null; unitId?: string | null },
): Promise<boolean> {
  if (categoryId) {
    const [row] = await db
      .select({ id: categories.id })
      .from(categories)
      .where(
        and(
          eq(categories.workspaceId, workspaceId),
          eq(categories.id, categoryId),
        ),
      );
    if (!row) return false;
  }
  if (unitId) {
    const [row] = await db
      .select({ id: units.id })
      .from(units)
      .where(and(eq(units.workspaceId, workspaceId), eq(units.id, unitId)));
    if (!row) return false;
  }
  return true;
}

// Null when the category or unit is not the workspace's. A repeated ID, also after a lost answer or at the same time, gives the
// stored product with created false, whatever the new name is. Only the key
// conflict is skipped: a taken name still throws 23505 (see `isNameTaken`).
export async function insertProduct(
  db: Executor,
  context: WorkspaceContext,
  input: CreateProduct,
): Promise<{ product: CatalogProduct; created: boolean } | null> {
  const stored = await findProduct(db, context, input.id);
  if (stored) return { product: stored, created: false };
  if (!(await refsExist(db, context, input))) return null;
  // Stryker disable next-line ObjectLiteral: any conflict that is skipped here is on the key, so `{}` does the same
  const onKeyConflict = { target: [products.workspaceId, products.id] };
  const [row] = await db
    .insert(products)
    .values({ workspaceId: context.workspaceId, ...input })
    .onConflictDoNothing(onKeyConflict)
    .returning(productColumns);
  if (row) return { product: row, created: true };
  // The same ID was inserted at the same time and has committed by now.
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
  const [row] = await db
    .update(products)
    .set(fields)
    .where(and(eq(products.workspaceId, workspaceId), eq(products.id, id)))
    .returning(productColumns);
  return row ?? null;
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

// A unique violation (23505) on the name index, possibly wrapped by Drizzle.
// Only this one is a taken name; a key conflict is skipped by `insertProduct`.
export function isNameTaken(error: unknown): boolean {
  for (let e = error; e instanceof Error; e = e.cause) {
    const { code, constraint } = e as { code?: string; constraint?: string };
    if (code === "23505" && constraint === "products_workspace_id_name_key") {
      return true;
    }
  }
  return false;
}
