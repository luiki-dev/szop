// What is tested: that a migration keeps the data already in the database.
//
// Cases:
// - a migration applied to existing data:
//   - OP-052: lists made before 0003 keep their rows and sort by category
//   - UNT-1: units made before 0007 get their steps and products their price
//     and unique name
//   - categories and units made before 0008 get names unique per parent and
//     per workspace, and items a null unit label
//   - a list made before 0009 reads as active, without order or template name
//   - LST-8.1: lists and templates made before 0012 get their workspace's
//     currency, and the old version can still add one
//   - categories and users made before 0013 get no icon and no currency, and
//     the old version can still add both

import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { testDatabaseName } from "../test/database.ts";
import { migratedDatabase } from "../test/migrations.ts";
import { runMigrations } from "./migrate.ts";

describe("a migration applied to existing data", () => {
  it("OP-052: lists made before 0003 keep their rows and sort by category", async () => {
    // A name of its own: resetDatabase empties it, and the worker number
    // keeps parallel files apart (testing.md, "Writing a database test").
    const db = await migratedDatabase(
      testDatabaseName(`m${String(process.env.VITEST_POOL_ID)}`),
      "0002_tough_ultron",
    );
    try {
      await db.execute(sql`
        INSERT INTO users (id, name, email)
        VALUES ('01900000-0000-7000-8000-000000000001', 'Guest', 'g@example.com')`);
      await db.execute(sql`
        INSERT INTO workspaces (id, user_id)
        VALUES ('01900000-0000-7000-8000-000000000002',
                '01900000-0000-7000-8000-000000000001')`);
      await db.execute(sql`
        INSERT INTO lists (workspace_id, id, name) VALUES
          ('01900000-0000-7000-8000-000000000002', '01900000-0000-7000-8000-000000000003', 'Groceries'),
          ('01900000-0000-7000-8000-000000000002', '01900000-0000-7000-8000-000000000004', 'Hardware')`);

      await runMigrations(db);

      const result = await db.execute(
        sql`SELECT name, sort_by_category AS s FROM lists ORDER BY name`,
      );
      expect(result.rows).toEqual([
        { name: "Groceries", s: true },
        { name: "Hardware", s: true },
      ]);
    } finally {
      await db.$client.end();
    }
  });

  it("UNT-1: units made before 0007 get their steps and products their price and unique name", async () => {
    const db = await migratedDatabase(
      testDatabaseName(`m${String(process.env.VITEST_POOL_ID)}`),
      "0006_aspiring_reptil",
    );
    const id = (n: number) =>
      `01900000-0000-7000-8000-${String(n).padStart(12, "0")}`;
    const [user1, user2, ws1, ws2] = [id(1), id(2), id(3), id(4)];
    const addProduct = (workspace: string, n: number, name: string) =>
      db.execute(sql`
        INSERT INTO products (workspace_id, id, name)
        VALUES (${workspace}, ${id(n)}, ${name})`);
    try {
      await db.execute(sql`
        INSERT INTO users (id, name, email) VALUES
          (${user1}, 'Guest', 'g1@example.com'),
          (${user2}, 'Guest', 'g2@example.com')`);
      await db.execute(sql`
        INSERT INTO workspaces (id, user_id)
        VALUES (${ws1}, ${user1}), (${ws2}, ${user2})`);
      const names = ["kg", "g", "l", "ml", "pcs", "pack", "box"];
      for (const [i, name] of names.entries()) {
        await db.execute(sql`
          INSERT INTO units (workspace_id, id, name)
          VALUES (${ws1}, ${id(10 + i)}, ${name})`);
      }
      await addProduct(ws1, 20, "Milk");
      await addProduct(ws1, 21, "Żurek");

      await runMigrations(db);

      const steps = await db.execute(
        sql`SELECT name, step FROM units ORDER BY id`,
      );
      expect(steps.rows).toEqual([
        { name: "kg", step: 500 },
        { name: "g", step: 100000 },
        { name: "l", step: 1000 },
        { name: "ml", step: 100000 },
        { name: "pcs", step: 1000 },
        { name: "pack", step: 1000 },
        { name: "box", step: 1000 },
      ]);
      const kept = await db.execute(
        sql`SELECT id, name, price FROM products ORDER BY id`,
      );
      expect(kept.rows).toEqual([
        { id: id(20), name: "Milk", price: null },
        { id: id(21), name: "Żurek", price: null },
      ]);

      const taken = {
        cause: { code: "23505", constraint: "products_workspace_id_name_key" },
      };
      await expect(addProduct(ws1, 22, "MILK")).rejects.toMatchObject(taken);
      await expect(addProduct(ws1, 23, "ŻUREK")).rejects.toMatchObject(taken);
      await addProduct(ws2, 24, "MILK");

      // The old version, running beside the new one, names no step.
      const old = await db.execute(sql`
        INSERT INTO units (workspace_id, id, name)
        VALUES (${ws2}, ${id(30)}, 'kg') RETURNING step`);
      expect(old.rows).toEqual([{ step: 1000 }]);
    } finally {
      await db.$client.end();
    }
  });

  it("categories and units made before 0008 get names unique per parent and per workspace, and items a null unit label", async () => {
    const db = await migratedDatabase(
      testDatabaseName(`m${String(process.env.VITEST_POOL_ID)}`),
      "0007_superb_echo",
    );
    const id = (n: number) =>
      `01900000-0000-7000-8000-${String(n).padStart(12, "0")}`;
    const [user, ws, list, dairy, bakery] = [id(1), id(2), id(3), id(4), id(5)];
    const addCategory = (n: number, parentId: string | null, name: string) =>
      db.execute(sql`
        INSERT INTO categories (workspace_id, id, parent_id, position, name)
        VALUES (${ws}, ${id(n)}, ${parentId}, 0, ${name})`);
    try {
      await db.execute(sql`
        INSERT INTO users (id, name, email)
        VALUES (${user}, 'Guest', 'g@example.com')`);
      await db.execute(
        sql`INSERT INTO workspaces (id, user_id) VALUES (${ws}, ${user})`,
      );
      await db.execute(sql`
        INSERT INTO lists (workspace_id, id, name) VALUES (${ws}, ${list}, 'Groceries')`);
      await addCategory(4, null, "Dairy & eggs");
      await addCategory(5, null, "Bakery");
      await addCategory(10, dairy, "Milk");
      await db.execute(sql`
        INSERT INTO units (workspace_id, id, name) VALUES (${ws}, ${id(20)}, 'kg')`);
      await db.execute(sql`
        INSERT INTO list_items (workspace_id, id, list_id, name, unit_id)
        VALUES (${ws}, ${id(30)}, ${list}, 'Apples', ${id(20)})`);

      await runMigrations(db);

      const categoryTaken = {
        cause: {
          code: "23505",
          constraint: "categories_workspace_id_parent_id_name_key",
        },
      };
      await expect(addCategory(11, dairy, "MILK")).rejects.toMatchObject(
        categoryTaken,
      );
      await addCategory(12, bakery, "MILK");
      await addCategory(13, null, "Milk");
      await expect(addCategory(14, null, "MILK")).rejects.toMatchObject(
        categoryTaken,
      );
      await expect(
        db.execute(sql`
          INSERT INTO units (workspace_id, id, name) VALUES (${ws}, ${id(21)}, 'KG')`),
      ).rejects.toMatchObject({
        cause: { code: "23505", constraint: "units_workspace_id_name_key" },
      });

      const items = await db.execute(
        sql`SELECT name, unit_id, unit_label FROM list_items`,
      );
      expect(items.rows).toEqual([
        { name: "Apples", unit_id: id(20), unit_label: null },
      ]);
    } finally {
      await db.$client.end();
    }
  });

  it("a list made before 0009 reads as active, without order or template name", async () => {
    const db = await migratedDatabase(
      testDatabaseName(`m${String(process.env.VITEST_POOL_ID)}`),
      "0008_nebulous_nebula",
    );
    const id = (n: number) =>
      `01900000-0000-7000-8000-${String(n).padStart(12, "0")}`;
    try {
      await db.execute(sql`
        INSERT INTO users (id, name, email)
        VALUES (${id(1)}, 'Guest', 'g@example.com')`);
      await db.execute(
        sql`INSERT INTO workspaces (id, user_id) VALUES (${id(2)}, ${id(1)})`,
      );
      await db.execute(sql`
        INSERT INTO lists (workspace_id, id, name) VALUES (${id(2)}, ${id(3)}, 'Groceries')`);

      await runMigrations(db);

      const result = await db.execute(sql`
        SELECT name, archived_at AS a, template_name AS t, category_order_id AS o
        FROM lists`);
      expect(result.rows).toEqual([
        { name: "Groceries", a: null, t: null, o: null },
      ]);
    } finally {
      await db.$client.end();
    }
  });

  it("LST-8.1: lists and templates made before 0012 get their workspace's currency, and the old version can still add one", async () => {
    const db = await migratedDatabase(
      testDatabaseName(`m${String(process.env.VITEST_POOL_ID)}`),
      "0011_daily_ezekiel_stane",
    );
    const id = (n: number) =>
      `01900000-0000-7000-8000-${String(n).padStart(12, "0")}`;
    const [zloty, euro] = [id(3), id(4)];
    try {
      await db.execute(sql`
        INSERT INTO users (id, name, email) VALUES
          (${id(1)}, 'Guest', 'g1@example.com'),
          (${id(2)}, 'Guest', 'g2@example.com')`);
      await db.execute(sql`
        INSERT INTO workspaces (id, user_id, currency)
        VALUES (${zloty}, ${id(1)}, 'PLN'), (${euro}, ${id(2)}, 'EUR')`);
      for (const [ws, n] of [
        [zloty, 10],
        [euro, 20],
      ] as const) {
        await db.execute(sql`
          INSERT INTO lists (workspace_id, id, name) VALUES (${ws}, ${id(n)}, 'L')`);
        await db.execute(sql`
          INSERT INTO templates (workspace_id, id, name) VALUES (${ws}, ${id(n)}, 'T')`);
      }

      await runMigrations(db);

      for (const table of ["lists", "templates"]) {
        const result = await db.execute(sql`
          SELECT workspace_id AS w, currency AS c
          FROM ${sql.identifier(table)} ORDER BY id`);
        expect(result.rows, table).toEqual([
          { w: zloty, c: "PLN" },
          { w: euro, c: "EUR" },
        ]);
        // The old version, running beside the new one, names no currency.
        await db.execute(sql`
          INSERT INTO ${sql.identifier(table)} (workspace_id, id, name)
          VALUES (${zloty}, ${id(30)}, 'Old')`);
      }
    } finally {
      await db.$client.end();
    }
  });

  it("CAT-5.2: categories and users made before 0013 get no icon and no currency, and the old version can still add both", async () => {
    const db = await migratedDatabase(
      testDatabaseName(`m${String(process.env.VITEST_POOL_ID)}`),
      "0012_young_cobalt_man",
    );
    const id = (n: number) =>
      `01900000-0000-7000-8000-${String(n).padStart(12, "0")}`;
    const addCategory = (n: number, name: string) =>
      db.execute(sql`
        INSERT INTO categories (workspace_id, id, position, name)
        VALUES (${id(2)}, ${id(n)}, 0, ${name})`);
    const addUser = (n: number) =>
      db.execute(sql`
        INSERT INTO users (id, name, email)
        VALUES (${id(n)}, 'Guest', ${`g${String(n)}@example.com`})`);
    try {
      await addUser(1);
      await db.execute(
        sql`INSERT INTO workspaces (id, user_id) VALUES (${id(2)}, ${id(1)})`,
      );
      await addCategory(3, "Bakery");

      await runMigrations(db);

      // The old version, running beside the new one, names neither column.
      await addUser(4);
      await addCategory(5, "Dairy");
      const icons = await db.execute(
        sql`SELECT name, icon FROM categories ORDER BY id`,
      );
      expect(icons.rows).toEqual([
        { name: "Bakery", icon: null },
        { name: "Dairy", icon: null },
      ]);
      const currencies = await db.execute(
        sql`SELECT currency FROM users ORDER BY id`,
      );
      expect(currencies.rows).toEqual([{ currency: null }, { currency: null }]);
    } finally {
      await db.$client.end();
    }
  });
});
