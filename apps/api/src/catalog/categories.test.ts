// What is tested: the category routes (categories.ts) against PostgreSQL:
// creating a category, renaming one, and the refusals of the tree's rules.
//
// Cases:
// - POST /api/catalog/categories:
//   - CAT-1.1: answers 201 at the top level, at the end of it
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
// - PATCH /api/catalog/categories/:id:
//   - CAT-1.2: renames a category and sets its updated time
//   - CAT-1.2: takes its own name in another case
//   - CAT-1.7: refuses a name taken by a sibling
//   - CAT-1.2: answers 404 for a foreign category and a bad ID
//   - CAT-1.2: finds a category by its upper-case ID
//   - CAT-1.2: answers 401 without a session
//   - accepts the current parent and answers 400 for another

import { randomUUID } from "node:crypto";
import { apiErrorSchema, type CatalogCategory } from "@szop/shared";
import { and, count, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../app.ts";
import { categories } from "../db/schema.ts";
import { testCatalog } from "../test/catalog.ts";
import { testConfig } from "../test/config.ts";
import { useTestDatabase } from "../test/database.ts";
import { testRedis } from "../test/redis.ts";
import { sameOrigin, signIn } from "../test/auth.ts";
import { twoWorkspaces, type Guest } from "../test/workspaces.ts";

const dairy = "00000000-0000-5000-8000-000000000001";
const milk = "00000000-0000-5000-8000-000000000002";

describe("the category routes", () => {
  const database = useTestDatabase();
  let app: FastifyInstance;
  let a: Guest;
  let b: Guest;

  beforeEach(async () => {
    app = buildApp({
      config: testConfig(),
      db: database.db,
      catalog: testCatalog,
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
  const rowCount = async (guest: Guest) =>
    (
      await database.db
        .select({ n: count() })
        .from(categories)
        .where(eq(categories.workspaceId, guest.context.workspaceId))
    )[0]?.n;

  describe("POST", () => {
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
    });
  });

  describe("PATCH", () => {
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

    it("accepts the current parent and answers 400 for another", async () => {
      expect(
        (await rename(a, milk, { name: "Cream", parentId: dairy })).statusCode,
      ).toBe(200);
      const response = await rename(a, milk, { parentId: null });

      expect(response.statusCode).toBe(400);
      expect(errorOf(response).code).toBe("invalid_input");
    });
  });
});
