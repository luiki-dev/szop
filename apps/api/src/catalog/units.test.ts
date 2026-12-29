// What is tested: the unit routes (units.ts) against PostgreSQL: creating,
// changing and deleting a unit, and what a delete leaves on the items.
//
// Cases:
// - POST /api/catalog/units:
//   - UNT-1.2: answers 201 and the catalog lists the unit
//   - UNT-1.2: answers 200 for the same ID, in upper case too, and keeps one
//     row
//   - UNT-1.7: refuses "KG" beside "kg" with its message
//   - LIM-1.6: refuses the 51st unit
//   - LIM-1.6: waits for the workspace lock
//   - refuses an empty name with 400
//   - answers 401 without a session
//   - UNT-1.7: a name taken by a write that commits meanwhile is 409
//     name_taken
// - PATCH /api/catalog/units/:id:
//   - UNT-1.2: renames a unit and changes its step
//   - UNT-1.7: a name taken by a write that commits meanwhile is 409
//     name_taken
//   - refuses an empty name with 400
//   - UNT-1.2: finds a unit by its upper-case ID
//   - UNT-1.2: takes its own name in another case
//   - UNT-1.2: a renamed unit writes no label on its items
//   - UNT-1.7: refuses a name taken by another unit
//   - UNT-1.2: answers 404 for a foreign unit and a bad ID, 401 without a
//     session
// - DELETE /api/catalog/units/:id:
//   - UNT-1.3: writes the unit's name as the label on its items in every
//     list, checked ones too, and nulls the unit
//   - UNT-1.4: nulls the unit of products
//   - UNT-1.3: leaves the items of another workspace and other units alone
//   - UNT-1.3: an item that picks the unit while it is deleted waits, then
//     gets the label
//   - UNT-1.3: finds an upper-case ID; answers 404 for a foreign unit and a
//     bad ID, 401 without a session

import { randomUUID } from "node:crypto";
import { apiErrorSchema, type CatalogUnit } from "@szop/shared";
import { and, count, eq, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../app.ts";
import { lockWorkspace } from "./categories.ts";
import { listItems, units } from "../db/schema.ts";
import { testCatalog } from "../test/catalog.ts";
import { testConfig } from "../test/config.ts";
import { useTestDatabase } from "../test/database.ts";
import { testRedis } from "../test/redis.ts";
import { sameOrigin } from "../test/auth.ts";
import { twoWorkspaces, type Guest } from "../test/workspaces.ts";

const litre = "00000000-0000-5000-8000-000000000004";
const oatMilk = "00000000-0000-5000-8000-000000000003";
// Seed IDs hold only digits; an upper-case lookup needs letters.
const lettered = "abcdef00-0000-4000-8000-00000000000a";

describe("the unit routes", () => {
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

  // Until a session of this test's database waits for a lock; other workers
  // use other databases.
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

  const create = (
    guest: Guest,
    name: string,
    step = 1000,
    id: string = randomUUID(),
  ) =>
    guest.inject({
      method: "POST",
      url: "/api/catalog/units",
      payload: { id, name, step },
    });
  const change = (guest: Guest, id: string, body: object) =>
    guest.inject({
      method: "PATCH",
      url: `/api/catalog/units/${id}`,
      payload: body,
    });
  // No body, so no JSON content type.
  const noBody = {
    "sec-fetch-site": sameOrigin["sec-fetch-site"],
    origin: sameOrigin.origin,
  };
  const remove = (guest: Guest, id: string) =>
    app.inject({
      method: "DELETE",
      url: `/api/catalog/units/${id}`,
      headers: { ...noBody, cookie: guest.cookie },
    });
  const errorOf = (response: { json: () => unknown }) =>
    apiErrorSchema.parse(response.json()).error;
  const idOf = async (response: Promise<{ json: () => unknown }>) =>
    ((await response).json() as CatalogUnit).id;
  const rowCount = async (guest: Guest) =>
    (
      await database.db
        .select({ n: count() })
        .from(units)
        .where(eq(units.workspaceId, guest.context.workspaceId))
    )[0]?.n;
  const catalogOf = async (guest: Guest) =>
    (await guest.inject({ method: "GET", url: "/api/catalog" })).json<{
      units: CatalogUnit[];
      products: { id: string; unitId: string | null }[];
    }>();
  const unauthorized = (method: "POST" | "PATCH" | "DELETE", url: string) =>
    app.inject({
      method,
      url,
      headers: noBody,
      ...(method === "DELETE"
        ? {}
        : { payload: { id: randomUUID(), name: "x", step: 1000 } }),
    });

  const makeList = async (guest: Guest) => {
    const id = randomUUID();
    await guest.inject({
      method: "POST",
      url: "/api/lists",
      payload: { id, name: "L" },
    });
    return id;
  };
  const addItem = async (
    guest: Guest,
    listId: string,
    unitId: string | null,
    checkedAt: string | null = null,
  ) => {
    const id = randomUUID();
    const response = await guest.inject({
      method: "POST",
      url: `/api/lists/${listId}/items`,
      payload: { id, name: "Thing", unitId, checkedAt },
    });
    expect(response.statusCode).toBe(201);
    return id;
  };
  const rowOf = async (id: string) =>
    (
      await database.db.execute<{
        unit_id: string | null;
        unit_label: string | null;
      }>(sql`SELECT unit_id, unit_label FROM list_items WHERE id = ${id}`)
    ).rows[0];

  describe("POST", () => {
    it("UNT-1.2: answers 201 and the catalog lists the unit", async () => {
      const response = await create(a, "pack", 2000);

      expect(response.statusCode).toBe(201);
      expect(response.json()).toMatchObject({ name: "pack", step: 2000 });
      expect((await catalogOf(a)).units.map((u) => u.name)).toContain("pack");
    });

    it("UNT-1.2: answers 200 for the same ID, in upper case too, and keeps one row", async () => {
      const id = randomUUID();
      const first = await create(a, "pack", 1000, id);
      const again = await create(a, "Other", 5000, id.toUpperCase());

      expect(again.statusCode).toBe(200);
      expect(again.json()).toEqual(first.json());
      expect(await rowCount(a)).toBe(2);
    });

    it('UNT-1.7: refuses "KG" beside "kg" with its message', async () => {
      expect((await create(a, "kg")).statusCode).toBe(201);
      const response = await create(a, "KG");

      expect(response.statusCode).toBe(409);
      expect(errorOf(response)).toEqual({
        code: "name_taken",
        message: "A unit named kg already exists.",
      });
    });

    it("LIM-1.6: refuses the 51st unit", async () => {
      await database.db.insert(units).values(
        Array.from({ length: 49 }, (_, i) => ({
          workspaceId: a.context.workspaceId,
          id: randomUUID(),
          name: `Filler ${String(i)}`,
        })),
      );
      const response = await create(a, "One too many");

      expect(response.statusCode).toBe(409);
      expect(errorOf(response)).toEqual({
        code: "quota_exceeded",
        message:
          "You have 50 units, the most a workspace can hold. Delete one to add another.",
      });
      expect(await rowCount(a)).toBe(50);
    });

    it("LIM-1.6: waits for the workspace lock", async () => {
      expect(await waitsForTheLock(a, () => create(a, "crate"))).toBe(201);
    });

    it("refuses an empty name with 400", async () => {
      const response = await create(a, "");

      expect(response.statusCode).toBe(400);
      expect(errorOf(response).code).toBe("invalid_input");
    });

    it("answers 401 without a session", async () => {
      expect(
        (await unauthorized("POST", "/api/catalog/units")).statusCode,
      ).toBe(401);
    });

    it("UNT-1.7: a name taken by a write that commits meanwhile is 409 name_taken", async () => {
      let response: Awaited<ReturnType<typeof create>> | undefined;
      let pending: Promise<unknown> = Promise.resolve();

      await database.db.transaction(async (tx) => {
        await tx.insert(units).values({
          workspaceId: a.context.workspaceId,
          id: randomUUID(),
          name: "Box",
          step: 1000,
        });
        pending = create(a, "Box").then((r) => (response = r));
        await waitForALockWait();
        expect(response).toBeUndefined();
      });
      await pending;
      if (!response) throw new Error("The create did not answer");

      expect(response.statusCode).toBe(409);
      expect(errorOf(response)).toEqual({
        code: "name_taken",
        message: "A unit named Box already exists.",
      });
    });
  });

  describe("PATCH", () => {
    it("UNT-1.2: renames a unit and changes its step", async () => {
      const renamed = await change(a, litre, { name: "litre" });
      const stepped = await change(a, litre, { step: 250 });

      expect(renamed.statusCode).toBe(200);
      expect(renamed.json()).toEqual({ id: litre, name: "litre", step: 1000 });
      expect(stepped.json()).toEqual({ id: litre, name: "litre", step: 250 });
    });

    it("UNT-1.7: a name taken by a write that commits meanwhile is 409 name_taken", async () => {
      let response: Awaited<ReturnType<typeof change>> | undefined;
      let pending: Promise<unknown> = Promise.resolve();

      await database.db.transaction(async (tx) => {
        await tx.insert(units).values({
          workspaceId: a.context.workspaceId,
          id: randomUUID(),
          name: "Box",
          step: 1000,
        });
        pending = change(a, litre, { name: "Box" }).then((r) => (response = r));
        await waitForALockWait();
        expect(response).toBeUndefined();
      });
      await pending;
      if (!response) throw new Error("The rename did not answer");

      expect(response.statusCode).toBe(409);
      expect(errorOf(response)).toEqual({
        code: "name_taken",
        message: "A unit named Box already exists.",
      });
    });

    it("refuses an empty name with 400", async () => {
      const response = await change(a, litre, { name: "" });

      expect(response.statusCode).toBe(400);
      expect(errorOf(response).code).toBe("invalid_input");
    });

    it("UNT-1.2: finds a unit by its upper-case ID", async () => {
      await create(a, "crate", 1000, lettered);
      const response = await change(a, lettered.toUpperCase(), { step: 500 });

      expect(response.json()).toMatchObject({ id: lettered, step: 500 });
    });

    it("UNT-1.2: takes its own name in another case", async () => {
      const response = await change(a, litre, { name: "L" });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({ name: "L" });
    });

    it("UNT-1.7: refuses a name taken by another unit", async () => {
      await create(a, "kg");
      const other = await idOf(create(a, "pack"));
      const response = await change(a, other, { name: "KG" });

      expect(response.statusCode).toBe(409);
      expect(errorOf(response)).toEqual({
        code: "name_taken",
        message: "A unit named kg already exists.",
      });
    });

    it("UNT-1.2: a renamed unit writes no label", async () => {
      const listId = await makeList(a);
      const item = await addItem(a, listId, litre);
      await change(a, litre, { name: "litre" });

      expect(await rowOf(item)).toEqual({ unit_id: litre, unit_label: null });
      const row = await database.db
        .select({ name: units.name })
        .from(units)
        .where(
          and(
            eq(units.id, litre),
            eq(units.workspaceId, a.context.workspaceId),
          ),
        );
      expect(row[0]?.name).toBe("litre");
    });

    it("UNT-1.2: answers 404 for a foreign unit and a bad ID, 401 without a session", async () => {
      const mine = await idOf(create(b, "pack"));

      expect((await change(a, mine, { name: "x" })).statusCode).toBe(404);
      const malformed = await change(a, "nope", { name: "x" });
      expect(malformed.statusCode).toBe(404);
      expect(errorOf(malformed)).toEqual({
        code: "not_found",
        message: "Not found",
      });
      expect(
        (await unauthorized("PATCH", `/api/catalog/units/${litre}`)).statusCode,
      ).toBe(401);
    });
  });

  describe("DELETE", () => {
    it("UNT-1.3: writes the unit's name as the label on its items in every list, checked ones too, and nulls the unit", async () => {
      const pack = await idOf(create(a, "pack"));
      const first = await addItem(a, await makeList(a), pack);
      const checked = await addItem(
        a,
        await makeList(a),
        pack,
        "2026-11-06T10:00:00.000Z",
      );
      const response = await remove(a, pack);

      expect(response.statusCode).toBe(204);
      expect(await rowOf(first)).toEqual({ unit_id: null, unit_label: "pack" });
      expect(await rowOf(checked)).toEqual({
        unit_id: null,
        unit_label: "pack",
      });
      expect((await catalogOf(a)).units.map((u) => u.id)).not.toContain(pack);
    });

    it("UNT-1.4: nulls the unit of products", async () => {
      expect((await remove(a, litre)).statusCode).toBe(204);
      const oat = (await catalogOf(a)).products.find((p) => p.id === oatMilk);

      expect(oat).toMatchObject({ unitId: null });
    });

    it("UNT-1.3: leaves the items of another workspace and other units alone", async () => {
      const pack = await idOf(create(a, "pack"));
      const other = await idOf(create(a, "box"));
      const mine = await addItem(a, await makeList(a), other);
      const theirs = await addItem(b, await makeList(b), litre);
      await remove(a, pack);
      await remove(a, litre);

      expect(await rowOf(mine)).toEqual({ unit_id: other, unit_label: null });
      expect(await rowOf(theirs)).toEqual({ unit_id: litre, unit_label: null });
    });

    it("UNT-1.3: an item that picks the unit while it is deleted waits, then gets the label", async () => {
      const pack = await idOf(create(a, "pack"));
      const listId = await makeList(a);
      const id = randomUUID();
      let pending: Promise<unknown> = Promise.resolve();

      await database.db.transaction(async (tx) => {
        await tx.insert(listItems).values({
          workspaceId: a.context.workspaceId,
          id,
          listId,
          name: "Thing",
          unitId: pack,
        });
        pending = remove(a, pack);
        await waitForALockWait();
      });
      expect(((await pending) as { statusCode: number }).statusCode).toBe(204);

      expect(await rowOf(id)).toEqual({ unit_id: null, unit_label: "pack" });
    });

    it("UNT-1.3: finds an upper-case ID; answers 404 for a foreign unit and a bad ID, 401 without a session", async () => {
      const theirs = await idOf(create(b, "pack"));

      expect((await remove(a, theirs)).statusCode).toBe(404);
      expect((await remove(a, "nope")).statusCode).toBe(404);
      await create(a, "crate", 1000, lettered);
      expect((await remove(a, lettered.toUpperCase())).statusCode).toBe(204);
      expect(
        (await unauthorized("DELETE", `/api/catalog/units/${litre}`))
          .statusCode,
      ).toBe(401);
      expect(await rowCount(b)).toBe(2);
    });
  });
});
