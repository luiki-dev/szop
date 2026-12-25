// What is tested: the rules that the database itself enforces (schema.ts):
// keys, references, deletions and limits.
//
// Cases:
// - the schema:
//   - gives every table created_at and updated_at as timestamptz NOT NULL
//   - makes lists_pkey cover (workspace_id, id) in that order
//   - allows one workspace per user
//   - deletes a user's workspace and lists with the user
//   - defaults workspaces.id and users.id to uuidv7()
//   - gives every workspace-owned table a NOT NULL workspace_id that references
//     workspaces and starts its key (the saved positions' key has no id)
//   - keeps every reference to a workspace-owned table inside the workspace
//   - the catalog tables:
//     - refuses a reference to a row of another workspace
//     - cascades and nulls on delete as intended
//     - refuses an empty or long name and a negative position
//     - refuses a step or a price outside its range
//     - ACC-5.2: refuses a currency that is not three capital letters
//   - list_items:
//     - ITM-7: list_items_pkey covers (workspace_id, id)
//     - deletes a list's items with the list
//     - deleting a category or unit clears only that column of its items
//     - LIM-2.1: the database refuses a name of 101 characters and a note of
//       501
//     - refuses an empty unit label and one of 101 characters
//     - ITM-1.2: refuses a quantity or price outside its range
//     - NFR-4.10: an item cannot point at another workspace's list, category or
//       unit
//   - templates and saved orders:
//     - keeps template names unique regardless of case, beside a list of the
//       same name
//     - deletes a template's items with the template
//     - deleting a saved order clears only category_order_id on lists and
//       templates
//     - deleting a category clears its template items' category and removes
//       its saved positions
//     - deleting a unit clears its template items' unit

import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { useTestDatabase } from "../test/database.ts";

describe("the schema", () => {
  const database = useTestDatabase();

  async function rows(query: ReturnType<typeof sql>) {
    return (await database.db.execute(query)).rows;
  }

  it("gives every table created_at and updated_at as timestamptz NOT NULL", async () => {
    const tables = await rows(
      sql`SELECT tablename AS t FROM pg_tables WHERE schemaname = 'public'`,
    );
    expect(tables.map((r) => r.t).sort()).toEqual([
      "accounts",
      "categories",
      "category_order_positions",
      "category_orders",
      "list_items",
      "lists",
      "products",
      "sessions",
      "template_items",
      "templates",
      "units",
      "users",
      "verifications",
      "workspaces",
    ]);
    const columns = await rows(sql`
      SELECT table_name AS t, column_name AS c, data_type AS d, is_nullable AS n
      FROM information_schema.columns
      WHERE table_schema = 'public' AND column_name IN ('created_at', 'updated_at')`);
    expect(columns).toHaveLength(tables.length * 2);
    for (const column of columns) {
      expect(column).toMatchObject({
        d: "timestamp with time zone",
        n: "NO",
      });
    }
  });

  it("makes lists_pkey cover (workspace_id, id) in that order", async () => {
    const result = await rows(sql`
      SELECT a.attname AS c
      FROM pg_constraint k
      CROSS JOIN LATERAL unnest(k.conkey) WITH ORDINALITY AS u(attnum, ord)
      JOIN pg_attribute a ON a.attrelid = k.conrelid AND a.attnum = u.attnum
      WHERE k.conname = 'lists_pkey'
      ORDER BY u.ord`);
    expect(result.map((r) => r.c)).toEqual(["workspace_id", "id"]);
  });

  it("allows one workspace per user", async () => {
    const result = await rows(sql`
      SELECT contype AS t FROM pg_constraint
      WHERE conname = 'workspaces_user_id_key'`);
    expect(result).toEqual([{ t: "u" }]);
  });

  it("deletes a user's workspace and lists with the user", async () => {
    const { db } = database;
    await db.execute(sql`
      INSERT INTO users (id, name, email) VALUES
        ('01900000-0000-7000-8000-000000000001', 'Guest', 'g@example.com')`);
    await db.execute(sql`
      INSERT INTO workspaces (id, user_id) VALUES
        ('01900000-0000-7000-8000-000000000002',
         '01900000-0000-7000-8000-000000000001')`);
    await db.execute(sql`
      INSERT INTO lists (workspace_id, id, name) VALUES
        ('01900000-0000-7000-8000-000000000002',
         '01900000-0000-7000-8000-000000000003', 'Groceries')`);

    await db.execute(sql`DELETE FROM users`);

    expect(await rows(sql`SELECT 1 FROM workspaces`)).toEqual([]);
    expect(await rows(sql`SELECT 1 FROM lists`)).toEqual([]);
  });

  it("defaults workspaces.id and users.id to uuidv7()", async () => {
    const result = await rows(sql`
      SELECT table_name AS t, column_default AS d
      FROM information_schema.columns
      WHERE table_schema = 'public' AND column_name = 'id'
        AND table_name IN ('users', 'workspaces')
      ORDER BY table_name`);
    expect(result).toEqual([
      { t: "users", d: "uuidv7()" },
      { t: "workspaces", d: "uuidv7()" },
    ]);
  });

  it("gives every workspace-owned table a NOT NULL workspace_id that references workspaces and starts its key", async () => {
    const owned = await rows(sql`
      SELECT c.table_name AS t, c.is_nullable AS n
      FROM information_schema.columns c
      WHERE c.table_schema = 'public' AND c.column_name = 'workspace_id'`);
    expect(owned.length).toBeGreaterThan(0);
    for (const { t, n } of owned as { t: string; n: string }[]) {
      expect(n, t + ".workspace_id").toBe("NO");
      const fk = await rows(sql`
        SELECT 1 FROM pg_constraint k
        WHERE k.contype = 'f' AND k.conrelid = ${`public.${t}`}::regclass
          AND k.confrelid = 'public.workspaces'::regclass
          AND (SELECT a.attname FROM pg_attribute a
               WHERE a.attrelid = k.conrelid AND a.attnum = k.conkey[1]) = 'workspace_id'
          AND array_length(k.conkey, 1) = 1`);
      expect(fk, t + " fk to workspaces").toHaveLength(1);
      const keys = await rows(sql`
        SELECT (SELECT string_agg(a.attname, ',' ORDER BY u.ord)
                FROM unnest(k.conkey) WITH ORDINALITY AS u(attnum, ord)
                JOIN pg_attribute a ON a.attrelid = k.conrelid AND a.attnum = u.attnum
               ) AS cols
        FROM pg_constraint k
        WHERE k.contype IN ('p', 'u') AND k.conrelid = ${`public.${t}`}::regclass`);
      // A saved position has no ID of its own: its order and category are it.
      const key =
        t === "category_order_positions"
          ? "workspace_id,order_id,category_id"
          : "workspace_id,id";
      expect(
        keys.some((r) => r.cols === key),
        t + " key (" + key + ")",
      ).toBe(true);
    }
    const others = await rows(sql`
      SELECT tablename AS t FROM pg_tables
      WHERE schemaname = 'public' AND tablename NOT IN (
        SELECT table_name FROM information_schema.columns
        WHERE table_schema = 'public' AND column_name = 'workspace_id')
      ORDER BY 1`);
    expect(others.map((r) => r.t)).toEqual([
      "accounts",
      "sessions",
      "users",
      "verifications",
      "workspaces",
    ]);
  });

  it("keeps every reference to a workspace-owned table inside the workspace", async () => {
    const result = await rows(sql`
      SELECT k.conname AS name
      FROM pg_constraint k
      WHERE k.contype = 'f'
        AND EXISTS (SELECT 1 FROM pg_attribute t
                    WHERE t.attrelid = k.confrelid AND t.attname = 'workspace_id')
        AND NOT EXISTS (
          SELECT 1 FROM generate_series(1, array_length(k.conkey, 1)) AS i
          WHERE k.conkey[i] = (SELECT a.attnum FROM pg_attribute a
                WHERE a.attrelid = k.conrelid AND a.attname = 'workspace_id')
            AND k.confkey[i] = (SELECT a.attnum FROM pg_attribute a
                WHERE a.attrelid = k.confrelid AND a.attname = 'workspace_id'))`);
    expect(result).toEqual([]);
  });

  describe("the catalog tables", () => {
    const user = (n: number) =>
      "01900000-0000-7000-8000-00000000010" + String(n);
    const ws = (n: number) => "01900000-0000-7000-8000-00000000020" + String(n);
    const row = (n: number) =>
      "01900000-0000-7000-8000-00000000030" + String(n);

    async function twoWorkspaces() {
      const { db } = database;
      for (const n of [1, 2] as const) {
        await db.execute(sql`
          INSERT INTO users (id, name, email)
          VALUES (${user(n)}, 'U', ${"u" + String(n) + "@example.com"})`);
        await db.execute(sql`
          INSERT INTO workspaces (id, user_id) VALUES (${ws(n)}, ${user(n)})`);
      }
    }

    async function code(query: ReturnType<typeof sql>) {
      try {
        await database.db.execute(query);
      } catch (error) {
        const cause = (error as { cause?: { code?: string } }).cause;
        return cause?.code ?? (error as { code?: string }).code;
      }
      return undefined;
    }

    it("refuses a reference to a row of another workspace", async () => {
      const { db } = database;
      await twoWorkspaces();
      await db.execute(sql`
        INSERT INTO categories (workspace_id, id, position, name) VALUES (${ws(2)}, ${row(1)}, 0, 'B')`);
      await db.execute(sql`
        INSERT INTO units (workspace_id, id, name) VALUES (${ws(2)}, ${row(2)}, 'kg')`);
      expect(
        await code(sql`INSERT INTO products (workspace_id, id, name, category_id)
          VALUES (${ws(1)}, ${row(3)}, 'P', ${row(1)})`),
      ).toBe("23503");
      expect(
        await code(sql`INSERT INTO products (workspace_id, id, name, unit_id)
          VALUES (${ws(1)}, ${row(3)}, 'P', ${row(2)})`),
      ).toBe("23503");
      expect(
        await code(sql`INSERT INTO categories (workspace_id, id, parent_id, position, name)
          VALUES (${ws(1)}, ${row(4)}, ${row(1)}, 0, 'C')`),
      ).toBe("23503");
    });

    it("cascades and nulls on delete as intended", async () => {
      const { db } = database;
      await twoWorkspaces();
      await db.execute(sql`
        INSERT INTO categories (workspace_id, id, parent_id, position, name) VALUES
          (${ws(1)}, ${row(1)}, NULL, 0, 'Parent'),
          (${ws(1)}, ${row(2)}, ${row(1)}, 0, 'Child')`);
      await db.execute(sql`
        INSERT INTO units (workspace_id, id, name) VALUES (${ws(1)}, ${row(3)}, 'kg')`);
      await db.execute(sql`
        INSERT INTO products (workspace_id, id, name, category_id, unit_id)
        VALUES (${ws(1)}, ${row(4)}, 'P', ${row(1)}, ${row(3)})`);

      await db.execute(sql`DELETE FROM categories WHERE id = ${row(1)}`);
      expect(await rows(sql`SELECT 1 FROM categories`)).toEqual([]);
      expect(
        await rows(
          sql`SELECT workspace_id AS w, category_id AS c FROM products`,
        ),
      ).toEqual([{ w: ws(1), c: null }]);

      await db.execute(sql`DELETE FROM units`);
      expect(await rows(sql`SELECT unit_id AS u FROM products`)).toEqual([
        { u: null },
      ]);

      await db.execute(sql`
        INSERT INTO units (workspace_id, id, name) VALUES (${ws(1)}, ${row(5)}, 'l')`);
      await db.execute(sql`DELETE FROM workspaces`);
      for (const t of ["units", "categories", "products"]) {
        expect(await rows(sql`SELECT 1 FROM ${sql.identifier(t)}`)).toEqual([]);
      }
    });

    it("refuses an empty or long name and a negative position", async () => {
      await twoWorkspaces();
      for (const name of ["", "x".repeat(101)]) {
        expect(
          await code(sql`INSERT INTO units (workspace_id, id, name)
            VALUES (${ws(1)}, ${row(1)}, ${name})`),
        ).toBe("23514");
        expect(
          await code(sql`INSERT INTO categories (workspace_id, id, position, name)
            VALUES (${ws(1)}, ${row(1)}, 0, ${name})`),
        ).toBe("23514");
        expect(
          await code(sql`INSERT INTO products (workspace_id, id, name)
            VALUES (${ws(1)}, ${row(1)}, ${name})`),
        ).toBe("23514");
      }
      expect(
        await code(sql`INSERT INTO categories (workspace_id, id, position, name)
          VALUES (${ws(1)}, ${row(1)}, -1, 'C')`),
      ).toBe("23514");
    });

    it("refuses a step or a price outside its range", async () => {
      await twoWorkspaces();
      const unit = (step: number) =>
        code(sql`INSERT INTO units (workspace_id, id, name, step)
          VALUES (${ws(1)}, gen_random_uuid(), ${"box" + String(step)}, ${step})`);
      const product = (name: string, price: number) =>
        code(sql`INSERT INTO products (workspace_id, id, name, price)
          VALUES (${ws(1)}, gen_random_uuid(), ${name}, ${price})`);
      expect(await unit(0)).toBe("23514");
      expect(await unit(9999001)).toBe("23514");
      expect(await unit(1)).toBeUndefined();
      expect(await unit(9999000)).toBeUndefined();
      expect(await product("Below", -1)).toBe("23514");
      expect(await product("Above", 10000000)).toBe("23514");
      expect(await product("Free", 0)).toBeUndefined();
      expect(await product("Dear", 9999999)).toBeUndefined();
    });

    it("ACC-5.2: refuses a currency that is not three capital letters", async () => {
      await twoWorkspaces();
      const set = (currency: string) =>
        code(
          sql`UPDATE workspaces SET currency = ${currency} WHERE id = ${ws(1)}`,
        );
      expect(await set("pln")).toBe("23514");
      expect(await set("PLN")).toBeUndefined();
    });
  });

  describe("list_items", () => {
    const user = "01900000-0000-7000-8000-000000000101";
    const ws = (n: number) => "01900000-0000-7000-8000-00000000020" + String(n);
    const id = (n: number) =>
      "01900000-0000-7000-8000-0000000004" + String(n).padStart(2, "0");
    const [list, cat, unit, item] = [1, 2, 3, 4].map(id) as [
      string,
      string,
      string,
      string,
    ];

    async function code(query: ReturnType<typeof sql>) {
      try {
        await database.db.execute(query);
      } catch (error) {
        const cause = (error as { cause?: { code?: string } }).cause;
        return cause?.code ?? (error as { code?: string }).code;
      }
      return undefined;
    }

    // Workspace 1 with a list, a category and a unit; workspace 2 with the same.
    async function workspaces() {
      const { db } = database;
      for (const n of [1, 2]) {
        await db.execute(sql`
          INSERT INTO users (id, name, email)
          VALUES (${user.slice(0, -1) + String(n)}, 'U', ${"u" + String(n) + "@example.com"})`);
        await db.execute(sql`
          INSERT INTO workspaces (id, user_id) VALUES (${ws(n)}, ${user.slice(0, -1) + String(n)})`);
        await db.execute(sql`
          INSERT INTO lists (workspace_id, id, name) VALUES (${ws(n)}, ${list}, 'L')`);
        await db.execute(sql`
          INSERT INTO categories (workspace_id, id, position, name) VALUES (${ws(n)}, ${cat}, 0, 'C')`);
        await db.execute(sql`
          INSERT INTO units (workspace_id, id, name) VALUES (${ws(n)}, ${unit}, 'kg')`);
      }
    }

    it("ITM-7: list_items_pkey covers (workspace_id, id)", async () => {
      const result = await rows(sql`
        SELECT a.attname AS c
        FROM pg_constraint k
        CROSS JOIN LATERAL unnest(k.conkey) WITH ORDINALITY AS u(attnum, ord)
        JOIN pg_attribute a ON a.attrelid = k.conrelid AND a.attnum = u.attnum
        WHERE k.conname = 'list_items_pkey'
        ORDER BY u.ord`);
      expect(result.map((r) => r.c)).toEqual(["workspace_id", "id"]);
    });

    it("deletes a list's items with the list", async () => {
      await workspaces();
      await database.db.execute(sql`
        INSERT INTO list_items (workspace_id, id, list_id, name)
        VALUES (${ws(1)}, ${item}, ${list}, 'Milk')`);

      await database.db.execute(
        sql`DELETE FROM lists WHERE workspace_id = ${ws(1)}`,
      );

      expect(await rows(sql`SELECT 1 FROM list_items`)).toEqual([]);
    });

    it("deleting a category or unit clears only that column of its items", async () => {
      await workspaces();
      const { db } = database;
      await db.execute(sql`
        INSERT INTO list_items (workspace_id, id, list_id, name, category_id, unit_id)
        VALUES (${ws(1)}, ${item}, ${list}, 'Milk', ${cat}, ${unit})`);

      await db.execute(
        sql`DELETE FROM categories WHERE workspace_id = ${ws(1)}`,
      );
      expect(
        await rows(
          sql`SELECT workspace_id AS w, category_id AS c, unit_id AS u FROM list_items`,
        ),
      ).toEqual([{ w: ws(1), c: null, u: unit }]);

      await db.execute(sql`DELETE FROM units WHERE workspace_id = ${ws(1)}`);
      expect(
        await rows(sql`SELECT workspace_id AS w, unit_id AS u FROM list_items`),
      ).toEqual([{ w: ws(1), u: null }]);
    });

    it("LIM-2.1: the database refuses a name of 101 characters and a note of 501", async () => {
      await workspaces();
      expect(
        await code(sql`INSERT INTO list_items (workspace_id, id, list_id, name)
          VALUES (${ws(1)}, ${item}, ${list}, ${"x".repeat(101)})`),
      ).toBe("23514");
      expect(
        await code(sql`INSERT INTO list_items (workspace_id, id, list_id, name, note)
          VALUES (${ws(1)}, ${item}, ${list}, 'Milk', ${"x".repeat(501)})`),
      ).toBe("23514");
      expect(
        await code(sql`INSERT INTO list_items (workspace_id, id, list_id, name, note)
          VALUES (${ws(1)}, ${item}, ${list}, ${"x".repeat(100)}, ${"x".repeat(500)})`),
      ).toBeUndefined();
    });

    it("refuses an empty unit label and one of 101 characters", async () => {
      await workspaces();
      const insert = (label: string) =>
        code(sql`INSERT INTO list_items (workspace_id, id, list_id, name, unit_label)
          VALUES (${ws(1)}, ${item}, ${list}, 'Milk', ${label})`);
      expect(await insert("")).toBe("23514");
      expect(await insert("x".repeat(101))).toBe("23514");
      expect(await insert("x".repeat(100))).toBeUndefined();
    });

    it("ITM-1.2: refuses a quantity or price outside its range", async () => {
      await workspaces();
      const insert = (quantity: number, price: number) =>
        code(sql`INSERT INTO list_items (workspace_id, id, list_id, name, quantity, price)
          VALUES (${ws(1)}, ${item}, ${list}, 'Milk', ${quantity}, ${price})`);
      expect(await insert(0, 0)).toBe("23514");
      expect(await insert(9999001, 0)).toBe("23514");
      expect(await insert(1, -1)).toBe("23514");
      expect(await insert(1, 10000000)).toBe("23514");
      expect(await insert(9999000, 9999999)).toBeUndefined();
    });

    it("NFR-4.10: an item cannot point at another workspace's list, category or unit", async () => {
      await workspaces();
      // Workspace 2's rows have the same IDs, so use IDs only workspace 2 has.
      const { db } = database;
      const [list2, cat2, unit2] = [5, 6, 7].map(id) as [
        string,
        string,
        string,
      ];
      await db.execute(
        sql`INSERT INTO lists (workspace_id, id, name) VALUES (${ws(2)}, ${list2}, 'L')`,
      );
      await db.execute(
        sql`INSERT INTO categories (workspace_id, id, position, name) VALUES (${ws(2)}, ${cat2}, 0, 'C2')`,
      );
      await db.execute(
        sql`INSERT INTO units (workspace_id, id, name) VALUES (${ws(2)}, ${unit2}, 'g')`,
      );
      expect(
        await code(sql`INSERT INTO list_items (workspace_id, id, list_id, name)
          VALUES (${ws(1)}, ${item}, ${list2}, 'Milk')`),
      ).toBe("23503");
      expect(
        await code(sql`INSERT INTO list_items (workspace_id, id, list_id, name, category_id)
          VALUES (${ws(1)}, ${item}, ${list}, 'Milk', ${cat2})`),
      ).toBe("23503");
      expect(
        await code(sql`INSERT INTO list_items (workspace_id, id, list_id, name, unit_id)
          VALUES (${ws(1)}, ${item}, ${list}, 'Milk', ${unit2})`),
      ).toBe("23503");
    });
  });

  describe("templates and saved orders", () => {
    const user = "01900000-0000-7000-8000-000000000101";
    const ws = "01900000-0000-7000-8000-000000000201";
    const id = (n: number) =>
      "01900000-0000-7000-8000-0000000005" + String(n).padStart(2, "0");
    const [list, template, order, cat, item] = [1, 2, 3, 4, 5].map(id) as [
      string,
      string,
      string,
      string,
      string,
    ];

    async function workspace() {
      const { db } = database;
      await db.execute(sql`
        INSERT INTO users (id, name, email) VALUES (${user}, 'U', 'u@example.com')`);
      await db.execute(
        sql`INSERT INTO workspaces (id, user_id) VALUES (${ws}, ${user})`,
      );
      await db.execute(sql`
        INSERT INTO categories (workspace_id, id, position, name) VALUES (${ws}, ${cat}, 0, 'C')`);
      await db.execute(sql`
        INSERT INTO category_orders (workspace_id, id, name) VALUES (${ws}, ${order}, 'Lidl')`);
      await db.execute(sql`
        INSERT INTO lists (workspace_id, id, name, category_order_id)
        VALUES (${ws}, ${list}, 'Weekly', ${order})`);
      await db.execute(sql`
        INSERT INTO templates (workspace_id, id, name, category_order_id)
        VALUES (${ws}, ${template}, 'Weekly', ${order})`);
    }

    it("keeps template names unique regardless of case, beside a list of the same name", async () => {
      await workspace();
      await expect(
        database.db.execute(sql`
          INSERT INTO templates (workspace_id, id, name) VALUES (${ws}, ${id(6)}, 'WEEKLY')`),
      ).rejects.toMatchObject({
        cause: { code: "23505", constraint: "templates_workspace_id_name_key" },
      });
      await expect(
        database.db.execute(sql`
          INSERT INTO category_orders (workspace_id, id, name) VALUES (${ws}, ${id(7)}, 'LIDL')`),
      ).rejects.toMatchObject({
        cause: {
          code: "23505",
          constraint: "category_orders_workspace_id_name_key",
        },
      });
    });

    it("deletes a template's items with the template", async () => {
      await workspace();
      await database.db.execute(sql`
        INSERT INTO template_items (workspace_id, id, template_id, name)
        VALUES (${ws}, ${item}, ${template}, 'Milk')`);

      await database.db.execute(sql`DELETE FROM templates`);

      expect(await rows(sql`SELECT 1 FROM template_items`)).toEqual([]);
    });

    it("deleting a saved order clears only category_order_id on lists and templates", async () => {
      await workspace();

      await database.db.execute(sql`DELETE FROM category_orders`);

      for (const t of ["lists", "templates"]) {
        expect(
          await rows(
            sql`SELECT workspace_id AS w, id, category_order_id AS o FROM ${sql.identifier(t)}`,
          ),
        ).toEqual([{ w: ws, id: t === "lists" ? list : template, o: null }]);
      }
    });

    it("deleting a category clears its template items' category and removes its saved positions", async () => {
      await workspace();
      const { db } = database;
      await db.execute(sql`
        INSERT INTO template_items (workspace_id, id, template_id, name, category_id)
        VALUES (${ws}, ${item}, ${template}, 'Milk', ${cat})`);
      await db.execute(sql`
        INSERT INTO category_order_positions (workspace_id, order_id, category_id, position)
        VALUES (${ws}, ${order}, ${cat}, 0)`);

      await db.execute(sql`DELETE FROM categories`);

      expect(
        await rows(
          sql`SELECT workspace_id AS w, template_id AS t, category_id AS c FROM template_items`,
        ),
      ).toEqual([{ w: ws, t: template, c: null }]);
      expect(await rows(sql`SELECT 1 FROM category_order_positions`)).toEqual(
        [],
      );
      expect(await rows(sql`SELECT 1 FROM category_orders`)).toHaveLength(1);
    });

    it("deleting a unit clears its template items' unit", async () => {
      await workspace();
      const { db } = database;
      const unit = id(8);
      await db.execute(sql`
        INSERT INTO units (workspace_id, id, name) VALUES (${ws}, ${unit}, 'kg')`);
      await db.execute(sql`
        INSERT INTO template_items (workspace_id, id, template_id, name, unit_id)
        VALUES (${ws}, ${item}, ${template}, 'Milk', ${unit})`);

      await db.execute(sql`DELETE FROM units`);

      expect(
        await rows(
          sql`SELECT workspace_id AS w, unit_id AS u FROM template_items`,
        ),
      ).toEqual([{ w: ws, u: null }]);
    });
  });
});
