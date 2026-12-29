// What is tested: the parts of the list queries (repository.ts) that the routes
// do not show.
//
// Cases:
// - the lists repository:
//   - takes the workspace context, not a bare workspace ID
//   - LST-1.3: deleteList says whether it deleted a row
//   - LST-1.8: a failure after deleteLists in a transaction leaves every list
//   - LST-1.2: updateList writes only when a field it was given changes
//   - listLists and findList give each list's item and checked counts
//   - LST-3.1, LST-3.2: updateList's archived flag archives, keeps the date of
//     an archived list, unarchives, and writes nothing when nothing changes
//   - updateList and setListsCategoryOrder answer null or "not_found" only for
//     an unknown order and throw any other error
//   - LST-3.1: a list archived while setListsCategoryOrder runs is refused
//   - CAT-4.3: an order deleted while setListsCategoryOrder runs is not_found

import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { ownWorkspace } from "../access/workspace.ts";
import { listItems } from "../db/schema.ts";
import { testCatalog } from "../test/catalog.ts";
import { useTestDatabase } from "../test/database.ts";
import {
  deleteList,
  deleteLists,
  findList,
  insertList,
  listLists,
  setListsCategoryOrder,
  updateList,
} from "./repository.ts";

describe("the lists repository", () => {
  const database = useTestDatabase();

  it("takes the workspace context, not a bare workspace ID", async () => {
    const user = { id: "00000000-0000-4000-8000-000000000001" };
    await database.db.execute(
      sql`INSERT INTO users (id, name, email, email_verified) VALUES (${user.id}, 'g', 'g@x.test', false)`,
    );
    const context = await ownWorkspace(database.db, user, testCatalog);
    const id = "00000000-0000-4000-8000-000000000002";
    const { list } = await insertList(database.db, context, { id, name: "A" });

    expect(await listLists(database.db, context)).toEqual([list]);
    // Never called: only the type is checked.
    const typeOnly = () =>
      // @ts-expect-error a workspace ID alone is no longer accepted
      listLists(database.db, context.workspaceId);
    expect(typeOnly).toBeTypeOf("function");
  });

  it("LST-1.3: deleteList says whether it deleted a row", async () => {
    const user = { id: "00000000-0000-4000-8000-000000000001" };
    await database.db.execute(
      sql`INSERT INTO users (id, name, email, email_verified) VALUES (${user.id}, 'g', 'g@x.test', false)`,
    );
    const context = await ownWorkspace(database.db, user, testCatalog);
    const id = "00000000-0000-4000-8000-000000000002";
    await insertList(database.db, context, { id, name: "A" });

    expect(await deleteList(database.db, { ...context, listId: id })).toBe(
      true,
    );
    expect(await deleteList(database.db, { ...context, listId: id })).toBe(
      false,
    );
  });

  it("LST-1.8: a failure after deleteLists in a transaction leaves every list", async () => {
    const user = { id: "00000000-0000-4000-8000-000000000001" };
    await database.db.execute(
      sql`INSERT INTO users (id, name, email, email_verified) VALUES (${user.id}, 'g', 'g@x.test', false)`,
    );
    const context = await ownWorkspace(database.db, user, testCatalog);
    const ids = [
      "00000000-0000-4000-8000-000000000002",
      "00000000-0000-4000-8000-000000000003",
    ];
    for (const id of ids)
      await insertList(database.db, context, { id, name: "A" });

    await expect(
      database.db.transaction(async (tx) => {
        await deleteLists(tx, context, ids);
        expect(await listLists(tx, context)).toEqual([]);
        throw new Error("forced");
      }),
    ).rejects.toThrow("forced");

    expect(await listLists(database.db, context)).toHaveLength(2);
  });

  it("LST-1.2: updateList writes only when a field it was given changes", async () => {
    const user = { id: "00000000-0000-4000-8000-000000000001" };
    await database.db.execute(
      sql`INSERT INTO users (id, name, email, email_verified) VALUES (${user.id}, 'g', 'g@x.test', false)`,
    );
    const context = await ownWorkspace(database.db, user, testCatalog);
    const id = "00000000-0000-4000-8000-000000000002";
    await insertList(database.db, context, { id, name: "A" });
    const updatedAt = async () =>
      (
        await database.db.execute<{ u: string }>(
          sql`SELECT extract(epoch FROM updated_at)::text AS u FROM lists`,
        )
      ).rows[0]?.u;
    const start = await updatedAt();

    // The same values change nothing, whichever field is given.
    await updateList(database.db, { ...context, listId: id }, { name: "A" });
    await updateList(
      database.db,
      { ...context, listId: id },
      { sortByCategory: true },
    );
    expect(await updatedAt()).toBe(start);

    // A new value in one field writes, though the other is not given.
    const sorted = await updateList(
      database.db,
      { ...context, listId: id },
      {
        sortByCategory: false,
      },
    );
    expect(sorted?.sortByCategory).toBe(false);
    const afterSort = await updatedAt();
    expect(Number(afterSort)).toBeGreaterThan(Number(start));
    await updateList(database.db, { ...context, listId: id }, { name: "B" });
    expect(Number(await updatedAt())).toBeGreaterThan(Number(afterSort));
  });

  it("listLists and findList give each list's item and checked counts", async () => {
    const user = { id: "00000000-0000-4000-8000-000000000001" };
    await database.db.execute(
      sql`INSERT INTO users (id, name, email, email_verified) VALUES (${user.id}, 'g', 'g@x.test', false)`,
    );
    const context = await ownWorkspace(database.db, user, testCatalog);
    const [full, empty] = [
      "00000000-0000-4000-8000-000000000002",
      "00000000-0000-4000-8000-000000000003",
    ] as const;
    await insertList(database.db, context, { id: full, name: "A" });
    await insertList(database.db, context, { id: empty, name: "B" });
    await database.db.insert(listItems).values(
      ["Milk", "Eggs", "Bread"].map((name, i) => ({
        workspaceId: context.workspaceId,
        id: "00000000-0000-4000-8000-00000000001" + String(i),
        listId: full,
        name,
        checkedAt: i === 0 ? new Date() : null,
      })),
    );

    const counts = (await listLists(database.db, context)).map((l) => [
      l.id,
      l.itemCount,
      l.checkedCount,
    ]);
    expect(counts).toEqual(
      expect.arrayContaining([
        [full, 3, 1],
        [empty, 0, 0],
      ]),
    );
    expect(
      await findList(database.db, { ...context, listId: full }),
    ).toMatchObject({
      itemCount: 3,
      checkedCount: 1,
      archivedAt: null,
      templateName: null,
      categoryOrderId: null,
    });
  });

  async function oneList() {
    const user = { id: "00000000-0000-4000-8000-000000000001" };
    await database.db.execute(
      sql`INSERT INTO users (id, name, email, email_verified) VALUES (${user.id}, 'g', 'g@x.test', false)`,
    );
    const context = await ownWorkspace(database.db, user, testCatalog);
    const id = "00000000-0000-4000-8000-000000000002";
    await insertList(database.db, context, { id, name: "A" });
    return { context, id };
  }

  it("LST-3.1, LST-3.2: updateList's archived flag archives, keeps the date of an archived list, unarchives, and writes nothing when nothing changes", async () => {
    const { context, id } = await oneList();
    const stamp = async () =>
      (
        await database.db.execute<{ u: string; a: string | null }>(
          sql`SELECT extract(epoch FROM updated_at)::text AS u, archived_at::text AS a FROM lists`,
        )
      ).rows[0];
    const start = await stamp();

    // Unarchiving a list that is not archived changes nothing.
    await updateList(
      database.db,
      { ...context, listId: id },
      { archived: false },
    );
    expect(await stamp()).toEqual(start);

    const archived = await updateList(
      database.db,
      { ...context, listId: id },
      {
        archived: true,
      },
    );
    expect(archived?.archivedAt).not.toBeNull();
    const first = await stamp();
    expect(Number(first?.u)).toBeGreaterThan(Number(start?.u));

    // Archiving again, and the same name, change nothing: the date stays.
    await updateList(
      database.db,
      { ...context, listId: id },
      { archived: true },
    );
    await updateList(database.db, { ...context, listId: id }, { name: "A" });
    expect(await stamp()).toEqual(first);

    // Another field changes while the list stays archived.
    await updateList(
      database.db,
      { ...context, listId: id },
      { sortByCategory: false },
    );
    const sorted = await stamp();
    expect(sorted?.a).toBe(first?.a);
    expect(Number(sorted?.u)).toBeGreaterThan(Number(first?.u));

    const back = await updateList(
      database.db,
      { ...context, listId: id },
      {
        archived: false,
      },
    );
    expect(back?.archivedAt).toBeNull();
  });

  it("CAT-4.3: an unknown saved order is null on updateList and not_found on setListsCategoryOrder; any other error is thrown", async () => {
    const { context, id } = await oneList();
    const unknown = randomUUID();

    expect(
      await updateList(
        database.db,
        { ...context, listId: id },
        { categoryOrderId: unknown },
      ),
    ).toBeNull();
    expect(
      await setListsCategoryOrder(database.db, context, [id], unknown),
    ).toBe("not_found");
    expect(await setListsCategoryOrder(database.db, context, [id], null)).toBe(
      "ok",
    );
    await expect(
      updateList(
        database.db,
        { ...context, listId: id },
        { categoryOrderId: "no-uuid" },
      ),
    ).rejects.toThrow();
    await expect(
      setListsCategoryOrder(database.db, context, [id], "no-uuid"),
    ).rejects.toThrow();
  });

  it("LST-3.1: a list archived while setListsCategoryOrder runs is refused, not changed", async () => {
    const { context, id } = await oneList();
    let result: Promise<string> = Promise.resolve("");
    await database.db.transaction(async (tx) => {
      await tx.execute(sql`SELECT 1 FROM lists WHERE id = ${id} FOR UPDATE`);
      result = setListsCategoryOrder(database.db, context, [id], null);
      await new Promise((resolve) => setTimeout(resolve, 100));
      await tx.execute(sql`UPDATE lists SET archived_at = now()`);
    });

    expect(await result).toBe("archived");
  });

  it("CAT-4.3: an order deleted while setListsCategoryOrder runs is not_found", async () => {
    const { context, id } = await oneList();
    const order = randomUUID();
    await database.db.execute(
      sql`INSERT INTO category_orders (workspace_id, id, name) VALUES (${context.workspaceId}, ${order}, 'Lidl')`,
    );
    let result: Promise<string> = Promise.resolve("");
    await database.db.transaction(async (tx) => {
      await tx.execute(sql`DELETE FROM category_orders WHERE id = ${order}`);
      result = setListsCategoryOrder(database.db, context, [id], order);
      // The call waits for the delete to end: it cannot see the order yet.
      for (let i = 0; i < 200; i++) {
        const waiting = await database.db.execute<{ n: number }>(
          sql`SELECT count(*)::int AS n FROM pg_stat_activity
            WHERE wait_event_type = 'Lock' AND datname = current_database()`,
        );
        if ((waiting.rows[0]?.n ?? 0) > 0) break;
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
    });

    expect(await result).toBe("not_found");
  });
});
