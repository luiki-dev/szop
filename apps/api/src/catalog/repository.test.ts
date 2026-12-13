// What is tested: copying a catalog into a workspace and reading it back
// (repository.ts), on a real database.
//
// Cases:
// - insertCatalog:
//   - ACC-1.4: writes every unit, category and product into the workspace
//   - writes nothing for an empty catalog
// - readCatalog:
//   - reads a copied catalog back with its steps and prices

import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { workspaces } from "../db/schema.ts";
import { testCatalog } from "../test/catalog.ts";
import { useTestDatabase } from "../test/database.ts";
import { insertCatalog, readCatalog } from "./repository.ts";

const userId = "00000000-0000-4000-8000-000000000001";

const database = useTestDatabase();

async function newWorkspace() {
  await database.db.execute(
    sql`INSERT INTO users (id, name, email, email_verified) VALUES (${userId}, 'g', 'g@x.test', false)`,
  );
  const [row] = await database.db
    .insert(workspaces)
    .values({ userId })
    .returning({ id: workspaces.id });
  return {
    user: { id: userId },
    workspaceId: row?.id ?? "",
    role: "owner" as const,
  };
}

describe("insertCatalog", () => {
  const count = async (table: string) =>
    Number(
      (
        await database.db.execute<{ n: string }>(
          sql.raw(`SELECT count(*) AS n FROM ${table}`),
        )
      ).rows[0]?.n,
    );

  it("ACC-1.4: writes every unit, category and product into the workspace", async () => {
    await insertCatalog(database.db, await newWorkspace(), testCatalog);
    expect(await count("units")).toBe(testCatalog.units.length);
    expect(await count("categories")).toBe(testCatalog.categories.length);
    expect(await count("products")).toBe(testCatalog.products.length);
  });

  it("writes nothing for an empty catalog", async () => {
    await insertCatalog(database.db, await newWorkspace(), {
      units: [],
      categories: [],
      products: [],
    });
    expect(await count("units")).toBe(0);
    expect(await count("categories")).toBe(0);
    expect(await count("products")).toBe(0);
  });
});

describe("readCatalog", () => {
  it("reads a copied catalog back with its steps and prices", async () => {
    const catalog = {
      ...testCatalog,
      units: testCatalog.units.map((unit) => ({ ...unit, step: 500 })),
      // One product with a price, the other without.
      products: testCatalog.products.map((product, i) => ({
        ...product,
        price: i === 0 ? 1299 : null,
      })),
    };
    const workspace = await newWorkspace();
    await insertCatalog(database.db, workspace, catalog);

    const read = await readCatalog(database.db, workspace);

    expect(read.units).toEqual(catalog.units);
    expect(read.categories).toHaveLength(catalog.categories.length);
    expect(read.categories).toEqual(expect.arrayContaining(catalog.categories));
    expect(read.products).toHaveLength(catalog.products.length);
    expect(read.products).toEqual(expect.arrayContaining(catalog.products));
  });
});
