// What is tested: the parts of the item queries (repository.ts) that the routes
// do not show: errors, and a check left as it is.
//
// Cases:
// - isForeignKeyViolation:
//   - NFR-4.10: sees code 23503 on the error or on its cause, nothing else
// - the items repository:
//   - NFR-4.10: an error that is not a refused reference is thrown, not turned
//     into null
//   - NFR-4.10: so is one of a batch, not turned into a missing item
//   - LIM-1.8: a batch is inserted in the order of its IDs, so that two at once
//     cannot deadlock
//   - ITM-7.4: an update without `checked` leaves the check as it is
//   - an item is created with its unit label, or null without one

import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { ownWorkspace } from "../access/workspace.ts";
import { testCatalog } from "../test/catalog.ts";
import { useTestDatabase } from "../test/database.ts";
import { insertList } from "../lists/repository.ts";
import {
  insertItem,
  insertItems,
  isForeignKeyViolation,
  ItemNotFound,
  listItemsOf,
  updateItem,
} from "./repository.ts";

describe("isForeignKeyViolation", () => {
  it("NFR-4.10: sees code 23503 on the error or on its cause, nothing else", () => {
    expect(isForeignKeyViolation({ code: "23503" })).toBe(true);
    expect(
      isForeignKeyViolation(new Error("x", { cause: { code: "23503" } })),
    ).toBe(true);
    expect(isForeignKeyViolation({ code: "23505" })).toBe(false);
    expect(isForeignKeyViolation(new Error("x"))).toBe(false);
    expect(isForeignKeyViolation(null)).toBe(false);
  });
});

describe("the items repository", () => {
  const database = useTestDatabase();

  async function setup() {
    const user = { id: "00000000-0000-4000-8000-000000000001" };
    await database.db.execute(
      sql`INSERT INTO users (id, name, email, email_verified) VALUES (${user.id}, 'g', 'g@x.test', false)`,
    );
    const context = await ownWorkspace(database.db, user, testCatalog);
    const listId = "00000000-0000-4000-8000-000000000002";
    await insertList(database.db, context, { id: listId, name: "A" });
    return { context, listId };
  }
  const itemId = "00000000-0000-4000-8000-000000000003";
  const checkedAt = "2026-01-02T03:04:05.000Z";
  // A value the database refuses with an error that is not a reference's.
  const tooBig = 3_000_000_000;

  it("NFR-4.10: an error that is not a refused reference is thrown, not turned into null", async () => {
    const { context, listId } = await setup();

    await expect(
      insertItem(database.db, context, listId, {
        id: itemId,
        name: "A",
        quantity: tooBig,
      }),
    ).rejects.toThrow();
    await insertItem(database.db, context, listId, { id: itemId, name: "A" });
    await expect(
      updateItem(database.db, context, listId, itemId, { quantity: tooBig }),
    ).rejects.toThrow();
  });

  it("NFR-4.10: an error of a batch that is not a refused reference is not turned into a missing item", async () => {
    const { context, listId } = await setup();

    const error: unknown = await insertItems(database.db, context, listId, [
      { id: itemId, name: "A", quantity: tooBig },
    ]).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(ItemNotFound);
  });

  it("LIM-1.8: a batch is inserted in the order of its IDs, so that two at once cannot deadlock", async () => {
    const { context, listId } = await setup();
    const ids = ["b", "c", "a"].map(
      (end) => `00000000-0000-4000-8000-00000000000${end}`,
    );

    await insertItems(
      database.db,
      context,
      listId,
      ids.map((id) => ({ id, name: id })),
    );

    // The rows' place in the table is the order they were inserted in.
    const { rows } = await database.db.execute(
      sql`SELECT id FROM list_items ORDER BY ctid`,
    );
    expect(rows.map((row) => row.id)).toEqual(ids.toSorted());
  });

  it("ITM-7.4: an update without `checked` leaves the check as it is", async () => {
    const { context, listId } = await setup();
    await insertItem(database.db, context, listId, {
      id: itemId,
      name: "A",
      checkedAt,
    });

    await updateItem(database.db, context, listId, itemId, { name: "B" });

    const [item] = await listItemsOf(database.db, context, listId);
    expect(item).toMatchObject({ name: "B", checkedAt });
  });

  it("an item is created with its unit label, or null without one", async () => {
    const { context, listId } = await setup();
    await insertItem(database.db, context, listId, {
      id: itemId,
      name: "A",
      unitLabel: "pack",
    });
    await insertItem(database.db, context, listId, {
      id: "00000000-0000-4000-8000-000000000004",
      name: "B",
    });

    const items = await listItemsOf(database.db, context, listId);
    expect(items.map((item) => item.unitLabel)).toEqual(["pack", null]);
  });
});
