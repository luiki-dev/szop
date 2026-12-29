// What is tested: the saved orders of the categories (orders.ts) and the
// positions route of categories.ts, through the real app: saving, saving over,
// renaming, the quota and the unique name, assigning an order to lists and
// templates, what the lists and templates answer, and deleting.
//
// Cases:
// - CAT-4.1: saves every position under a name, repeats idempotently, waits
//   for the workspace lock
// - CAT-4.1: saves over an order (positions replaced) and renames it
// - CAT-4.5: the 101st order is refused; "lidl" beside "Lidl" is refused on
//   create and rename; another workspace may use the name
// - CAT-4.2: PUT positions writes only when the IDs are exactly the
//   categories, else 409 order_stale
// - CAT-4.3: assigns one order to one list, a template and many lists; an
//   archived list refuses the whole batch; an unknown order is 404
// - CAT-4.3: the list and the template answer categoryOrder with positions
// - CAT-4.4: deleting returns lists and templates to null, and GET counts them
// - Review Focus 4: a deleted category leaves the saved order, a later one is
//   not in it
// - CAT-4.2: GET one order answers its name and positions as the positions
//   PUT takes them; a missing or foreign order is 404
// - a foreign order is 404 and every other address needs a session
// - CAT-4.1: a visitor without a session has no saved orders
// - CAT-4.1: a user without a workspace has no orders and nothing to change
// - CAT-4.1: an order saved with no categories has no positions
// - CAT-4.1: a rename keeps the positions
// - CAT-4.1: saving over sets updated_at
// - CAT-4.5: a name another workspace holds in another letter case is not
//   quoted; a repeated ID at the full quota answers the stored order
// - CAT-4.3: an unknown order is 404 even when no given list exists
// - CAT-4.1: a rename or a create with a bad body is 400
// - CAT-4.3: a bad body of the assign route is 400; with no workspace, clearing
//   passes and setting is 404

import { randomUUID } from "node:crypto";
import {
  apiErrorSchema,
  categoryOrderPositionsSchema,
  categoryOrderSchema,
  listWithItemsSchema,
  templateWithItemsSchema,
} from "@szop/shared";
import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../app.ts";
import { sameOrigin, signIn } from "../test/auth.ts";
import { testCatalog } from "../test/catalog.ts";
import { testConfig } from "../test/config.ts";
import { useTestDatabase } from "../test/database.ts";
import { testRedis } from "../test/redis.ts";
import { type Guest, twoWorkspaces } from "../test/workspaces.ts";
import { lockWorkspace } from "./categories.ts";

const dairy = "00000000-0000-5000-8000-000000000001";
const milk = "00000000-0000-5000-8000-000000000002";

describe("the saved orders routes", () => {
  const database = useTestDatabase();
  let app: FastifyInstance;
  let one: Guest;
  let two: Guest;

  const build = (limits: { categoryOrders?: number } = {}) =>
    buildApp({
      config: testConfig({ limits }),
      db: database.db,
      catalog: testCatalog,
      redis: testRedis(),
    });

  beforeEach(async () => {
    app = build();
    [one, two] = await twoWorkspaces(app, database.db, testCatalog);
  });

  afterEach(async () => {
    await app.close();
  });

  // No body, so no JSON content type (Fastify refuses an empty JSON body).
  const remove = (guest: Guest, url: string) =>
    app.inject({
      method: "DELETE",
      url,
      headers: {
        "sec-fetch-site": sameOrigin["sec-fetch-site"],
        origin: sameOrigin.origin,
        cookie: guest.cookie,
      },
    });
  const save = (guest: Guest, name = "Lidl", id: string = randomUUID()) =>
    guest.inject({
      method: "POST",
      url: "/api/catalog/orders",
      payload: { id, name },
    });
  const saved = async (guest: Guest, name = "Lidl") => {
    const id = randomUUID();
    expect((await save(guest, name, id)).statusCode).toBe(201);
    return id;
  };
  const orders = async (guest: Guest) =>
    categoryOrderSchema
      .array()
      .parse(
        (
          await guest.inject({ method: "GET", url: "/api/catalog/orders" })
        ).json<{ orders: unknown }>().orders,
      );
  const patchOrder = (guest: Guest, id: string, payload: object) =>
    guest.inject({
      method: "PATCH",
      url: `/api/catalog/orders/${id}`,
      payload,
    });
  const putPositions = (guest: Guest, ids: string[]) =>
    guest.inject({
      method: "PUT",
      url: "/api/catalog/categories/positions",
      payload: { positions: ids.map((id, position) => ({ id, position })) },
    });
  const newCategory = async (guest: Guest, name: string) => {
    const id = randomUUID();
    const response = await guest.inject({
      method: "POST",
      url: "/api/catalog/categories",
      payload: { id, name, parentId: null },
    });
    expect(response.statusCode).toBe(201);
    return id;
  };
  const makeList = async (guest: Guest) => {
    const id = randomUUID();
    await guest.inject({
      method: "POST",
      url: "/api/lists",
      payload: { id, name: "Weekly" },
    });
    return id;
  };
  const makeTemplate = async (guest: Guest) => {
    const id = randomUUID();
    await guest.inject({
      method: "POST",
      url: "/api/templates",
      payload: { id, name: "Weekly" },
    });
    return id;
  };
  const assign = (
    guest: Guest,
    ids: string[],
    categoryOrderId: string | null,
  ) =>
    guest.inject({
      method: "POST",
      url: "/api/lists/category-order",
      payload: { ids, categoryOrderId },
    });
  const readList = async (guest: Guest, id: string) =>
    listWithItemsSchema.parse(
      (await guest.inject({ method: "GET", url: `/api/lists/${id}` })).json(),
    );
  const errorOf = (response: { json: () => unknown }) =>
    apiErrorSchema.parse(response.json()).error;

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

  it("CAT-4.1: saves every position under the name and answers the counts", async () => {
    const id = randomUUID();
    // Distinct positions, so a copy cannot be told from zeros.
    await putPositions(one, [milk, dairy]);
    const response = await save(one, "Lidl", id);

    expect(response.statusCode).toBe(201);
    expect(response.json()).toEqual({
      id,
      name: "Lidl",
      listCount: 0,
      templateCount: 0,
    });
    const listId = await makeList(one);
    await assign(one, [listId], id);
    expect((await readList(one, listId)).categoryOrder?.positions).toEqual({
      [milk]: 0,
      [dairy]: 1,
    });
  });

  it("CAT-4.1: a repeated ID answers the stored order and keeps its name", async () => {
    const id = await saved(one, "Lidl");
    const again = await save(one, "Other", id);

    expect(again.statusCode).toBe(200);
    expect(again.json()).toMatchObject({ id, name: "Lidl" });
    expect(await orders(one)).toHaveLength(1);
  });

  it("CAT-4.1: waits for the workspace lock", async () => {
    expect(await waitsForTheLock(one, () => save(one))).toBe(201);
  });

  it("CAT-4.1: saving over replaces the positions, and waits for the lock", async () => {
    const id = await saved(one);
    const listId = await makeList(one);
    await assign(one, [listId], id);
    const later = await newCategory(one, "Bread");
    await putPositions(one, [later, dairy, milk]);

    const response = await waitsForTheLock(one, () =>
      patchOrder(one, id, { overwrite: true }),
    );

    expect(response).toBe(200);
    expect((await readList(one, listId)).categoryOrder?.positions).toEqual({
      [later]: 0,
      [dairy]: 1,
      [milk]: 2,
    });
  });

  it("CAT-4.1: renames, and a rename to another case of its own name passes", async () => {
    const id = await saved(one, "Lidl");
    const renamed = await patchOrder(one, id, { name: "LIDL" });

    expect(renamed.statusCode).toBe(200);
    expect(renamed.json()).toMatchObject({ id, name: "LIDL" });
    expect((await orders(one)).map((o) => o.name)).toEqual(["LIDL"]);
  });

  it("CAT-4.1: lists the orders by name with the counts of lists and templates", async () => {
    const zed = await saved(one, "Zabka");
    await saved(one, "Biedronka");
    const listId = await makeList(one);
    const templateId = await makeTemplate(one);
    await assign(one, [listId], zed);
    await one.inject({
      method: "PATCH",
      url: `/api/templates/${templateId}`,
      payload: { categoryOrderId: zed },
    });

    expect(await orders(one)).toMatchObject([
      { name: "Biedronka", listCount: 0, templateCount: 0 },
      { name: "Zabka", listCount: 1, templateCount: 1 },
    ]);
  });

  it("CAT-4.5: the name is unique in any letter case, on create and rename", async () => {
    const id = await saved(one, "Lidl");
    const other = await saved(one, "Biedronka");

    const create = await save(one, "lidl");
    expect(create.statusCode).toBe(409);
    expect(create.json()).toMatchObject({
      error: {
        code: "name_taken",
        message: "A saved order named Lidl already exists.",
      },
    });
    const rename = await patchOrder(one, other, { name: "lidl" });
    expect(rename.statusCode).toBe(409);
    expect(errorOf(rename).code).toBe("name_taken");
    expect((await save(two, "Lidl")).statusCode).toBe(201);
    expect(await orders(one)).toHaveLength(2);
    expect(id).not.toBe(other);
  });

  it("CAT-4.5: a name another workspace holds in another letter case is not quoted", async () => {
    await saved(two, "LIDL");
    await saved(one, "Lidl");

    const clash = await save(one, "lidl");

    expect(errorOf(clash).message).toBe(
      "A saved order named Lidl already exists.",
    );
  });

  it("CAT-4.5: the order over the limit is refused with the message and leaves none", async () => {
    await app.close();
    app = build({ categoryOrders: 2 });
    [one] = await twoWorkspaces(app, database.db, testCatalog);
    await saved(one, "A");
    await saved(one, "B");

    const third = await save(one, "C");

    expect(third.statusCode).toBe(409);
    expect(third.json()).toMatchObject({
      error: {
        code: "quota_exceeded",
        message:
          "You've reached the limit of 2 saved orders. Delete some to make room.",
      },
    });
    expect(await orders(one)).toHaveLength(2);
  });

  it("CAT-4.5: a repeated ID at the full quota answers the stored order", async () => {
    await app.close();
    app = build({ categoryOrders: 1 });
    [one] = await twoWorkspaces(app, database.db, testCatalog);
    const id = await saved(one, "A");

    const again = await save(one, "B", id);

    expect(again.statusCode).toBe(200);
    expect(again.json()).toMatchObject({ id, name: "A" });
  });

  it("CAT-4.2: PUT positions writes the positions when the IDs are exactly the categories", async () => {
    const response = await putPositions(one, [milk, dairy]);

    expect(response.statusCode).toBe(204);
    const catalog = (
      await one.inject({ method: "GET", url: "/api/catalog" })
    ).json<{ categories: { id: string; position: number }[] }>();
    expect(
      Object.fromEntries(catalog.categories.map((c) => [c.id, c.position])),
    ).toEqual({ [milk]: 0, [dairy]: 1 });
    expect(
      await waitsForTheLock(one, () => putPositions(one, [dairy, milk])),
    ).toBe(204);
  });

  it("CAT-4.2: a missing, extra or foreign ID is 409 order_stale and writes nothing", async () => {
    const foreign = await newCategory(two, "Bread");
    const extra = randomUUID();
    for (const ids of [[dairy], [milk, dairy, extra], [milk, foreign]]) {
      const response = await putPositions(one, ids);
      expect(response.statusCode).toBe(409);
      expect(errorOf(response).code).toBe("order_stale");
    }
    const catalog = (
      await one.inject({ method: "GET", url: "/api/catalog" })
    ).json<{ categories: { id: string; position: number }[] }>();
    expect(catalog.categories.every((c) => c.position === 0)).toBe(true);
  });

  it("CAT-4.3: assigns one order to a list and to a template and clears it with null", async () => {
    const id = await saved(one);
    const listId = await makeList(one);
    const templateId = await makeTemplate(one);

    expect((await assign(one, [listId], id)).statusCode).toBe(204);
    await one.inject({
      method: "PATCH",
      url: `/api/templates/${templateId}`,
      payload: { categoryOrderId: id },
    });

    const list = await readList(one, listId);
    expect(list.categoryOrderId).toBe(id);
    expect(list.categoryOrder).toEqual({
      id,
      name: "Lidl",
      positions: { [dairy]: 0, [milk]: 0 },
    });
    const template = templateWithItemsSchema.parse(
      (
        await one.inject({ method: "GET", url: `/api/templates/${templateId}` })
      ).json(),
    );
    expect(template.categoryOrder).toMatchObject({ id, name: "Lidl" });

    await assign(one, [listId], null);
    expect((await readList(one, listId)).categoryOrder).toBeNull();
  });

  it("CAT-4.3: assigns one order to many lists, skipping unknown IDs", async () => {
    const id = await saved(one);
    const a = await makeList(one);
    const b = await makeList(one);

    const response = await assign(one, [a, b, randomUUID()], id);

    expect(response.statusCode).toBe(204);
    expect((await readList(one, a)).categoryOrderId).toBe(id);
    expect((await readList(one, b)).categoryOrderId).toBe(id);
  });

  it("CAT-4.3: an archived list refuses the whole batch with list_archived", async () => {
    const id = await saved(one);
    const active = await makeList(one);
    const archived = await makeList(one);
    await one.inject({
      method: "PATCH",
      url: `/api/lists/${archived}`,
      payload: { archived: true },
    });

    const response = await assign(one, [active, archived], id);

    expect(response.statusCode).toBe(409);
    expect(errorOf(response)).toEqual({
      code: "list_archived",
      message: "This list is archived. Unarchive it to change it.",
    });
    expect((await readList(one, active)).categoryOrderId).toBeNull();
  });

  it("CAT-4.3: a body with no IDs, a repeated ID or an order that is no UUID is 400", async () => {
    const id = randomUUID();
    const listId = await makeList(one);

    for (const payload of [
      { ids: [], categoryOrderId: null },
      { ids: [listId, listId], categoryOrderId: null },
      { ids: [listId], categoryOrderId: "lidl" },
      { ids: [listId] },
    ]) {
      const response = await one.inject({
        method: "POST",
        url: "/api/lists/category-order",
        payload,
      });
      expect(response.statusCode).toBe(400);
    }
    expect((await readList(one, listId)).categoryOrderId).not.toBe(id);
  });

  it("CAT-4.3: a user without a workspace clears an order with 204 and cannot set one", async () => {
    const cookie = await signIn(app);
    const set = (categoryOrderId: string | null) =>
      app.inject({
        method: "POST",
        url: "/api/lists/category-order",
        headers: { ...sameOrigin, cookie },
        payload: { ids: [randomUUID()], categoryOrderId },
      });

    expect((await set(null)).statusCode).toBe(204);
    const refused = await set(randomUUID());
    expect(refused.statusCode).toBe(404);
    expect(errorOf(refused)).toEqual({
      code: "not_found",
      message: "Not found",
    });
  });

  it("CAT-4.3: an unknown or foreign order is 404 and changes nothing", async () => {
    const foreign = await saved(two);
    const listId = await makeList(one);
    for (const id of [randomUUID(), foreign]) {
      expect((await assign(one, [listId], id)).statusCode).toBe(404);
    }
    // Even when none of the given lists exists.
    expect((await assign(one, [randomUUID()], randomUUID())).statusCode).toBe(
      404,
    );
    expect((await readList(one, listId)).categoryOrderId).toBeNull();
  });

  it("CAT-4.4: deleting returns lists and templates to no order", async () => {
    const id = await saved(one);
    const listId = await makeList(one);
    const templateId = await makeTemplate(one);
    await assign(one, [listId], id);
    await one.inject({
      method: "PATCH",
      url: `/api/templates/${templateId}`,
      payload: { categoryOrderId: id },
    });
    expect(await orders(one)).toMatchObject([
      { listCount: 1, templateCount: 1 },
    ]);

    const response = await remove(one, `/api/catalog/orders/${id}`);

    expect(response.statusCode).toBe(204);
    expect(await orders(one)).toEqual([]);
    expect((await readList(one, listId)).categoryOrder).toBeNull();
    const template = templateWithItemsSchema.parse(
      (
        await one.inject({ method: "GET", url: `/api/templates/${templateId}` })
      ).json(),
    );
    expect(template.categoryOrderId).toBeNull();
    expect((await remove(one, `/api/catalog/orders/${id}`)).statusCode).toBe(
      404,
    );
  });

  it("Review Focus 4: a deleted category leaves the order, a later one is not in it", async () => {
    const id = await saved(one);
    const listId = await makeList(one);
    await assign(one, [listId], id);
    const later = await newCategory(one, "Bread");
    await remove(one, `/api/catalog/categories/${milk}`);

    const { positions } = (await readList(one, listId)).categoryOrder ?? {};

    expect(positions).toEqual({ [dairy]: 0 });
    expect(positions).not.toHaveProperty(later);
  });

  it("CAT-4.2: reads one order with its positions, 404 when missing or foreign", async () => {
    const id = await saved(one, "Lidl");
    const foreign = await saved(two);

    const read = await one.inject({
      method: "GET",
      url: `/api/catalog/orders/${id}`,
    });
    expect(read.statusCode).toBe(200);
    const body = categoryOrderPositionsSchema.parse(read.json());
    expect(body.name).toBe("Lidl");
    const current = await one.inject({
      method: "GET",
      url: "/api/catalog",
    });
    const categories = current.json<{ categories: { id: string }[] }>()
      .categories;
    expect(body.positions.map((p) => p.id).sort()).toEqual(
      categories.map((c) => c.id).sort(),
    );
    expect(
      Object.fromEntries(body.positions.map((p) => [p.id, p.position])),
    ).toEqual({
      [dairy]: 0,
      [milk]: 0,
    });
    for (const missing of [randomUUID(), foreign, "not-a-uuid"]) {
      const response = await one.inject({
        method: "GET",
        url: `/api/catalog/orders/${missing}`,
      });
      expect(response.statusCode).toBe(404);
      expect(errorOf(response)).toEqual({
        code: "not_found",
        message: "Not found",
      });
    }
  });

  it("a foreign order is 404 on rename and delete", async () => {
    const foreign = await saved(two);

    expect((await patchOrder(one, foreign, { name: "X" })).statusCode).toBe(
      404,
    );
    expect(
      (await remove(one, `/api/catalog/orders/${foreign}`)).statusCode,
    ).toBe(404);
    expect(await orders(two)).toHaveLength(1);
  });

  it("CAT-4.1: a visitor without a session has no saved orders", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/api/catalog/orders",
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ orders: [] });
  });

  it("every other address is 401 without a session, and a bad body is 400", async () => {
    const id = randomUUID();
    const position = { positions: [{ id, position: 0 }] };
    const forms = [
      ["POST", "/api/catalog/orders", { id, name: "x" }],
      ["GET", `/api/catalog/orders/${id}`],
      ["PATCH", `/api/catalog/orders/${id}`, { name: "x" }],
      ["DELETE", `/api/catalog/orders/${id}`],
      ["PUT", "/api/catalog/categories/positions", position],
      [
        "POST",
        "/api/lists/category-order",
        { ids: [id], categoryOrderId: null },
      ],
    ] as const;
    for (const [method, url, payload] of forms) {
      const response = await app.inject({
        method,
        url,
        headers:
          payload === undefined
            ? {
                "sec-fetch-site": sameOrigin["sec-fetch-site"],
                origin: sameOrigin.origin,
              }
            : sameOrigin,
        payload,
      });
      expect(response.statusCode).toBe(401);
      expect(errorOf(response)).toEqual({
        code: "unauthorized",
        message: "Sign-in required",
      });
    }
    expect((await save(one, "")).statusCode).toBe(400);
  });

  it("CAT-4.1: a user without a workspace has no orders and nothing to read, rename or delete", async () => {
    const cookie = await signIn(app);
    const as = (method: "GET" | "PATCH" | "DELETE", url: string) =>
      app.inject({
        method,
        url,
        headers:
          method === "PATCH"
            ? { ...sameOrigin, cookie }
            : {
                "sec-fetch-site": sameOrigin["sec-fetch-site"],
                origin: sameOrigin.origin,
                cookie,
              },
        ...(method === "PATCH" ? { payload: { name: "X" } } : {}),
      });
    const url = `/api/catalog/orders/${randomUUID()}`;

    const all = await as("GET", "/api/catalog/orders");
    expect(all.statusCode).toBe(200);
    expect(all.json()).toEqual({ orders: [] });
    for (const method of ["GET", "PATCH", "DELETE"] as const) {
      const response = await as(method, url);
      expect(response.statusCode).toBe(404);
      expect(errorOf(response)).toEqual({
        code: "not_found",
        message: "Not found",
      });
    }
  });

  it("CAT-4.1: an order saved with no categories answers 201 and has no positions", async () => {
    await database.db.execute(
      sql`DELETE FROM categories WHERE workspace_id = ${one.context.workspaceId}`,
    );

    const id = randomUUID();
    const response = await save(one, "Empty", id);

    expect(response.statusCode).toBe(201);
    const read = await one.inject({
      method: "GET",
      url: `/api/catalog/orders/${id}`,
    });
    expect(categoryOrderPositionsSchema.parse(read.json()).positions).toEqual(
      [],
    );
  });

  it("CAT-4.1: a rename keeps the positions", async () => {
    const id = await saved(one, "Lidl");
    const listId = await makeList(one);
    await assign(one, [listId], id);
    const later = await newCategory(one, "Bread");
    await putPositions(one, [later, dairy, milk]);

    const renamed = await patchOrder(one, id, { name: "Aldi" });

    expect(renamed.statusCode).toBe(200);
    expect(renamed.json()).toMatchObject({ id, name: "Aldi" });
    expect((await readList(one, listId)).categoryOrder?.positions).toEqual({
      [dairy]: 0,
      [milk]: 0,
    });
  });

  it("CAT-4.1: saving over sets updated_at, and the order shows when it was saved", async () => {
    const id = await saved(one);
    const stamp = async () =>
      (
        await database.db.execute<{ u: string }>(
          sql`SELECT updated_at::text AS u FROM category_orders WHERE id = ${id}`,
        )
      ).rows[0]?.u;
    const before = await stamp();
    await new Promise((resolve) => setTimeout(resolve, 5));

    await patchOrder(one, id, { overwrite: true });

    expect(await stamp()).not.toBe(before);
  });

  it("CAT-4.1: a rename with no field, an empty name or overwrite false is 400", async () => {
    const id = await saved(one, "Lidl");

    for (const payload of [{}, { name: "" }, { overwrite: false }]) {
      const response = await patchOrder(one, id, payload);
      expect(response.statusCode).toBe(400);
    }
    expect((await orders(one)).map((o) => o.name)).toEqual(["Lidl"]);
  });
});
