// What is tested: the catalog routes (routes.ts): who gets the default catalog
// and who their own copy, how often each product is listed, and creating,
// changing and deleting a product.
//
// Cases:
// - GET /api/catalog:
//   - PRD-2.1, ACC-1.2: answers GET /api/catalog with the catalog
//   - ACC-5.4: answers a new guest, with and without a workspace, in EUR
//   - ACC-5.4: a first change in pl, uk and en makes a workspace in PLN, UAH
//     and EUR, and a visitor's catalog answers the same
//   - ACC-1.3: sets no cookie
//   - UNT-1.8: gives a visitor the seed's units in alphabetical order
//   - ACC-1.2: is read-only, POST, PUT and DELETE answer 404 [Not found]
//   - answers a catalog that breaks the schema with a generic 500
//   - ACC-1.3: a session without a workspace gets the seed and no cookie
//   - ACC-3.8: a cookie whose session row was deleted answers 401 session_ended
//   - serves each workspace its own copy
//   - serves an empty catalog to a workspace whose rows are gone
//   - ACC-1.9: a workspace keeps the catalog it was created with after the seed
//     changes
//   - CAT-5.1: answers the starting icon of a category, and no icon, with and
//     without a workspace
// - timesListed:
//   - PRD-3.1: counts the items of that name on all lists, checked or not,
//     whatever the case
//   - PRD-3.1: leaves out other users' items and a visitor's seed
// - POST /api/catalog/products:
//   - PRD-1.1: answers 201 [Created] with the product
//   - PRD-1.1: answers 200 [OK] with the stored product for the same ID, and
//     keeps one row
//   - PRD-1.1: answers 200 for the same ID whose name is taken by another
//   - PRD-1.1: answers 200 for the same ID whose category is gone
//   - PRD-1.1: two creates with the same ID at once give one 201, one 200,
//     and with different names both answer the stored product
//   - PRD-1.1: a repeated ID refused by the name's index answers 200
//   - PRD-1.5: a taken name is 409 also when another user has the ID
//   - PRD-1.5: two creates with one name and different IDs at once give one
//     201 and one 409 `name_taken`, and one row
//   - PRD-1.5: refuses a name that differs in case with 409 [Conflict]
//     `name_taken`, naming the stored one
//   - answers 404 [Not found] for a foreign or missing category or unit
//   - a taken name with a foreign category is refused and stores nothing
//   - keeps IDs apart per workspace: an ID of another user's product is free
//     here and shows nothing of theirs
//   - answers 401 [Unauthorized] without a session
//   - gives a user without a workspace one, with the product
//   - LIM-1.4: refuses a product over the quota with 409 `quota_exceeded`
// - PATCH /api/catalog/products/:id:
//   - PRD-1.2: changes only the given fields
//   - PRD-1.2: lets a user without a workspace change a seed product
//   - PRD-1.5: refuses a taken name with 409 `name_taken`, but takes its own
//     name in another case
//   - answers 404 for another user's product, a foreign or missing category
//     and a bad ID
//   - answers 401 without a session
// - DELETE /api/catalog/products/:id:
//   - PRD-1.2: answers 204 [No Content], then 404, and the ID can be created
//     again
//   - PRD-1.2: lets a user without a workspace delete a seed product
//   - answers 404 for another user's product and 401 without a session
// - PRD-3.1, PRD-1.2: an item made from a product is unchanged after the
//   product is changed and deleted

import {
  apiErrorSchema,
  catalogResponseSchema,
  type Catalog,
  type CatalogProduct,
} from "@szop/shared";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../app.ts";
import { sameOrigin, signIn } from "../test/auth.ts";
import { testSeed, testCatalog } from "../test/catalog.ts";
import { testConfig } from "../test/config.ts";
import { refuseNames, useTestDatabase } from "../test/database.ts";
import { twoWorkspaces, type Guest } from "../test/workspaces.ts";
import { testRedis } from "../test/redis.ts";

describe("GET /api/catalog", () => {
  const database = useTestDatabase();
  let app: FastifyInstance;

  afterEach(async () => {
    await app.close();
  });

  function start(catalog = testCatalog): FastifyInstance {
    app = buildApp({
      config: testConfig(),
      db: database.db,
      catalog,
      redis: testRedis(),
    });
    return app;
  }

  it.each([
    ["pl", "PLN"],
    ["uk", "UAH"],
    ["en", "EUR"],
  ])(
    "ACC-5.4: a first change in %s makes a workspace in %s, and a visitor's catalog answers the same",
    async (language, currency) => {
      start();
      const headers = { "accept-language": language };
      const visitor = await app.inject({
        method: "GET",
        url: "/api/catalog",
        headers,
      });
      expect(visitor.json()).toMatchObject({ currency });

      const cookie = await signIn(app);
      const added = await app.inject({
        method: "POST",
        url: "/api/lists",
        headers: { ...sameOrigin, ...headers, cookie },
        payload: { id: randomUUID(), name: "Groceries" },
      });
      expect(added.statusCode).toBe(201);
      // Read in another language: the workspace keeps what it was made with.
      const own = await app.inject({
        method: "GET",
        url: "/api/catalog",
        headers: { cookie },
      });
      expect(own.json()).toMatchObject({ currency });
    },
  );

  it("PRD-2.1, ACC-1.2: answers GET /api/catalog with the catalog", async () => {
    const response = await start().inject({
      method: "GET",
      url: "/api/catalog",
    });

    expect(response.statusCode).toBe(200);
    expect(response.headers["content-type"]).toMatch(/^application\/json/);
    // The schema accepts the real body and drops nothing from it.
    const body: unknown = response.json();
    expect(catalogResponseSchema.parse(body)).toEqual(body);
    expect(body).toEqual({
      ...testCatalog,
      timesListed: {},
      currency: "EUR",
    });
  });

  it("CAT-5.1: answers the starting icon of a category, and no icon, with and without a workspace", async () => {
    start(testSeed);
    const [guest] = await twoWorkspaces(app, database.db, testSeed);

    for (const headers of [{}, { cookie: guest.cookie }]) {
      const response = await app.inject({
        method: "GET",
        url: "/api/catalog",
        headers,
      });
      const dairy = catalogResponseSchema
        .parse(response.json())
        .categories.find((c) => c.name === "Dairy & eggs");
      expect(dairy?.startingIcon).toBe("cheese-wedge");
      expect(dairy?.icon ?? null).toBeNull();
    }
  });

  it("ACC-5.4: answers a new guest, with and without a workspace, in EUR", async () => {
    start();
    const cookie = await signIn(app);
    const [withWorkspace] = await twoWorkspaces(app, database.db, testCatalog);

    for (const who of [cookie, withWorkspace.cookie]) {
      const response = await app.inject({
        method: "GET",
        url: "/api/catalog",
        headers: { cookie: who },
      });
      expect(response.json()).toMatchObject({ currency: "EUR" });
    }
  });

  it("UNT-1.8: gives a visitor the seed's units in alphabetical order", async () => {
    const step = 1000;
    const units = ["pcs", "kg", "g"].map((name) => ({
      id: randomUUID(),
      name,
      step,
    }));
    const response = await start({ ...testCatalog, units }).inject({
      method: "GET",
      url: "/api/catalog",
    });

    const body = response.json<{ units: { name: string }[] }>();
    expect(body.units.map((u) => u.name)).toEqual(["g", "kg", "pcs"]);
  });

  it("ACC-1.3: sets no cookie", async () => {
    const response = await start().inject({
      method: "GET",
      url: "/api/catalog",
    });

    expect(response.headers["set-cookie"]).toBeUndefined();
  });

  it.each(["POST", "PUT", "DELETE"] as const)(
    "ACC-1.2: is read-only, %s answers 404",
    async (method) => {
      const response = await start().inject({
        method,
        url: "/api/catalog",
        headers: { "sec-fetch-site": "same-origin" },
      });

      expect(response.statusCode).toBe(404);
      expect(apiErrorSchema.parse(response.json()).error.code).toBe(
        "not_found",
      );
    },
  );

  it("answers a catalog that breaks the schema with a generic 500", async () => {
    const longName = "x".repeat(101);
    const response = await start({
      ...testCatalog,
      units: [{ id: "l", name: longName, step: 1000 }],
    }).inject({ method: "GET", url: "/api/catalog" });

    expect(response.statusCode).toBe(500);
    expect(apiErrorSchema.parse(response.json())).toEqual({
      error: {
        code: "internal_error",
        message: "This isn't working right now. Try again in a few minutes.",
      },
    });
    expect(response.body).not.toContain(longName);
  });

  const get = (cookie?: string) =>
    app.inject({
      method: "GET",
      url: "/api/catalog",
      headers: cookie ? { cookie } : {},
    });

  it("ACC-1.3: a session without a workspace gets the seed and no cookie", async () => {
    start();
    const response = await get(await signIn(app));

    expect(response.json()).toEqual({
      ...testCatalog,
      timesListed: {},
      currency: "EUR",
    });
    expect(response.headers["set-cookie"]).toBeUndefined();
    const rows = await database.db.execute(
      sql`SELECT count(*)::int AS n FROM workspaces`,
    );
    expect(rows.rows[0]).toEqual({ n: 0 });
  });

  it("ACC-3.8: a cookie whose session row was deleted answers 401 session_ended", async () => {
    start();
    const cookie = await signIn(app);
    await database.db.execute(sql`DELETE FROM sessions`);

    const response = await get(cookie);

    expect(response.statusCode).toBe(401);
    expect(response.json()).toMatchObject({
      error: { code: "session_ended" },
    });
  });

  it("serves each workspace its own copy", async () => {
    start();
    const [a, b] = await twoWorkspaces(app, database.db, testCatalog);
    await database.db.execute(
      sql`UPDATE products SET name = 'Renamed' WHERE name = 'Salt' AND workspace_id = ${a.context.workspaceId}`,
    );

    const names = async (cookie: string) =>
      (await get(cookie)).json<Catalog>().products.map((p) => p.name);
    expect(await names(a.cookie)).toContain("Renamed");
    expect(await names(b.cookie)).not.toContain("Renamed");
    expect(await names(b.cookie)).toEqual(
      testCatalog.products.map((p) => p.name),
    );
  });

  it("serves an empty catalog to a workspace whose rows are gone", async () => {
    start();
    const [a] = await twoWorkspaces(app, database.db, testCatalog);
    await database.db.execute(
      sql`DELETE FROM products WHERE workspace_id = ${a.context.workspaceId}`,
    );
    await database.db.execute(
      sql`DELETE FROM categories WHERE workspace_id = ${a.context.workspaceId}`,
    );
    await database.db.execute(
      sql`DELETE FROM units WHERE workspace_id = ${a.context.workspaceId}`,
    );

    expect((await get(a.cookie)).json()).toEqual({
      units: [],
      categories: [],
      products: [],
      timesListed: {},
      currency: "EUR",
    });
  });

  it("ACC-1.9: a workspace keeps the catalog it was created with after the seed changes", async () => {
    const seedB: Catalog = {
      ...testCatalog,
      products: [
        // A renamed seed entry gets a new ID under UUIDv5.
        ...testCatalog.products.map((p, i) =>
          i === 0 ? { ...p, id: randomUUID(), name: "Renamed" } : p,
        ),
        {
          id: randomUUID(),
          name: "Extra",
          categoryId: null,
          unitId: null,
          price: null,
        },
      ],
    };
    const appA = buildApp({
      config: testConfig(),
      db: database.db,
      catalog: testCatalog,
      redis: testRedis(),
    });
    const appB = buildApp({
      config: testConfig(),
      db: database.db,
      catalog: seedB,
      redis: testRedis(),
    });
    app = appB;
    try {
      const makeList = async (target: FastifyInstance) => {
        const cookie = await signIn(target);
        const created = await target.inject({
          method: "POST",
          url: "/api/lists",
          headers: { ...sameOrigin, cookie },
          payload: { id: randomUUID(), name: "Groceries" },
        });
        expect(created.statusCode).toBe(201);
        return cookie;
      };
      const one = await makeList(appA);
      const two = await makeList(appB);

      const byId = (c: Catalog) => ({
        units: [...c.units].sort((x, y) => x.id.localeCompare(y.id)),
        // A stored row says it has no icon; the seed's has no key.
        categories: c.categories
          .map((row) => ({ icon: null, ...row }))
          .sort((x, y) => x.id.localeCompare(y.id)),
        products: [...c.products].sort((x, y) => x.id.localeCompare(y.id)),
      });
      expect(byId((await get(one)).json<Catalog>())).toEqual(byId(testCatalog));
      expect(byId((await get(two)).json<Catalog>())).toEqual(byId(seedB));
      expect(byId(testCatalog)).not.toEqual(byId(seedB));
    } finally {
      await appA.close();
    }
  });
});

describe("the products API", () => {
  const database = useTestDatabase();
  let app: FastifyInstance;
  let a: Guest;
  let b: Guest;
  const oatMilkId = "00000000-0000-5000-8000-000000000003";
  const saltId = "00000000-0000-5000-8000-000000000005";
  const dairyId = "00000000-0000-5000-8000-000000000001";
  const litreId = "00000000-0000-5000-8000-000000000004";

  beforeEach(async () => {
    app = buildApp({
      config: testConfig({ limits: { products: 4 } }),
      db: database.db,
      catalog: testCatalog,
      redis: testRedis(),
    });
    [a, b] = await twoWorkspaces(app, database.db, testCatalog);
  });

  afterEach(async () => {
    await app.close();
  });

  const create = (who: Guest, body: object) =>
    who.inject({ method: "POST", url: "/api/catalog/products", payload: body });
  const change = (who: Guest, id: string, body: object) =>
    who.inject({
      method: "PATCH",
      url: `/api/catalog/products/${id}`,
      payload: body,
    });
  const remove = (who: Guest, id: string) =>
    who.inject({
      method: "DELETE",
      url: `/api/catalog/products/${id}`,
      // No body, so no JSON content type (Fastify refuses an empty JSON body).
      headers: { "content-type": undefined },
    });
  const catalogOf = async (who: Guest) =>
    (await who.inject({ method: "GET", url: "/api/catalog" })).json<
      Catalog & { timesListed: Record<string, number> }
    >();
  const rows = async (who: Guest, id: string) =>
    (
      await database.db.execute(
        sql`SELECT 1 FROM products WHERE workspace_id = ${who.context.workspaceId} AND id = ${id}`,
      )
    ).rows.length;
  const fresh = (name: string, extra: Partial<CatalogProduct> = {}) => ({
    id: randomUUID(),
    name,
    categoryId: null,
    unitId: null,
    price: null,
    ...extra,
  });
  // A category that exists, but only in the other user's workspace.
  async function foreignCategory() {
    const id = randomUUID();
    await database.db.execute(sql`
      INSERT INTO categories (workspace_id, id, name, position)
      VALUES (${b.context.workspaceId}, ${id}, 'Theirs', 0)`);
    return id;
  }
  const errorOf = (response: { json: () => unknown }) =>
    apiErrorSchema.parse(response.json()).error;

  async function listWith(who: Guest, items: [string, boolean][]) {
    const listId = randomUUID();
    await who.inject({
      method: "POST",
      url: "/api/lists",
      payload: { id: listId, name: "L" },
    });
    for (const [name, checked] of items) {
      const response = await who.inject({
        method: "POST",
        url: `/api/lists/${listId}/items`,
        payload: {
          id: randomUUID(),
          name,
          checkedAt: checked ? new Date().toISOString() : null,
        },
      });
      expect(response.statusCode).toBe(201);
    }
    return listId;
  }

  describe("timesListed", () => {
    it("PRD-3.1: counts the items of that name on all lists, checked or not, whatever the case", async () => {
      const milk = (await create(a, fresh("Milk"))).json<CatalogProduct>();
      await listWith(a, [["milk", true]]);
      await listWith(a, [
        ["Milk", false],
        ["Bread", false],
      ]);

      expect((await catalogOf(a)).timesListed).toEqual({ [milk.id]: 2 });
    });

    it("PRD-3.1: leaves out other users' items and a visitor's seed", async () => {
      await create(a, fresh("Milk"));
      await listWith(b, [["Milk", false]]);
      await listWith(b, [["Salt", false]]);

      expect((await catalogOf(a)).timesListed).toEqual({});
      const visitor = await app.inject({
        method: "GET",
        url: "/api/catalog",
        headers: { cookie: await signIn(app) },
      });
      expect(visitor.json<{ timesListed: object }>().timesListed).toEqual({});
    });
  });

  describe("POST /api/catalog/products", () => {
    it("PRD-1.1: answers 201 with the product", async () => {
      const body = fresh("Milk", {
        categoryId: dairyId,
        unitId: litreId,
        price: 199,
      });
      const response = await create(a, body);

      expect(response.statusCode).toBe(201);
      expect(response.json()).toEqual(body);
      expect((await catalogOf(a)).products).toContainEqual(body);
    });

    it("PRD-1.1: answers 200 with the stored product for the same ID, and keeps one row", async () => {
      const body = fresh("Milk", { price: 199 });
      await create(a, body);
      const again = await create(a, { ...body, name: "Other", price: 5 });

      expect(again.statusCode).toBe(200);
      expect(again.json()).toEqual({
        ...body,
        categoryId: null,
        unitId: null,
      });
      expect(await rows(a, body.id)).toBe(1);
    });

    it("PRD-1.1: answers 200 for the same ID whose name is taken by another", async () => {
      const body = fresh("Milk");
      await create(a, body);
      await change(a, body.id, { name: "Cream" });
      await create(a, fresh("Milk"));

      const again = await create(a, body);

      expect(again.statusCode).toBe(200);
      expect(again.json<CatalogProduct>().name).toBe("Cream");
    });

    it("PRD-1.5: two creates with one name and different IDs at once give one 201 and one 409 name_taken, and one row", async () => {
      // The overlap is not forced here; repository.test.ts forces it.
      const one = fresh("Milk");
      const two = fresh("MILK");
      const responses = await Promise.all([create(a, one), create(a, two)]);

      expect(responses.map((r) => r.statusCode).sort()).toEqual([201, 409]);
      const refused = responses.find((r) => r.statusCode === 409);
      expect(errorOf(refused ?? responses[0]).code).toBe("name_taken");
      expect((await rows(a, one.id)) + (await rows(a, two.id))).toBe(1);
    });

    it("PRD-1.1: answers 200 for the same ID whose category is gone", async () => {
      const body = fresh("Milk");
      await create(a, body);

      const again = await create(a, { ...body, categoryId: randomUUID() });

      expect(again.statusCode).toBe(200);
      expect(again.json()).toEqual(body);
    });

    it("PRD-1.1: two creates with the same ID at once give one 201, one 200", async () => {
      // The overlap is not forced here; repository.test.ts and the next test do.
      const body = fresh("Milk");
      const [one, two] = await Promise.all([create(a, body), create(a, body)]);

      expect([one.statusCode, two.statusCode].sort()).toEqual([200, 201]);
      expect(await rows(a, body.id)).toBe(1);
    });

    it("PRD-1.1: a repeated ID that the database refuses by the name's index answers 200 with the stored product", async () => {
      const body = fresh("Milk");
      await create(a, body);
      await refuseNames(database.db, "products");

      const again = await create(a, body);

      expect(again.statusCode).toBe(200);
      expect(again.json()).toEqual(body);
    });

    it("PRD-1.1: two creates with the same ID and different names at once both answer the stored product", async () => {
      const body = fresh("Milk");
      const answers = await Promise.all([
        create(a, body),
        create(a, { ...body, name: "Cream" }),
      ]);

      expect(answers.map((r) => r.statusCode).sort()).toEqual([200, 201]);
      expect(answers[0].json()).toEqual(answers[1].json());
      expect(await rows(a, body.id)).toBe(1);
    });

    it("PRD-1.5: a taken name is 409 name_taken also when another user has a product with the ID", async () => {
      const theirs = fresh("Theirs");
      await create(b, theirs);
      await create(a, fresh("Milk"));

      const response = await create(a, { ...theirs, name: "Milk" });

      expect(response.statusCode).toBe(409);
      expect(errorOf(response).message).toBe("Milk is already in the catalog.");
    });

    it("PRD-1.5: refuses a name that differs in case with 409 name_taken, naming the stored one", async () => {
      await create(a, fresh("Milk"));
      const response = await create(a, fresh("MILK"));

      expect(response.statusCode).toBe(409);
      expect(errorOf(response)).toEqual({
        code: "name_taken",
        message: "Milk is already in the catalog.",
      });
    });

    it("answers 404 for a foreign or missing category or unit", async () => {
      const theirs = await foreignCategory();

      for (const extra of [
        { categoryId: theirs },
        { categoryId: randomUUID() },
        { unitId: randomUUID() },
      ]) {
        const body = fresh("Nope", extra);
        const response = await create(a, body);
        expect(response.statusCode).toBe(404);
        expect(await rows(a, body.id)).toBe(0);
      }
    });

    it("a taken name with a foreign category is refused and stores nothing", async () => {
      await create(a, fresh("Milk"));
      const body = fresh("MILK", { categoryId: await foreignCategory() });

      const response = await create(a, body);

      expect(response.statusCode).toBe(409);
      expect(errorOf(response).code).toBe("name_taken");
      expect(await rows(a, body.id)).toBe(0);
    });

    it("keeps IDs apart per workspace: an ID of another user's product is free here and shows nothing of theirs", async () => {
      const theirs = fresh("Theirs");
      await create(b, theirs);
      const taken = await create(a, { ...theirs, name: "Mine" });
      expect(taken.statusCode).toBe(201);
      expect(taken.json<CatalogProduct>().name).toBe("Mine");

      expect((await remove(a, theirs.id)).statusCode).toBe(204);
      const stillTheirs = (await catalogOf(b)).products.find(
        (p) => p.id === theirs.id,
      );
      expect(stillTheirs?.name).toBe("Theirs");
    });

    it("answers 401 without a session", async () => {
      const response = await app.inject({
        method: "POST",
        url: "/api/catalog/products",
        headers: sameOrigin,
        payload: fresh("Milk"),
      });
      expect(response.statusCode).toBe(401);
    });

    it("gives a user without a workspace one, with the product", async () => {
      const cookie = await signIn(app);
      const body = fresh("Milk");
      const response = await app.inject({
        method: "POST",
        url: "/api/catalog/products",
        headers: { ...sameOrigin, cookie },
        payload: body,
      });

      expect(response.statusCode).toBe(201);
      const catalog = (
        await app.inject({
          method: "GET",
          url: "/api/catalog",
          headers: { cookie },
        })
      ).json<Catalog>();
      expect(catalog.products).toHaveLength(testCatalog.products.length + 1);
      expect(catalog.products.map((p) => p.name)).toContain("Milk");
    });

    it("LIM-1.4: refuses a product over the quota with 409 quota_exceeded", async () => {
      // The workspace holds 2 seed products and the limit is 4.
      expect((await create(a, fresh("One"))).statusCode).toBe(201);
      expect((await create(a, fresh("Two"))).statusCode).toBe(201);
      const over = fresh("Three");
      const response = await create(a, over);

      expect(response.statusCode).toBe(409);
      expect(errorOf(response)).toEqual({
        code: "quota_exceeded",
        message:
          "You've reached the limit of 4 products. Remove some to make room.",
      });
      expect(await rows(a, over.id)).toBe(0);
    });
  });

  describe("PATCH /api/catalog/products/:id", () => {
    it("PRD-1.2: changes only the given fields", async () => {
      const body = fresh("Milk", {
        categoryId: dairyId,
        unitId: litreId,
        price: 199,
      });
      await create(a, body);

      const priced = await change(a, body.id, { price: 250 });
      expect(priced.json()).toEqual({ ...body, price: 250 });
      const renamed = await change(a, body.id, { name: "Cream" });
      expect(renamed.json()).toEqual({ ...body, name: "Cream", price: 250 });
      const cleared = await change(a, body.id, { price: null });
      expect(cleared.json<CatalogProduct>().price).toBeNull();
    });

    it("PRD-1.2: lets a user without a workspace change a seed product", async () => {
      const cookie = await signIn(app);
      const response = await app.inject({
        method: "PATCH",
        url: `/api/catalog/products/${saltId}`,
        headers: { ...sameOrigin, cookie },
        payload: { price: 99 },
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({
        ...testCatalog.products[1],
        price: 99,
      });
      const catalog = (
        await app.inject({
          method: "GET",
          url: "/api/catalog",
          headers: { cookie },
        })
      ).json<Catalog>();
      expect(catalog.products.find((p) => p.id === saltId)?.price).toBe(99);
    });

    it("PRD-1.5: refuses a taken name with 409 name_taken, but takes its own name in another case", async () => {
      const milk = fresh("Milk");
      await create(a, milk);

      const taken = await change(a, saltId, { name: "MILK" });
      expect(taken.statusCode).toBe(409);
      expect(errorOf(taken)).toEqual({
        code: "name_taken",
        message: "Milk is already in the catalog.",
      });
      const own = await change(a, milk.id, { name: "MILK" });
      expect(own.statusCode).toBe(200);
      expect(own.json<CatalogProduct>().name).toBe("MILK");
    });

    it("answers 404 for another user's product, a foreign or missing category and a bad ID", async () => {
      const theirs = fresh("Theirs");
      await create(b, theirs);

      expect((await change(a, theirs.id, { price: 1 })).statusCode).toBe(404);
      for (const categoryId of [await foreignCategory(), randomUUID()]) {
        expect((await change(a, oatMilkId, { categoryId })).statusCode).toBe(
          404,
        );
      }
      expect((await change(a, "nope", { price: 1 })).statusCode).toBe(404);
      expect(
        (await catalogOf(b)).products.find((p) => p.id === theirs.id)?.price,
      ).toBeNull();
    });

    it("answers 401 without a session", async () => {
      const response = await app.inject({
        method: "PATCH",
        url: `/api/catalog/products/${saltId}`,
        headers: sameOrigin,
        payload: { price: 1 },
      });
      expect(response.statusCode).toBe(401);
    });
  });

  describe("DELETE /api/catalog/products/:id", () => {
    it("PRD-1.2: answers 204, then 404, and the ID can be created again", async () => {
      const body = fresh("Milk");
      await create(a, body);

      expect((await remove(a, body.id)).statusCode).toBe(204);
      expect((await remove(a, body.id)).statusCode).toBe(404);
      expect((await create(a, body)).statusCode).toBe(201);
    });

    it("PRD-1.2: lets a user without a workspace delete a seed product", async () => {
      const cookie = await signIn(app);
      const response = await app.inject({
        method: "DELETE",
        url: `/api/catalog/products/${saltId}`,
        headers: { ...sameOrigin, "content-type": undefined, cookie },
      });

      expect(response.statusCode).toBe(204);
      const catalog = (
        await app.inject({
          method: "GET",
          url: "/api/catalog",
          headers: { cookie },
        })
      ).json<Catalog>();
      expect(catalog.products.map((p) => p.id)).toEqual([oatMilkId]);
    });

    it("answers 404 for another user's product and 401 without a session", async () => {
      const theirs = fresh("Theirs");
      await create(b, theirs);

      expect((await remove(a, theirs.id)).statusCode).toBe(404);
      expect(await rows(b, theirs.id)).toBe(1);
      const anonymous = await app.inject({
        method: "DELETE",
        url: `/api/catalog/products/${theirs.id}`,
        headers: { ...sameOrigin, "content-type": undefined },
      });
      expect(anonymous.statusCode).toBe(401);
    });
  });

  it("PRD-3.1, PRD-1.2: an item made from a product is unchanged after the product is changed and deleted", async () => {
    const product = fresh("Milk", {
      categoryId: dairyId,
      unitId: litreId,
      price: 199,
    });
    await create(a, product);
    const listId = randomUUID();
    await a.inject({
      method: "POST",
      url: "/api/lists",
      payload: { id: listId, name: "L" },
    });
    const item = {
      id: randomUUID(),
      name: product.name,
      quantity: 2000,
      unitId: product.unitId,
      price: product.price,
      categoryId: product.categoryId,
    };
    const added = await a.inject({
      method: "POST",
      url: `/api/lists/${listId}/items`,
      payload: item,
    });
    expect(added.statusCode).toBe(201);
    const read = async () =>
      (await a.inject({ method: "GET", url: `/api/lists/${listId}` })).json<{
        items: object[];
      }>().items;
    const before = await read();

    await change(a, product.id, { name: "Cream", price: 5, unitId: null });
    expect(await read()).toEqual(before);
    await remove(a, product.id);
    expect(await read()).toEqual(before);
    expect(before).toEqual([expect.objectContaining(item)]);
  });
});
