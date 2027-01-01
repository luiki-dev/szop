// What is tested: the category routes (categories.ts) against PostgreSQL:
// creating a category, renaming and moving one, and the refusals of the
// tree's rules, also for two writes at once.
//
// Cases:
// - POST /api/catalog/categories:
//   - CAT-1.1: answers 201 at the top level, at the end of it
//   - CAT-5.2: stores the icon sent with a new category
//   - CAT-1.1: answers 201 under a category, at the end of its level
//   - CAT-1.1: answers 200 for the same ID and keeps one row
//   - CAT-1.1: reads an upper-case ID, so a repeat answers 200 and a parent is
//     found
//   - CAT-1.1: gives a guest without a workspace one, with the category
//   - CAT-1.7: refuses a taken name under the parent
//   - CAT-1.7: refuses a taken top-level name
//   - CAT-1.7: accepts the same name under another parent
//   - LIM-1.5: refuses a sixth level with 409 too_deep
//   - LIM-1.5: refuses the 301st category
//   - LIM-1.5: two creates at once at the limit leave exactly 300
//   - answers 404 for a foreign parent
//   - answers 401 without a session
//   - CAT-1.7: a name taken by a write that commits meanwhile is 409
//     name_taken
// - PATCH /api/catalog/categories/:id:
//   - CAT-1.2: renames a category and sets its updated time
//   - CAT-5.2: changes the icon, back to the default with null, and moves the
//     updated time
//   - CAT-5.2: a PATCH with the same icon writes nothing
//   - CAT-5.2: refuses an icon outside the set with 400
//   - CAT-1.7: a name taken by a write that commits meanwhile is 409
//     name_taken
//   - refuses an empty name with 400
//   - CAT-1.2: takes its own name in another case
//   - CAT-1.7: refuses a name taken by a sibling
//   - CAT-1.2: answers 404 for a foreign category and a bad ID
//   - CAT-1.2: finds a category by its upper-case ID
//   - CAT-1.2: answers 401 without a session
//   - CAT-1.3: a move to the current parent writes nothing
//   - CAT-1.3: accepts the current parent and keeps the place
//   - CAT-1.3: moves a category to the end under another parent
//   - CAT-1.3: moves a category with its subcategories to the top level,
//     renamed
//   - CAT-1.4: refuses a move under itself or a subcategory
//   - LIM-1.5: refuses a move that would pass level 5
//   - CAT-1.7: refuses a name taken at the new parent
//   - CAT-1.7: checks a rename and a move together with the new name
//   - CAT-1.3: answers 404 for a foreign parent
//   - CAT-1.5: A under B and B under A at once leave no loop, 20 times
//   - LIM-1.5: refuses a move whose parent grew deeper while it waited
// - PUT /api/catalog/categories/order:
//   - CAT-2.1: waits for the workspace lock
//   - CAT-2.1: writes positions 0 to 4 and the catalog answers that order
//   - CAT-2.1: orders the top level and reads upper-case IDs
//   - CAT-2.1: refuses a missing, extra or foreign ID with 409 order_stale
//   - CAT-2.1: answers 404 for a foreign parent and 401 without a session
//   - refuses a body without IDs with 400
// - DELETE /api/catalog/categories/:id:
//   - CAT-3.1: waits for the workspace lock
//   - CAT-3.1: deletes the subtree and answers 204
//   - CAT-3.3: keeps the products and items with no category
//   - CAT-3.1: finds an upper-case ID; answers 404 for a foreign category
//     and 401 without a session
// - GET /api/catalog/categories/:id/usage:
//   - CAT-3.2: counts the user's items in the subtree, checked or not, by an
//     upper-case ID too
//   - CAT-3.2: answers 404 for a foreign category and 401 without a session

import { randomUUID } from "node:crypto";
import { apiErrorSchema, type CatalogCategory } from "@szop/shared";
import { and, count, eq, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../app.ts";
import { categories } from "../db/schema.ts";
import { lockWorkspace } from "./categories.ts";
import { testCatalog, testSeed } from "../test/catalog.ts";
import { testConfig } from "../test/config.ts";
import { useTestDatabase } from "../test/database.ts";
import { testRedis } from "../test/redis.ts";
import { sameOrigin, signIn } from "../test/auth.ts";
import { twoWorkspaces, type Guest } from "../test/workspaces.ts";

const dairy = "00000000-0000-5000-8000-000000000001";
const milk = "00000000-0000-5000-8000-000000000002";
// Seed IDs hold only digits; an upper-case lookup needs letters.
const lettered = "abcdef00-0000-4000-8000-00000000000a";

describe("the category routes", () => {
  const database = useTestDatabase();
  let app: FastifyInstance;
  let a: Guest;
  let b: Guest;

  beforeEach(async () => {
    app = buildApp({
      config: testConfig(),
      db: database.db,
      catalog: testSeed,
      redis: testRedis(),
    });
    [a, b] = await twoWorkspaces(app, database.db, testCatalog);
  });

  afterEach(async () => {
    await app.close();
  });

  const create = (
    guest: Guest,
    name: string,
    parentId: string | null,
    id: string = randomUUID(),
  ) =>
    guest.inject({
      method: "POST",
      url: "/api/catalog/categories",
      payload: { id, name, parentId },
    });
  const rename = (guest: Guest, id: string, body: object) =>
    guest.inject({
      method: "PATCH",
      url: `/api/catalog/categories/${id}`,
      payload: body,
    });
  const errorOf = (response: { json: () => unknown }) =>
    apiErrorSchema.parse(response.json()).error;
  const idOf = async (response: Promise<{ json: () => unknown }>) =>
    ((await response).json() as CatalogCategory).id;
  const rowCount = async (guest: Guest) =>
    (
      await database.db
        .select({ n: count() })
        .from(categories)
        .where(eq(categories.workspaceId, guest.context.workspaceId))
    )[0]?.n;

  // Until a session of this test's database waits for a lock, read from
  // PostgreSQL's catalog; other workers use other databases. Not pg_locks:
  // a wait for a row's transaction has no database there.
  async function waitForALockWait() {
    for (let i = 0; i < 200; i++) {
      const result = await database.db.execute<{ n: number }>(
        sql`SELECT count(*)::int AS n FROM pg_stat_activity
          WHERE wait_event_type = 'Lock' AND datname = current_database()`,
      );
      if ((result.rows[0]?.n ?? 0) > 0) return;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    throw new Error("No transaction waited for the lock");
  }

  // A holder of the workspace lock keeps the call waiting until it commits.
  async function waitsForTheLock(
    guest: Guest,
    call: () => Promise<{ statusCode: number }>,
  ) {
    let answered = false;
    let pending: Promise<number> = Promise.resolve(0);
    await database.db.transaction(async (tx) => {
      await lockWorkspace(tx, guest.context.workspaceId);
      pending = call().then((response) => {
        answered = true;
        return response.statusCode;
      });
      await waitForALockWait();
      expect(answered).toBe(false);
    });
    return pending;
  }

  describe("POST", () => {
    it("CAT-5.2: stores the icon sent with a new category", async () => {
      const response = await a.inject({
        method: "POST",
        url: "/api/catalog/categories",
        payload: {
          id: randomUUID(),
          name: "Drinks",
          parentId: null,
          icon: "beer-mug",
        },
      });

      expect(response.statusCode).toBe(201);
      expect(response.json()).toMatchObject({ icon: "beer-mug" });
    });

    it("CAT-1.1: answers 201 at the top level, at the end of it", async () => {
      const response = await create(a, "Drinks", null);

      expect(response.statusCode).toBe(201);
      expect(response.json()).toMatchObject({
        name: "Drinks",
        parentId: null,
        position: 1,
      });
    });

    it("CAT-1.1: answers 201 under a category, at the end of its level", async () => {
      const response = await create(a, "Cheese", dairy);

      expect(response.statusCode).toBe(201);
      expect(response.json()).toMatchObject({ parentId: dairy, position: 1 });
    });

    it("CAT-1.1: answers 200 for the same ID and keeps one row", async () => {
      const id = randomUUID();
      const first = await create(a, "Drinks", null, id);
      const again = await create(a, "Other", null, id);

      expect(again.statusCode).toBe(200);
      expect(again.json()).toEqual(first.json());
      expect(await rowCount(a)).toBe(3);
    });

    it("CAT-1.1: reads an upper-case ID, so a repeat answers 200 and a parent is found", async () => {
      const id = randomUUID();
      const first = await create(a, "Drinks", null, id);
      const again = await create(a, "Drinks", null, id.toUpperCase());
      const child = await create(a, "Tea", id.toUpperCase());

      expect(again.statusCode).toBe(200);
      expect(again.json()).toEqual(first.json());
      expect(child.statusCode).toBe(201);
      expect(child.json()).toMatchObject({ parentId: id });
    });

    it("CAT-1.1: gives a guest without a workspace one, with the category", async () => {
      const cookie = await signIn(app);
      const response = await app.inject({
        method: "POST",
        url: "/api/catalog/categories",
        headers: { ...sameOrigin, cookie },
        payload: { id: randomUUID(), name: "Drinks", parentId: null },
      });

      expect(response.statusCode).toBe(201);
    });

    it("CAT-1.7: refuses a taken name under the parent", async () => {
      const response = await create(a, "milk", dairy);

      expect(response.statusCode).toBe(409);
      expect(errorOf(response)).toEqual({
        code: "name_taken",
        message: "Dairy & eggs already has a category named Milk.",
      });
    });

    it("CAT-1.7: refuses a taken top-level name", async () => {
      const response = await create(a, "Dairy & eggs", null);

      expect(response.statusCode).toBe(409);
      expect(errorOf(response)).toEqual({
        code: "name_taken",
        message: "There is already a top-level category named Dairy & eggs.",
      });
    });

    it("CAT-1.7: accepts the same name under another parent", async () => {
      expect((await create(a, "Milk", null)).statusCode).toBe(201);
    });

    it("LIM-1.5: refuses a sixth level with 409 too_deep", async () => {
      let parent = milk;
      for (const name of ["L3", "L4", "L5"]) {
        const response = await create(a, name, parent);
        parent = response.json<CatalogCategory>().id;
      }
      const response = await create(a, "L6", parent);

      expect(response.statusCode).toBe(409);
      expect(errorOf(response)).toEqual({
        code: "too_deep",
        message: "Categories can be nested at most 5 levels deep.",
      });
    });

    async function fillTo300() {
      await database.db.insert(categories).values(
        Array.from({ length: 298 }, (_, i) => ({
          workspaceId: a.context.workspaceId,
          id: randomUUID(),
          parentId: null,
          position: i + 1,
          name: `Filler ${String(i)}`,
        })),
      );
    }

    it("LIM-1.5: refuses the 301st category", async () => {
      await fillTo300();
      const response = await create(a, "One too many", null);

      expect(response.statusCode).toBe(409);
      expect(errorOf(response)).toEqual({
        code: "quota_exceeded",
        message:
          "You've reached the limit of 300 categories. Remove some to make room.",
      });
      expect(await rowCount(a)).toBe(300);
    });

    it("LIM-1.5: two creates at once at the limit leave exactly 300", async () => {
      await fillTo300();
      await database.db
        .delete(categories)
        .where(
          and(
            eq(categories.workspaceId, a.context.workspaceId),
            eq(categories.name, "Filler 0"),
          ),
        );
      const codes = (
        await Promise.all([
          create(a, "Race 1", null),
          create(a, "Race 2", null),
        ])
      )
        .map((r) => r.statusCode)
        .sort();

      expect(codes).toEqual([201, 409]);
      expect(await rowCount(a)).toBe(300);
    });

    it("answers 404 for a foreign parent", async () => {
      const foreign = (await create(b, "Theirs", null)).json<CatalogCategory>();

      expect((await create(a, "Mine", foreign.id)).statusCode).toBe(404);
    });

    it("answers 401 without a session", async () => {
      const response = await app.inject({
        method: "POST",
        url: "/api/catalog/categories",
        headers: sameOrigin,
        payload: { id: randomUUID(), name: "X", parentId: null },
      });

      expect(response.statusCode).toBe(401);
      expect(errorOf(response)).toEqual({
        code: "unauthorized",
        message: "Sign-in required",
      });
    });

    it("CAT-1.7: a name taken by a write that commits meanwhile is 409 name_taken", async () => {
      let response: Awaited<ReturnType<typeof create>> | undefined;
      let pending: Promise<unknown> = Promise.resolve();

      await database.db.transaction(async (tx) => {
        await tx.insert(categories).values({
          workspaceId: a.context.workspaceId,
          id: randomUUID(),
          parentId: null,
          position: 9,
          name: "Pantry",
        });
        pending = create(a, "Pantry", null).then((r) => (response = r));
        await waitForALockWait();
        expect(response).toBeUndefined();
      });
      await pending;
      if (!response) throw new Error("The create did not answer");

      expect(response.statusCode).toBe(409);
      expect(errorOf(response)).toEqual({
        code: "name_taken",
        message: "A category named Pantry already exists there.",
      });
    });
  });

  describe("PATCH", () => {
    const categoryRow = async (id: string) =>
      (
        await database.db
          .select()
          .from(categories)
          .where(
            and(
              eq(categories.workspaceId, a.context.workspaceId),
              eq(categories.id, id),
            ),
          )
      )[0];

    it("CAT-5.2: changes the icon, back to the default with null, and moves the updated time", async () => {
      const changed = await rename(a, dairy, { icon: "carrot" });

      expect(changed.statusCode).toBe(200);
      expect(changed.json()).toMatchObject({
        name: "Dairy & eggs",
        icon: "carrot",
        startingIcon: "cheese-wedge",
      });
      const row = await categoryRow(dairy);
      expect(row?.updatedAt.getTime()).toBeGreaterThan(
        row?.createdAt.getTime() ?? 0,
      );

      const back = await rename(a, dairy, { icon: null });

      expect(back.json()).toMatchObject({ icon: null });
      expect((await categoryRow(dairy))?.icon).toBeNull();
    });

    it("CAT-5.2: a PATCH with the same icon writes nothing", async () => {
      await rename(a, dairy, { icon: "carrot" });
      const before = (await categoryRow(dairy))?.updatedAt.getTime();

      expect((await rename(a, dairy, { icon: "carrot" })).statusCode).toBe(200);
      expect((await categoryRow(dairy))?.updatedAt.getTime()).toBe(before);
    });

    it("CAT-5.2: refuses an icon outside the set with 400", async () => {
      expect((await rename(a, dairy, { icon: "unicorn" })).statusCode).toBe(
        400,
      );
    });

    it("CAT-1.2: renames a category and sets its updated time", async () => {
      const response = await rename(a, milk, { name: "Cream" });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({ id: milk, name: "Cream" });
      const [row] = await database.db
        .select()
        .from(categories)
        .where(
          and(
            eq(categories.workspaceId, a.context.workspaceId),
            eq(categories.id, milk),
          ),
        );
      expect(row?.updatedAt.getTime()).toBeGreaterThan(
        row?.createdAt.getTime() ?? 0,
      );
    });

    it("CAT-1.7: a name taken by a write that commits meanwhile is 409 name_taken", async () => {
      let response: Awaited<ReturnType<typeof rename>> | undefined;
      let pending: Promise<unknown> = Promise.resolve();

      await database.db.transaction(async (tx) => {
        await tx.insert(categories).values({
          workspaceId: a.context.workspaceId,
          id: randomUUID(),
          parentId: dairy,
          position: 9,
          name: "Cream",
        });
        pending = rename(a, milk, { name: "Cream" }).then(
          (r) => (response = r),
        );
        await waitForALockWait();
        expect(response).toBeUndefined();
      });
      await pending;
      if (!response) throw new Error("The rename did not answer");

      expect(response.statusCode).toBe(409);
      expect(errorOf(response)).toEqual({
        code: "name_taken",
        message: "A category named Cream already exists there.",
      });
    });

    it("refuses an empty name with 400", async () => {
      const response = await rename(a, milk, { name: "" });

      expect(response.statusCode).toBe(400);
      expect(errorOf(response).code).toBe("invalid_input");
    });

    it("CAT-1.2: takes its own name in another case", async () => {
      const response = await rename(a, milk, { name: "MILK" });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({ name: "MILK" });
    });

    it("CAT-1.7: refuses a name taken by a sibling", async () => {
      await create(a, "Cheese", dairy);
      const response = await rename(a, milk, { name: "cheese" });

      expect(response.statusCode).toBe(409);
      expect(errorOf(response)).toEqual({
        code: "name_taken",
        message: "Dairy & eggs already has a category named Cheese.",
      });
    });

    it("CAT-1.2: answers 404 for a foreign category and a bad ID", async () => {
      const foreign = (await create(b, "Theirs", null)).json<CatalogCategory>();

      expect((await rename(a, foreign.id, { name: "X" })).statusCode).toBe(404);
      expect((await rename(a, "nope", { name: "X" })).statusCode).toBe(404);
    });

    it("CAT-1.2: finds a category by its upper-case ID", async () => {
      const response = await rename(a, milk.toUpperCase(), { name: "Cream" });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({ id: milk, name: "Cream" });
    });

    it("CAT-1.2: answers 401 without a session", async () => {
      const response = await app.inject({
        method: "PATCH",
        url: `/api/catalog/categories/${milk}`,
        headers: sameOrigin,
        payload: { name: "X" },
      });

      expect(response.statusCode).toBe(401);
    });

    const move = (guest: Guest, id: string, parentId: string | null) =>
      rename(guest, id, { parentId });
    const rowOf = async (id: string) =>
      (
        await database.db
          .select({ parentId: categories.parentId, name: categories.name })
          .from(categories)
          .where(
            and(
              eq(categories.workspaceId, a.context.workspaceId),
              eq(categories.id, id),
            ),
          )
      )[0];

    it("CAT-1.3: a move to the current parent writes nothing", async () => {
      const updatedAt = async () =>
        (
          await database.db
            .select({ at: categories.updatedAt })
            .from(categories)
            .where(
              and(
                eq(categories.workspaceId, a.context.workspaceId),
                eq(categories.id, milk),
              ),
            )
        )[0]?.at.getTime();
      const before = await updatedAt();

      expect((await move(a, milk, dairy)).statusCode).toBe(200);
      expect(await updatedAt()).toBe(before);
    });

    it("CAT-1.3: accepts the current parent and keeps the place", async () => {
      const response = await rename(a, milk, {
        name: "Cream",
        parentId: dairy,
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({
        name: "Cream",
        parentId: dairy,
        position: 0,
      });
    });

    it("CAT-1.3: moves a category to the end under another parent", async () => {
      const drinks = await idOf(create(a, "Drinks", null));
      await create(a, "Tea", drinks);
      const response = await move(a, milk, drinks);

      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({
        id: milk,
        name: "Milk",
        parentId: drinks,
        position: 1,
      });
    });

    it("CAT-1.3: moves a category with its subcategories to the top level, renamed", async () => {
      const skim = await idOf(create(a, "Skim", milk));
      const response = await rename(a, milk, { name: "Cream", parentId: null });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({
        name: "Cream",
        parentId: null,
        position: 1,
      });
      expect(await rowOf(skim)).toEqual({ parentId: milk, name: "Skim" });
    });

    it("CAT-1.4: refuses a move under itself or a subcategory", async () => {
      const skim = await idOf(create(a, "Skim", milk));
      for (const parent of [dairy, milk, skim]) {
        const response = await move(a, dairy, parent);

        expect(response.statusCode).toBe(409);
        expect(errorOf(response)).toEqual({
          code: "inside_itself",
          message: "A category can't go inside itself or its subcategories.",
        });
      }
      expect(await rowOf(dairy)).toEqual({
        parentId: null,
        name: "Dairy & eggs",
      });
    });

    it("LIM-1.5: refuses a move that would pass level 5", async () => {
      const l3 = await idOf(create(a, "L3", milk));
      const l4 = await idOf(create(a, "L4", l3));
      const drinks = await idOf(create(a, "Drinks", null));
      await create(a, "Tea", drinks);
      const response = await move(a, drinks, l4);

      expect(response.statusCode).toBe(409);
      expect(errorOf(response)).toEqual({
        code: "too_deep",
        message: "Categories can be nested at most 5 levels deep.",
      });
      expect((await move(a, drinks, l3)).statusCode).toBe(200);
    });

    it("CAT-1.7: refuses a name taken at the new parent", async () => {
      await create(a, "milk", null);
      const response = await move(a, milk, null);

      expect(response.statusCode).toBe(409);
      expect(errorOf(response)).toEqual({
        code: "name_taken",
        message: "There is already a top-level category named milk.",
      });
      expect(await rowOf(milk)).toEqual({ parentId: dairy, name: "Milk" });
    });

    it("CAT-1.7: checks a rename and a move together with the new name", async () => {
      const drinks = await idOf(create(a, "Drinks", null));
      await create(a, "Cheese", drinks);
      const response = await rename(a, milk, {
        name: "CHEESE",
        parentId: drinks,
      });

      expect(response.statusCode).toBe(409);
      expect(errorOf(response)).toEqual({
        code: "name_taken",
        message: "Drinks already has a category named Cheese.",
      });
    });

    it("CAT-1.3: answers 404 for a foreign parent", async () => {
      const foreign = await idOf(create(b, "Theirs", null));

      expect((await move(a, milk, foreign)).statusCode).toBe(404);
      expect(await rowOf(milk)).toEqual({ parentId: dairy, name: "Milk" });
    });

    // Walks up from every category; a walk that comes back to its start is a
    // loop. A recursive query: the builder cannot say it.
    const loops = async () => {
      const result = await database.db.execute<{ n: number }>(sql`
        WITH RECURSIVE up (start, node) AS (
          SELECT ${categories.id}, ${categories.parentId} FROM ${categories}
          WHERE ${categories.workspaceId} = ${a.context.workspaceId}
            AND ${categories.parentId} IS NOT NULL
          UNION ALL
          SELECT up.start, c.parent_id FROM up
          JOIN categories c ON c.workspace_id = ${a.context.workspaceId}
            AND c.id = up.node
          WHERE c.parent_id IS NOT NULL
        ) CYCLE node SET looped USING path
        SELECT count(*)::int AS n FROM up WHERE looped OR node = start`);
      return result.rows[0]?.n;
    };

    it("CAT-1.5: A under B and B under A at once leave no loop, 20 times", async () => {
      for (let i = 0; i < 20; i++) {
        const first = await idOf(create(a, `A${String(i)}`, null));
        const second = await idOf(create(a, `B${String(i)}`, null));
        const responses = await Promise.all([
          move(a, first, second),
          move(a, second, first),
        ]);
        const codes = responses.map((r) => r.statusCode).sort();

        expect(codes).toEqual([200, 409]);
        const refused = responses.find((r) => r.statusCode === 409);
        expect(refused && errorOf(refused).code).toBe("inside_itself");
      }
      expect(await loops()).toBe(0);
    });

    it("LIM-1.5: refuses a move whose parent grew deeper while it waited", async () => {
      // Drinks > Tea at depth 2; Snacks > Chips > Crisps of height 3 fits.
      const drinks = await idOf(create(a, "Drinks", null));
      const tea = await idOf(create(a, "Tea", drinks));
      const snacks = await idOf(create(a, "Snacks", null));
      const chips = await idOf(create(a, "Chips", snacks));
      await create(a, "Crisps", chips);
      let response: Awaited<ReturnType<typeof move>> | undefined;
      let pending: Promise<unknown> = Promise.resolve();

      await database.db.transaction(async (tx) => {
        await lockWorkspace(tx, a.context.workspaceId);
        // Tea goes to depth 3 under Dairy & eggs, in this other transaction.
        await tx
          .update(categories)
          .set({ parentId: dairy })
          .where(
            and(
              eq(categories.workspaceId, a.context.workspaceId),
              eq(categories.id, drinks),
            ),
          );
        pending = move(a, snacks, tea).then((r) => (response = r));
        await waitForALockWait();
        expect(response).toBeUndefined();
      });
      await pending;
      // The move ran after the commit, against the deeper tree.
      if (!response) throw new Error("The move did not answer");

      expect(response.statusCode).toBe(409);
      expect(errorOf(response).code).toBe("too_deep");
      expect(await rowOf(snacks)).toMatchObject({ parentId: null });
    });
  });

  describe("PUT order", () => {
    const order = (guest: Guest, parentId: string | null, ids: string[]) =>
      guest.inject({
        method: "PUT",
        url: "/api/catalog/categories/order",
        payload: { parentId, ids },
      });
    const positions = async (guest: Guest) => {
      const body = (
        await guest.inject({ method: "GET", url: "/api/catalog" })
      ).json<{ categories: CatalogCategory[] }>();
      return Object.fromEntries(
        body.categories.map((c) => [c.name, c.position]),
      );
    };
    const five = async (guest: Guest) => {
      const ids: string[] = [];
      for (const name of ["A", "B", "C", "D", "E"]) {
        const response = await create(guest, name, milk);
        ids.push(response.json<CatalogCategory>().id);
      }
      return ids;
    };

    it("CAT-2.1: waits for the workspace lock", async () => {
      const ids = await five(a);

      expect(await waitsForTheLock(a, () => order(a, milk, ids))).toBe(204);
    });

    it("CAT-2.1: writes positions 0 to 4 and the catalog answers that order", async () => {
      const ids = await five(a);
      const reversed = ids.toReversed();
      const response = await order(a, milk, reversed);

      expect(response.statusCode).toBe(204);
      expect(await positions(a)).toMatchObject({
        E: 0,
        D: 1,
        C: 2,
        B: 3,
        A: 4,
      });
    });

    it("CAT-2.1: orders the top level and reads upper-case IDs", async () => {
      const drinks = await idOf(create(a, "Drinks", null));
      const response = await order(a, null, [drinks, dairy.toUpperCase()]);

      expect(response.statusCode).toBe(204);
      expect(await positions(a)).toMatchObject({
        Drinks: 0,
        "Dairy & eggs": 1,
      });
    });

    it("CAT-2.1: refuses a missing, extra or foreign ID with 409 order_stale", async () => {
      const ids = await five(a);
      const foreign = await idOf(create(b, "Theirs", null));
      const before = await positions(a);
      const lists = [
        ids.slice(1).toReversed(),
        [...ids, dairy].toReversed(),
        [...ids.slice(1), foreign],
      ];

      for (const list of lists) {
        const response = await order(a, milk, list);

        expect(response.statusCode).toBe(409);
        expect(errorOf(response)).toEqual({
          code: "order_stale",
          message: "The categories changed meanwhile. Try again.",
        });
      }
      expect(await positions(a)).toEqual(before);
    });

    it("CAT-2.1: answers 404 for a foreign parent and 401 without a session", async () => {
      const foreign = await idOf(create(b, "Theirs", null));
      const anonymous = await app.inject({
        method: "PUT",
        url: "/api/catalog/categories/order",
        headers: sameOrigin,
        payload: { parentId: null, ids: [dairy] },
      });

      const notFound = await order(a, foreign, [milk]);

      expect(notFound.statusCode).toBe(404);
      expect(errorOf(notFound)).toEqual({
        code: "not_found",
        message: "Not found",
      });
      expect(anonymous.statusCode).toBe(401);
    });

    it("refuses a body without IDs with 400", async () => {
      const response = await a.inject({
        method: "PUT",
        url: "/api/catalog/categories/order",
        payload: { parentId: null },
      });

      expect(response.statusCode).toBe(400);
      expect(errorOf(response).code).toBe("invalid_input");
    });
  });

  describe("DELETE and usage", () => {
    // No body, so no JSON content type (Fastify refuses an empty JSON body).
    const noBody = {
      "sec-fetch-site": sameOrigin["sec-fetch-site"],
      origin: sameOrigin.origin,
    };
    const remove = (guest: Guest, id: string) =>
      app.inject({
        method: "DELETE",
        url: `/api/catalog/categories/${id}`,
        headers: { ...noBody, cookie: guest.cookie },
      });
    const usage = (guest: Guest, id: string) =>
      guest.inject({
        method: "GET",
        url: `/api/catalog/categories/${id}/usage`,
      });
    const addItem = async (
      guest: Guest,
      listId: string,
      categoryId: string,
      checkedAt: string | null = null,
    ) => {
      const response = await guest.inject({
        method: "POST",
        url: `/api/lists/${listId}/items`,
        payload: { id: randomUUID(), name: "Thing", categoryId, checkedAt },
      });
      expect(response.statusCode).toBe(201);
      return response.json<{ id: string }>().id;
    };
    const makeList = async (guest: Guest) => {
      const id = randomUUID();
      await guest.inject({
        method: "POST",
        url: "/api/lists",
        payload: { id, name: "L" },
      });
      return id;
    };
    const catalogOf = async (guest: Guest) =>
      (await guest.inject({ method: "GET", url: "/api/catalog" })).json<{
        categories: CatalogCategory[];
        products: { id: string; categoryId: string | null }[];
      }>();

    it("CAT-3.1: waits for the workspace lock", async () => {
      expect(await waitsForTheLock(a, () => remove(a, dairy))).toBe(204);
    });

    it("CAT-3.1: deletes the subtree and answers 204", async () => {
      const skim = await idOf(create(a, "Skim", milk));
      const response = await remove(a, dairy);
      const left = (await catalogOf(a)).categories.map((c) => c.id);

      expect(response.statusCode).toBe(204);
      expect(left).not.toContain(dairy);
      expect(left).not.toContain(milk);
      expect(left).not.toContain(skim);
    });

    it("CAT-3.3: keeps the products and items with no category", async () => {
      const listId = await makeList(a);
      const itemId = await addItem(a, listId, milk);
      await remove(a, dairy);
      const item = await database.db.execute<{ category_id: string | null }>(
        sql`SELECT category_id FROM list_items WHERE id = ${itemId}`,
      );
      const oat = (await catalogOf(a)).products.find(
        (p) => p.id === "00000000-0000-5000-8000-000000000003",
      );

      expect(item.rows).toEqual([{ category_id: null }]);
      expect(oat).toMatchObject({ categoryId: null });
    });

    it("CAT-3.1: finds an upper-case ID; answers 404 for a foreign category and 401 without a session", async () => {
      const anonymous = await app.inject({
        method: "DELETE",
        url: `/api/catalog/categories/${milk}`,
        headers: noBody,
      });

      expect((await remove(b, "nope")).statusCode).toBe(404);
      await create(a, "Bulk", null, lettered);
      expect((await remove(a, lettered.toUpperCase())).statusCode).toBe(204);
      expect(
        (await remove(a, (await idOf(create(b, "T", null))).toUpperCase()))
          .statusCode,
      ).toBe(404);
      expect(anonymous.statusCode).toBe(401);
      expect(await rowCount(a)).toBe(2);
    });

    it("CAT-3.2: counts the user's items in the subtree, checked or not, by an upper-case ID too", async () => {
      const listId = await makeList(a);
      await addItem(a, listId, dairy);
      await addItem(a, listId, milk);
      await addItem(a, listId, milk, new Date().toISOString());
      const other = await makeList(b);
      await addItem(b, other, milk);

      expect((await usage(a, dairy)).json()).toEqual({ items: 3 });
      expect((await usage(a, milk.toUpperCase())).json()).toEqual({ items: 2 });
      expect((await usage(b, milk)).json()).toEqual({ items: 1 });
      await create(a, "Bulk", null, lettered);
      expect((await usage(a, lettered.toUpperCase())).json()).toEqual({
        items: 0,
      });
    });

    it("CAT-3.2: answers 404 for a foreign category and 401 without a session", async () => {
      const anonymous = await app.inject({
        method: "GET",
        url: `/api/catalog/categories/${milk}/usage`,
      });
      const theirs = await idOf(create(b, "Theirs", null));

      expect((await usage(a, theirs)).statusCode).toBe(404);
      expect((await usage(a, "nope")).statusCode).toBe(404);
      expect(anonymous.statusCode).toBe(401);
    });
  });
});
