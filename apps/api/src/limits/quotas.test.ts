// What is tested: the quota checks (quotas.ts) when two transactions run at
// once.
//
// Cases:
// - the quota checks:
//   - LIM-1.1: two list inserts in open transactions queue, and the second is
//     refused
//   - LIM-1.2: two item inserts in open transactions queue, and the second is
//     refused
//   - two inserts that both precede both checks do not deadlock: one passes,
//     one is refused
//   - a list insert and the workspace's deletion at once do not deadlock
//   - an item insert and the list's deletion at once do not deadlock
//   - a product over the limit rolls back with its message
//   - two product creates at once at the limit leave exactly the limit
//   - LIM-1.5: a category over the limit rolls back with its message
//   - LIM-1.5: two category creates at once at the limit leave exactly the
//     limit

import { randomUUID } from "node:crypto";
import { count, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../app.ts";
import type { Executor } from "../access/workspace.ts";
import { categories, lists, products, users } from "../db/schema.ts";
import { insertProduct } from "../catalog/repository.ts";
import { insertItem } from "../items/repository.ts";
import { insertList } from "../lists/repository.ts";
import { testCatalog } from "../test/catalog.ts";
import { testConfig } from "../test/config.ts";
import { useTestDatabase } from "../test/database.ts";
import { testRedis } from "../test/redis.ts";
import { twoWorkspaces, type Guest } from "../test/workspaces.ts";
import {
  checkItemQuota,
  checkCategoryQuota,
  checkListQuota,
  checkProductQuota,
  QuotaExceeded,
} from "./quotas.ts";

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// A transaction that runs `body`, then stays open until `finish()` is called.
function holdOpen(
  db: ReturnType<typeof useTestDatabase>["db"],
  body: (tx: Executor) => Promise<void>,
) {
  let finish!: () => void;
  const gate = new Promise<void>((resolve) => {
    finish = resolve;
  });
  let ready!: () => void;
  const result = new Promise<void>((resolve) => {
    ready = resolve;
  });
  const done = db.transaction(async (tx) => {
    await body(tx);
    ready();
    await gate;
  });
  return { done, result, finish };
}

describe("the quota checks", () => {
  const database = useTestDatabase();
  let app: FastifyInstance;
  let guest: Guest;

  beforeEach(async () => {
    app = buildApp({
      config: testConfig(),
      db: database.db,
      catalog: testCatalog,
      redis: testRedis(),
    });
    [guest] = await twoWorkspaces(app, database.db, testCatalog);
  });

  afterEach(async () => {
    await app.close();
  });

  const workspaceId = () => guest.context.workspaceId;
  const newList = (tx: Executor) =>
    insertList(tx, guest.context, { id: randomUUID(), name: "L" });
  const newItem = (tx: Executor, listId: string) =>
    insertItem(
      tx,
      { ...guest.context, listId },
      { id: randomUUID(), name: "I" },
    );

  // B's check waits on A's lock until A commits; without the lock B counts
  // before A commits, passes, and both commit over the limit.
  async function secondIsRefused(
    insertAndCheck: (tx: Executor) => Promise<void>,
  ) {
    const a = holdOpen(database.db, insertAndCheck);
    await a.result;
    const b = database.db.transaction(insertAndCheck).then(
      () => "passed",
      (error: unknown) => error,
    );
    await pause(200);
    a.finish();
    await a.done;
    expect(await b).toBeInstanceOf(QuotaExceeded);
  }

  it("LIM-1.1: two list inserts in open transactions queue, and the second is refused", async () => {
    await newList(database.db);
    await secondIsRefused(async (tx) => {
      await newList(tx);
      await checkListQuota(tx, workspaceId(), 2);
    });
  });

  it("LIM-1.2: two item inserts in open transactions queue, and the second is refused", async () => {
    const { id: listId } = (await newList(database.db)).list;
    await newItem(database.db, listId);
    await secondIsRefused(async (tx) => {
      await newItem(tx, listId);
      await checkItemQuota(tx, { workspaceId: workspaceId(), id: listId }, 2);
    });
  });

  // Both inserts hold the parent's key-share lock before either checks. A full
  // "update" lock would make each wait for the other's share.
  it("two inserts that both precede both checks do not deadlock: one passes, one is refused", async () => {
    await newList(database.db);
    let inserted = 0;
    let bothInserted!: () => void;
    const barrier = new Promise<void>((resolve) => {
      bothInserted = resolve;
    });
    const run = () =>
      database.db
        .transaction(async (tx) => {
          await newList(tx);
          if (++inserted === 2) bothInserted();
          await barrier;
          await checkListQuota(tx, workspaceId(), 2);
        })
        .then(
          () => "passed",
          (error: unknown) => error,
        );
    const outcomes = await Promise.all([run(), run()]);
    expect(outcomes.filter((o) => o === "passed")).toHaveLength(1);
    expect(outcomes.filter((o) => o instanceof QuotaExceeded)).toHaveLength(1);
  });

  // The foreign key check holds a key-share lock on the parent. The quota
  // lock is taken after the insert, while a deleter already waits behind that
  // share; it must not queue behind the deleter and deadlock with it.
  async function insertThenDeleteThenCheck(
    insert: (tx: Executor) => Promise<void>,
    check: (tx: Executor) => Promise<void>,
    remove: () => Promise<unknown>,
  ) {
    let inserted!: () => void;
    const hasInserted = new Promise<void>((resolve) => {
      inserted = resolve;
    });
    let go!: () => void;
    const mayCheck = new Promise<void>((resolve) => {
      go = resolve;
    });
    const writer = database.db.transaction(async (tx) => {
      await insert(tx);
      inserted();
      await mayCheck;
      await check(tx);
    });
    await hasInserted;
    const deleter = remove();
    await pause(300);
    go();
    await expect(writer).resolves.toBeUndefined();
    await deleter;
  }

  it("a list insert and the workspace's deletion at once do not deadlock", async () => {
    await insertThenDeleteThenCheck(
      async (tx) => {
        await newList(tx);
      },
      (tx) => checkListQuota(tx, workspaceId(), 5),
      () =>
        database.db.delete(users).where(eq(users.id, guest.context.user.id)),
    );
  });

  it("an item insert and the list's deletion at once do not deadlock", async () => {
    const { id: listId } = (await newList(database.db)).list;
    await insertThenDeleteThenCheck(
      async (tx) => {
        await newItem(tx, listId);
      },
      (tx) => checkItemQuota(tx, { workspaceId: workspaceId(), id: listId }, 5),
      () => database.db.delete(lists).where(eq(lists.id, listId)),
    );
  });

  // The workspace starts with the test catalog's two products.
  const newProduct = (tx: Executor) =>
    insertProduct(tx, guest.context, {
      id: randomUUID(),
      name: randomUUID(),
      categoryId: null,
      unitId: null,
      price: null,
    });
  const productCount = async () =>
    (
      await database.db
        .select({ n: count() })
        .from(products)
        .where(eq(products.workspaceId, workspaceId()))
    )[0]?.n;

  it("a product over the limit rolls back with its message", async () => {
    const outcome = await database.db
      .transaction(async (tx) => {
        await newProduct(tx);
        await checkProductQuota(tx, workspaceId(), 1);
      })
      .catch((error: unknown) => error);

    expect(outcome).toBeInstanceOf(QuotaExceeded);
    expect((outcome as QuotaExceeded).message).toBe(
      "You've reached the limit of 1 products. Remove some to make room.",
    );
    expect(await productCount()).toBe(2);
  });

  it("two product creates at once at the limit leave exactly the limit", async () => {
    await secondIsRefused(async (tx) => {
      await newProduct(tx);
      await checkProductQuota(tx, workspaceId(), 3);
    });
    expect(await productCount()).toBe(3);
  });

  // The workspace starts with the test catalog's categories.
  const newCategory = (tx: Executor) =>
    tx.insert(categories).values({
      workspaceId: workspaceId(),
      id: randomUUID(),
      parentId: null,
      position: 99,
      name: randomUUID(),
    });
  const categoryCount = async () =>
    (
      await database.db
        .select({ n: count() })
        .from(categories)
        .where(eq(categories.workspaceId, workspaceId()))
    )[0]?.n ?? 0;

  it("LIM-1.5: a category over the limit rolls back with its message", async () => {
    const before = await categoryCount();
    const outcome = await database.db
      .transaction(async (tx) => {
        await newCategory(tx);
        await checkCategoryQuota(tx, workspaceId(), before);
      })
      .catch((error: unknown) => error);

    expect(outcome).toBeInstanceOf(QuotaExceeded);
    expect((outcome as QuotaExceeded).message).toBe(
      `You've reached the limit of ${String(before)} categories. Remove some to make room.`,
    );
    expect(await categoryCount()).toBe(before);
  });

  it("LIM-1.5: two category creates at once at the limit leave exactly the limit", async () => {
    const before = await categoryCount();
    await secondIsRefused(async (tx) => {
      await newCategory(tx);
      await checkCategoryQuota(tx, workspaceId(), before + 1);
    });
    expect(await categoryCount()).toBe(before + 1);
  });
});
