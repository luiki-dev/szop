// What is tested: copying a catalog into a workspace and reading it back
// (repository.ts), on a real database.
//
// Cases:
// - insertCatalog:
//   - ACC-1.4: writes every unit, category and product into the workspace
//   - writes nothing for an empty catalog
// - readCatalog:
//   - reads a copied catalog back with its steps and prices
//   - UNT-1.8: reads a copied catalog's units in alphabetical order
// - insertProduct, two transactions at once:
//   - PRD-1.1: the same ID in both gives one row, and the second sees the
//     first's product
//   - PRD-1.2: the same name in different case and different IDs gives one
//     row, and the second is a taken name
// - storedNameOf:
//   - PRD-1.2: the name as stored, and null when no product has it
// - isNameTaken:
//   - PRD-1.2: only 23505 on the name index, also as a cause

import type { CreateProduct } from "@szop/shared";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { workspaces } from "../db/schema.ts";
import { testCatalog } from "../test/catalog.ts";
import { useTestDatabase } from "../test/database.ts";
import {
  insertCatalog,
  insertProduct,
  isNameTaken,
  readCatalog,
  storedNameOf,
} from "./repository.ts";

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
    expect(read.categories).toEqual(
      expect.arrayContaining(
        catalog.categories.map((row) => ({ ...row, icon: null })),
      ),
    );
    expect(read.products).toHaveLength(catalog.products.length);
    expect(read.products).toEqual(expect.arrayContaining(catalog.products));
  });

  it("UNT-1.8: reads a copied catalog's units in alphabetical order", async () => {
    const names = ["kg", "g", "l", "ml", "pcs", "pack"];
    const workspace = await newWorkspace();
    await insertCatalog(database.db, workspace, {
      categories: [],
      products: [],
      units: names.map((name) => ({ id: randomUUID(), name, step: 1000 })),
    });

    const read = await readCatalog(database.db, workspace);

    expect(read.units.map((unit) => unit.name)).toEqual([
      "g",
      "kg",
      "l",
      "ml",
      "pack",
      "pcs",
    ]);
  });
});

describe("insertProduct, two transactions at once", () => {
  const product = (name: string, id = randomUUID()) => ({
    id,
    name,
    categoryId: null,
    unitId: null,
    price: null,
  });
  const rows = async () =>
    (await database.db.execute(sql`SELECT 1 FROM products`)).rows.length;

  // A inserts and stays open; B inserts while A is open, so B has to wait for
  // A's row; then A commits. Returns what B ended with.
  async function secondWhileFirstIsOpen(
    first: CreateProduct,
    second: CreateProduct,
  ) {
    const context = await newWorkspace();
    let finish!: () => void;
    const gate = new Promise<void>((resolve) => {
      finish = resolve;
    });
    let ready!: () => void;
    const inserted = new Promise<void>((resolve) => {
      ready = resolve;
    });
    const a = database.db.transaction(async (tx) => {
      await insertProduct(tx, context, first);
      ready();
      await gate;
    });
    await inserted;
    const b = database.db
      .transaction((tx) => insertProduct(tx, context, second))
      .then(
        (result) => result,
        (error: unknown) => error,
      );
    await new Promise((resolve) => setTimeout(resolve, 200));
    finish();
    await a;
    return b;
  }

  it("PRD-1.1: the same ID in both gives one row, and the second sees the first's product", async () => {
    const one = product("Milk");
    const result = await secondWhileFirstIsOpen(one, {
      ...one,
      name: "Other",
    });

    expect(result).toEqual({ product: one, created: false });
    expect(await rows()).toBe(1);
  });

  it("PRD-1.2: the same name in different case and different IDs gives one row, and the second is a taken name", async () => {
    const result = await secondWhileFirstIsOpen(
      product("Milk"),
      product("MILK"),
    );

    expect(isNameTaken(result)).toBe(true);
    expect(await rows()).toBe(1);
  });
});

describe("storedNameOf", () => {
  it("PRD-1.2: the name as stored, and null when no product has it", async () => {
    const context = await newWorkspace();
    await insertProduct(database.db, context, {
      id: randomUUID(),
      name: "Milk",
      categoryId: null,
      unitId: null,
      price: null,
    });

    expect(await storedNameOf(database.db, context, "MILK")).toBe("Milk");
    expect(await storedNameOf(database.db, context, "Bread")).toBeNull();
  });
});

describe("isNameTaken", () => {
  it("PRD-1.2: only 23505 on the name index, also as a cause", () => {
    const error = (code: string, constraint: string) =>
      Object.assign(new Error("x"), { code, constraint });
    const name = "products_workspace_id_name_key";

    expect(isNameTaken(error("23505", name))).toBe(true);
    expect(isNameTaken(new Error("y", { cause: error("23505", name) }))).toBe(
      true,
    );
    expect(isNameTaken(error("23505", "products_pkey"))).toBe(false);
    expect(isNameTaken(error("23503", name))).toBe(false);
    expect(isNameTaken(undefined)).toBe(false);
  });
});
