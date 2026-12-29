// What is tested: the routes of the shopping lists (routes.ts) through the real
// app, the copy of the catalog made with the first list, the quota of lists,
// archiving, the guard of an archived list, and the copies of a list or a
// template.
//
// Cases:
// - the lists routes:
//   - LST-1.1: creates a list, repeats idempotently, keeps the first name,
//     separates guests
//   - ACC-1.1: the first POST makes one workspace, also for two at once
//   - POST without a cookie is 401 unauthorized
//   - POST with a missing or bad ID, or a blank or 101-character name, is 400
//     [Bad request] invalid_input
//   - LST-1.1: stores a decomposed name composed
//   - LST-2.1: lists newest first; no cookie or no workspace gives none
//   - NFR-4.10: a foreign, missing, malformed or sessionless list is one 404
//   - NFR-4.10: a guest made by twoWorkspaces cannot read the other's list
//   - GET /api/lists/:id reads the lists table once
//   - LST-1.2: renames, and leaves updated_at alone for the same name
//   - LST-1.1: a name with a control character is 400 [Bad request] on create
//     and rename
//   - LST-1.3: DELETE removes the list; a foreign, missing and non-UUID ID are
//     one 404
//   - LST-1.8: POST /lists/delete deletes the caller's lists among ids, skips
//     foreign ones
//   - LST-1.8: POST /lists/delete with no ids, 101 ids, a missing ids or a
//     non-UUID is 400 [Bad request]
//   - LST-1.8: POST /lists/delete with a duplicated ID is 400 and deletes
//     nothing
//   - both delete routes are 401 without a session
//   - with no workspace, DELETE is 404, POST /lists/delete is 204, and neither
//     makes a workspace
//   - LST-1.2: PATCH with a blank name is 400 invalid_input
//   - ACC-1.4: the first POST copies the catalog into the new workspace
//   - UNT-1.1: the copy of the seed holds the default units
//   - ACC-1.6: two concurrent first POSTs copy the catalog once
//   - POST /lists/currency is 401 without a session, 400 for a bad currency,
//     and with no workspace answers 0 and makes none
//   - a second POST copies nothing
//   - a failed copy is a 500 and leaves no workspace, list or catalog row
// - the lists quota:
//   - LIM-1.1: refuses the list over the limit with 409 and no row; a retry
//     passes; a deletion makes room
//   - LIM-1.7: the same limit holds for an account
//   - LIM-1.1: another workspace is not counted
//   - LIM-1.1: two creations at one below the limit give one 201 and one 409,
//     never a 500
//   - LIM-3.2: with the defaults the message says 200
// - archive, the guard and the copies:
//   - LST-3.3: PATCH on an archived list is 409 list_archived and changes
//     nothing; { archived: false } alone passes
//   - LST-3.4: an archived list is still read, deleted and duplicated
//   - LST-3.1, LST-3.2: archives and unarchives one and many; foreign and
//     missing IDs are skipped
//   - LST-3.1: an archive with archivedAt keeps the date given; an archived
//     list is never re-stamped
//   - LST-3.1: an archive of several lists keeps each one's own date given
//   - the archive routes are 401 without a session, 400 for a bad body, and
//     make no workspace
//   - LST-4.1, LST-4.2: a duplicate copies the items' fields, unchecked, in
//     order, with the settings, template name and note (LST-7.1); a change to
//     one leaves the other
//   - LST-4.1: a duplicate of a foreign or missing list is 404 and creates
//     nothing
//   - TPL-3.1, TPL-3.2: a list from a template copies its items with the
//     template's name; a change to the list leaves the template
//   - LST-8.1: a new list has the workspace's currency; a duplicate, a
//     template from a list and a list from a template keep the source's
//   - LIM-1.1, LIM-1.8: at 199 lists a duplicate of 500 items passes; at 200,
//     archived ones included, it adds nothing
//   - PATCH sets categoryOrderId and clears it with null; an unknown order is
//     404
//   - LST-4.1, TPL-3.1: a duplicate or a list from a template that is missing
//     answers the 404 body
//   - LST-4.1: a duplicate of an empty list has no items; an item added right
//     after a duplicate sorts after the copied ones
//   - LST-8.2: PATCH sets the currency and no price; an unknown one is 400
//     [Bad request]; an archived list refuses it
//   - LST-8.3: POST /lists/currency changes the caller's unarchived lists in
//     another currency and answers their number; no template, and no one
//     else's list

import { randomUUID } from "node:crypto";
import {
  type ListItem,
  listItemSchema,
  listsResponseSchema,
  listSchema,
  listWithItemsSchema,
  uuidv7,
} from "@szop/shared";
import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../app.ts";
import { loadSeed } from "../catalog/seed.ts";
import { lists, templates } from "../db/schema.ts";
import { sameOrigin, signIn } from "../test/auth.ts";
import { testCatalog } from "../test/catalog.ts";
import { testConfig } from "../test/config.ts";
import { useTestDatabase } from "../test/database.ts";
import {
  fakeEmail,
  signInRequest,
  verifiedAccount,
} from "../test/registration.ts";
import { type Guest, twoWorkspaces } from "../test/workspaces.ts";
import { testRedis } from "../test/redis.ts";

const [dairy] = testCatalog.categories;
const [litre] = testCatalog.units;

describe("the lists routes", () => {
  const database = useTestDatabase();
  let app: FastifyInstance;
  let a: string;
  let b: string;

  beforeEach(async () => {
    app = buildApp({
      config: testConfig(),
      db: database.db,
      catalog: testCatalog,
      redis: testRedis(),
    });
    a = await signIn(app);
    b = await signIn(app);
  });

  afterEach(async () => {
    await app.close();
  });

  const post = (cookie: string | undefined, payload: unknown) =>
    app.inject({
      method: "POST",
      url: "/api/lists",
      headers: { ...sameOrigin, ...(cookie ? { cookie } : {}) },
      payload: payload as object,
    });
  const patch = (cookie: string | undefined, id: string, name: string) =>
    app.inject({
      method: "PATCH",
      url: `/api/lists/${id}`,
      headers: { ...sameOrigin, ...(cookie ? { cookie } : {}) },
      payload: { name },
    });
  const get = (cookie: string | undefined, url: string) =>
    app.inject({
      method: "GET",
      url,
      headers: cookie ? { cookie } : {},
    });
  const count = async (table: string) =>
    Number(
      (
        await database.db.execute<{ n: string }>(
          sql.raw(`SELECT count(*) AS n FROM ${table}`),
        )
      ).rows[0]?.n,
    );

  it("LST-1.1: creates a list, repeats idempotently, keeps the first name, separates guests", async () => {
    const id = randomUUID();
    const first = await post(a, { id, name: "Weekly" });
    expect(first.statusCode).toBe(201);
    const list = listSchema.parse(first.json());
    expect(list).toMatchObject({ id, name: "Weekly" });

    const again = await post(a, { id, name: "Weekly" });
    expect(again.statusCode).toBe(200);
    expect(again.json()).toEqual(list);

    const renamed = await post(a, { id, name: "Other" });
    expect(renamed.statusCode).toBe(200);
    expect(renamed.json()).toEqual(list);

    const theirs = await post(b, { id, name: "Mine" });
    expect(theirs.statusCode).toBe(201);
    expect(theirs.json()).toMatchObject({ id, name: "Mine" });
    expect(await count("lists")).toBe(2);
  });

  it("ACC-1.1: the first POST makes one workspace, also for two at once", async () => {
    const [x, y] = await Promise.all([
      post(a, { id: randomUUID(), name: "One" }),
      post(a, { id: randomUUID(), name: "Two" }),
    ]);
    expect([x.statusCode, y.statusCode]).toEqual([201, 201]);
    expect(await count("workspaces")).toBe(1);
    expect(await count("lists")).toBe(2);
  });

  it("POST without a cookie is 401 unauthorized", async () => {
    const response = await post(undefined, { id: randomUUID(), name: "X" });
    expect(response.statusCode).toBe(401);
    expect(response.json()).toMatchObject({ error: { code: "unauthorized" } });
    expect(response.json()).toMatchObject({
      error: { message: "Sign-in required" },
    });
  });

  it("POST /lists/currency is 401 without a session, 400 for a bad currency, 0 without a workspace", async () => {
    const send = (cookie: string | undefined, currency: string) =>
      app.inject({
        method: "POST",
        url: "/api/lists/currency",
        headers: { ...sameOrigin, ...(cookie ? { cookie } : {}) },
        payload: { currency },
      });
    expect((await send(undefined, "PLN")).statusCode).toBe(401);
    expect((await send(a, "JPY")).statusCode).toBe(400);
    const none = await send(a, "PLN");
    expect(none.statusCode).toBe(200);
    expect(none.json()).toEqual({ changed: 0 });
    expect(await count("workspaces")).toBe(0);
  });

  it.each([
    ["a missing id", { name: "X" }],
    ["a bad id", { id: "x", name: "X" }],
    ["a blank name", { id: randomUUID(), name: "   " }],
    ["a 101-character name", { id: randomUUID(), name: "a".repeat(101) }],
  ])("POST with %s is 400 invalid_input", async (_label, payload) => {
    const response = await post(a, payload);
    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ error: { code: "invalid_input" } });
  });

  it("LST-1.1: stores a decomposed name composed", async () => {
    const response = await post(a, { id: randomUUID(), name: "ó" });
    expect(response.statusCode).toBe(201);
    expect(listSchema.parse(response.json()).name).toBe("ó");
  });

  it("LST-2.1: lists newest first; no cookie or no workspace gives none", async () => {
    const ids = [randomUUID(), randomUUID(), randomUUID()];
    for (const [i, id] of ids.entries())
      await post(a, { id, name: `L${String(i)}` });

    const response = await get(a, "/api/lists");
    expect(
      listsResponseSchema.parse(response.json()).lists.map((l) => l.id),
    ).toEqual([...ids].reverse());
    expect(listsResponseSchema.parse(response.json()).hasWorkspace).toBe(true);

    const anonymous = await get(undefined, "/api/lists");
    expect(anonymous.json()).toEqual({ lists: [], hasWorkspace: false });
    expect(anonymous.headers["set-cookie"]).toBeUndefined();

    expect((await get(b, "/api/lists")).json()).toEqual({
      lists: [],
      hasWorkspace: false,
    });
  });

  it("NFR-4.10: a foreign, missing, malformed or sessionless list is one 404", async () => {
    const id = randomUUID();
    await post(a, { id, name: "Mine" });
    await post(b, { id: randomUUID(), name: "Theirs" });

    const missing = await get(b, `/api/lists/${randomUUID()}`);
    expect(missing.statusCode).toBe(404);
    const foreign = await get(b, `/api/lists/${id}`);
    expect(foreign.statusCode).toBe(404);
    expect(foreign.json()).toEqual(missing.json());
    const foreignPatch = await patch(b, id, "Hijack");
    expect(foreignPatch.statusCode).toBe(404);
    expect(foreignPatch.json()).toEqual(missing.json());

    const notFound = { error: { code: "not_found", message: "Not found" } };
    expect(missing.json()).toEqual(notFound);
    const malformed = await get(b, "/api/lists/not-a-uuid");
    expect(malformed.statusCode).toBe(404);
    expect(malformed.json()).toEqual(notFound);
    const malformedPatch = await patch(b, "not-a-uuid", "X");
    expect(malformedPatch.statusCode).toBe(404);
    expect(malformedPatch.json()).toEqual(notFound);
    expect((await get(undefined, `/api/lists/${id}`)).statusCode).toBe(404);
    expect((await patch(undefined, id, "X")).statusCode).toBe(404);
    expect((await get(a, `/api/lists/${id}`)).json()).toMatchObject({
      name: "Mine",
    });
  });

  it("NFR-4.10: a guest made by twoWorkspaces cannot read the other's list", async () => {
    const [one, two] = await twoWorkspaces(app, database.db, testCatalog);
    const id = randomUUID();
    const created = await one.inject({
      method: "POST",
      url: "/api/lists",
      payload: { id, name: "Mine" },
    });
    expect(created.statusCode).toBe(201);
    expect(
      (await one.inject({ method: "GET", url: `/api/lists/${id}` })).statusCode,
    ).toBe(200);
    expect(
      (await two.inject({ method: "GET", url: `/api/lists/${id}` })).statusCode,
    ).toBe(404);
  });

  it("GET /api/lists/:id reads the lists table once", async () => {
    const id = randomUUID();
    await post(a, { id, name: "Mine" });
    const spy = vi.spyOn(database.db.$client, "query");
    try {
      expect((await get(a, `/api/lists/${id}`)).statusCode).toBe(200);
      const reads = spy.mock.calls.filter(([query]) =>
        /from "lists"/i.test(
          typeof query === "string"
            ? query
            : ((query as { text?: string }).text ?? ""),
        ),
      );
      expect(reads).toHaveLength(1);
    } finally {
      spy.mockRestore();
    }
  });

  it("LST-1.2: renames, and leaves updated_at alone for the same name", async () => {
    const id = randomUUID();
    await post(a, { id, name: "Old" });
    const updatedAt = async () =>
      Number(
        (
          await database.db.execute<{ u: string }>(
            sql`SELECT extract(epoch FROM updated_at)::text AS u FROM lists`,
          )
        ).rows[0]?.u,
      );
    const before = await updatedAt();

    const renamed = await patch(a, id, " New ");
    expect(renamed.statusCode).toBe(200);
    expect(listSchema.parse(renamed.json()).name).toBe("New");
    const after = await updatedAt();
    expect(after).toBeGreaterThan(before);

    const same = await patch(a, id, "New");
    expect(same.statusCode).toBe(200);
    expect(await updatedAt()).toBe(after);
  });

  it.each(["a\u0000b", "a\u202eb"])(
    "LST-1.1: a name with a control character (%j) is 400 on create and rename",
    async (name) => {
      const id = randomUUID();
      const created = await post(a, { id, name });
      expect(created.statusCode).toBe(400);
      expect(created.json()).toMatchObject({
        error: { code: "invalid_input" },
      });
      await post(a, { id, name: "Ok" });
      const renamed = await patch(a, id, name);
      expect(renamed.statusCode).toBe(400);
      expect(renamed.json()).toMatchObject({
        error: { code: "invalid_input" },
      });
    },
  );

  // No body, so no JSON content type (Fastify refuses an empty JSON body).
  const del = (cookie: string | undefined, id: string) =>
    app.inject({
      method: "DELETE",
      url: `/api/lists/${id}`,
      headers: {
        "sec-fetch-site": sameOrigin["sec-fetch-site"],
        origin: sameOrigin.origin,
        ...(cookie ? { cookie } : {}),
      },
    });
  const delMany = (cookie: string | undefined, payload: unknown) =>
    app.inject({
      method: "POST",
      url: "/api/lists/delete",
      headers: { ...sameOrigin, ...(cookie ? { cookie } : {}) },
      payload: payload as object,
    });

  it("LST-1.3: DELETE removes the list; a foreign, missing and non-UUID ID are one 404", async () => {
    const [one, two] = await twoWorkspaces(app, database.db, testCatalog);
    const mine = randomUUID();
    const theirs = randomUUID();
    await one.inject({
      method: "POST",
      url: "/api/lists",
      payload: { id: mine, name: "Mine" },
    });
    await two.inject({
      method: "POST",
      url: "/api/lists",
      payload: { id: theirs, name: "Theirs" },
    });

    const missing = await del(one.cookie, randomUUID());
    expect(missing.statusCode).toBe(404);
    const foreign = await del(one.cookie, theirs);
    const malformed = await del(one.cookie, "not-a-uuid");
    expect(foreign.statusCode).toBe(404);
    expect(malformed.statusCode).toBe(404);
    expect(foreign.body).toBe(missing.body);
    expect(malformed.body).toBe(missing.body);
    expect(
      (await two.inject({ method: "GET", url: `/api/lists/${theirs}` }))
        .statusCode,
    ).toBe(200);

    const deleted = await del(one.cookie, mine);
    expect(deleted.statusCode).toBe(204);
    expect(deleted.body).toBe("");
    expect(
      (await one.inject({ method: "GET", url: `/api/lists/${mine}` }))
        .statusCode,
    ).toBe(404);
  });

  it("LST-1.8: POST /lists/delete deletes the caller's lists among ids, skips foreign ones", async () => {
    const [one, two] = await twoWorkspaces(app, database.db, testCatalog);
    const [x, y, z, theirs] = [
      randomUUID(),
      randomUUID(),
      randomUUID(),
      randomUUID(),
    ];
    for (const id of [x, y, z])
      await one.inject({
        method: "POST",
        url: "/api/lists",
        payload: { id, name: "L" },
      });
    await two.inject({
      method: "POST",
      url: "/api/lists",
      payload: { id: theirs, name: "T" },
    });

    const response = await delMany(one.cookie, {
      ids: [x, y, theirs, randomUUID()],
    });
    expect(response.statusCode).toBe(204);
    expect(response.body).toBe("");
    const remaining = await one.inject({ method: "GET", url: "/api/lists" });
    expect(
      remaining.json<{ lists: { id: string }[] }>().lists.map((l) => l.id),
    ).toEqual([z]);
    expect(
      (await two.inject({ method: "GET", url: `/api/lists/${theirs}` }))
        .statusCode,
    ).toBe(200);
  });

  it.each([
    ["no ids", { ids: [] }],
    ["101 ids", { ids: Array.from({ length: 101 }, () => randomUUID()) }],
    ["a missing ids", {}],
    ["a non-UUID", { ids: ["x"] }],
  ])("LST-1.8: POST /lists/delete with %s is 400", async (_label, payload) => {
    const response = await delMany(a, payload);
    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ error: { code: "invalid_input" } });
  });

  it("LST-1.8: POST /lists/delete with a duplicated ID is 400 and deletes nothing", async () => {
    const id = randomUUID();
    await post(a, { id, name: "Keep" });
    expect((await delMany(a, { ids: [id, id] })).statusCode).toBe(400);
    expect((await get(a, `/api/lists/${id}`)).statusCode).toBe(200);
  });

  it("both delete routes are 401 without a session", async () => {
    const id = randomUUID();
    for (const response of [
      await del(undefined, id),
      await delMany(undefined, { ids: [id] }),
    ]) {
      expect(response.statusCode).toBe(401);
      expect(response.json()).toMatchObject({
        error: { code: "unauthorized", message: "Sign-in required" },
      });
    }
  });

  it("with no workspace, DELETE is 404, POST /lists/delete is 204, and neither makes a workspace", async () => {
    expect((await del(a, randomUUID())).statusCode).toBe(404);
    expect((await delMany(a, { ids: [randomUUID()] })).statusCode).toBe(204);
    expect(await count("workspaces")).toBe(0);
  });

  it("LST-1.2: PATCH with a blank name is 400 invalid_input", async () => {
    const id = randomUUID();
    await post(a, { id, name: "Old" });

    const response = await patch(a, id, "   ");

    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ error: { code: "invalid_input" } });
  });

  const sortById = <T extends { id: string }>(rows: T[]) =>
    [...rows].sort((x, y) => x.id.localeCompare(y.id));
  const rowsOf = async (table: string) =>
    (await database.db.execute(sql.raw(`SELECT * FROM ${table}`))).rows;
  const catalogRows = async () => ({
    units: sortById(
      (await rowsOf("units")).map((r) => ({
        id: r.id as string,
        name: r.name as string,
        step: 1000,
      })),
    ),
    categories: sortById(
      (await rowsOf("categories")).map((r) => ({
        id: r.id as string,
        parentId: r.parent_id as string | null,
        position: r.position as number,
        name: r.name as string,
      })),
    ),
    products: sortById(
      (await rowsOf("products")).map((r) => ({
        id: r.id as string,
        name: r.name as string,
        categoryId: r.category_id as string | null,
        unitId: r.unit_id as string | null,
        price: null,
      })),
    ),
  });

  it("ACC-1.4: the first POST copies the catalog into the new workspace", async () => {
    const response = await post(a, { id: randomUUID(), name: "Weekly" });
    expect(response.statusCode).toBe(201);
    expect(await count("lists")).toBe(1);
    expect(await catalogRows()).toEqual({
      units: sortById(testCatalog.units),
      categories: sortById(testCatalog.categories),
      products: sortById(testCatalog.products),
    });
  });

  it("UNT-1.1: the copy of the seed holds the default units", async () => {
    const seeded = buildApp({
      config: testConfig(),
      db: database.db,
      catalog: loadSeed(),
      redis: testRedis(),
    });
    try {
      const cookie = await signIn(seeded);
      const response = await seeded.inject({
        method: "POST",
        url: "/api/lists",
        headers: { ...sameOrigin, cookie },
        payload: { id: randomUUID(), name: "Weekly" },
      });
      expect(response.statusCode).toBe(201);
    } finally {
      await seeded.close();
    }
    const names = (await catalogRows()).units.map((u) => u.name);
    expect(names).toEqual(
      expect.arrayContaining(["pcs", "kg", "g", "l", "ml", "pack"]),
    );
  });

  it("ACC-1.6: two concurrent first POSTs copy the catalog once", async () => {
    const [x, y] = await Promise.all([
      post(a, { id: randomUUID(), name: "One" }),
      post(a, { id: randomUUID(), name: "Two" }),
    ]);
    expect([x.statusCode, y.statusCode]).toEqual([201, 201]);
    expect(await count("workspaces")).toBe(1);
    expect(await count("lists")).toBe(2);
    expect(await count("units")).toBe(testCatalog.units.length);
    expect(await count("categories")).toBe(testCatalog.categories.length);
    expect(await count("products")).toBe(testCatalog.products.length);
  });

  it("a second POST copies nothing", async () => {
    await post(a, { id: randomUUID(), name: "One" });
    await post(a, { id: randomUUID(), name: "Two" });
    expect(await count("units")).toBe(testCatalog.units.length);
    expect(await count("categories")).toBe(testCatalog.categories.length);
    expect(await count("products")).toBe(testCatalog.products.length);
  });

  it("a failed copy is a 500 and leaves no workspace, list or catalog row", async () => {
    const broken = buildApp({
      config: testConfig(),
      db: database.db,
      catalog: {
        ...testCatalog,
        products: [
          {
            id: randomUUID(),
            name: "Orphan",
            categoryId: null,
            unitId: randomUUID(),
            price: null,
          },
        ],
      },
      redis: testRedis(),
    });
    try {
      const cookie = await signIn(broken);
      const response = await broken.inject({
        method: "POST",
        url: "/api/lists",
        headers: { ...sameOrigin, cookie },
        payload: { id: randomUUID(), name: "Weekly" },
      });
      expect(response.statusCode).toBe(500);
    } finally {
      await broken.close();
    }
    for (const table of [
      "workspaces",
      "lists",
      "units",
      "categories",
      "products",
    ]) {
      expect(await count(table)).toBe(0);
    }
  });
});

describe("the lists quota", () => {
  const database = useTestDatabase();
  let app: FastifyInstance;
  let fake: ReturnType<typeof fakeEmail>;

  beforeEach(() => {
    fake = fakeEmail();
    app = buildApp({
      config: testConfig({ limits: { lists: 2 } }),
      db: database.db,
      catalog: testCatalog,
      email: fake.sender,
      redis: testRedis(),
    });
  });

  afterEach(async () => {
    await app.close();
  });

  const post = (cookie: string, id = randomUUID()) =>
    app.inject({
      method: "POST",
      url: "/api/lists",
      headers: { ...sameOrigin, cookie },
      payload: { id, name: "L" },
    });
  const remove = (cookie: string, id: string) =>
    app.inject({
      method: "DELETE",
      url: `/api/lists/${id}`,
      headers: {
        "sec-fetch-site": "same-origin",
        origin: testConfig().appOrigin,
        cookie,
      },
    });
  const rows = async () =>
    Number(
      (
        await database.db.execute<{ n: string }>(
          sql`SELECT count(*) AS n FROM lists`,
        )
      ).rows[0]?.n,
    );
  const refusal = {
    error: {
      code: "quota_exceeded",
      message: "You've reached the limit of 2 lists. Delete some to make room.",
    },
  };

  async function atTheLimit(cookie: string) {
    const first = randomUUID();
    expect((await post(cookie, first)).statusCode).toBe(201);
    expect((await post(cookie)).statusCode).toBe(201);
    return first;
  }

  it("LIM-1.1: refuses the list over the limit with 409 and no row; a retry passes; a deletion makes room", async () => {
    const cookie = await signIn(app);
    const first = await atTheLimit(cookie);

    const over = await post(cookie);
    expect(over.statusCode).toBe(409);
    expect(over.json()).toEqual(refusal);
    expect(await rows()).toBe(2);

    expect((await post(cookie, first)).statusCode).toBe(200);

    expect((await remove(cookie, first)).statusCode).toBe(204);
    expect((await post(cookie)).statusCode).toBe(201);
  });

  it("LIM-1.7: the same limit holds for an account", async () => {
    const account = await verifiedAccount(app, fake);
    const response = await signInRequest(app, account);
    const cookie = response.cookies
      .map((c) => `${c.name}=${c.value}`)
      .join("; ");
    const first = await atTheLimit(cookie);

    const over = await post(cookie);
    expect(over.statusCode).toBe(409);
    expect(over.json()).toEqual(refusal);
    expect((await post(cookie, first)).statusCode).toBe(200);
    expect((await remove(cookie, first)).statusCode).toBe(204);
    expect((await post(cookie)).statusCode).toBe(201);
  });

  it("LIM-1.1: another workspace is not counted", async () => {
    const [a, b] = [await signIn(app), await signIn(app)];
    await atTheLimit(a);
    expect((await post(b)).statusCode).toBe(201);
  });

  it("LIM-1.1: two creations at one below the limit give one 201 and one 409, never a 500", async () => {
    for (let round = 0; round < 20; round++) {
      const cookie = await signIn(app);
      expect((await post(cookie)).statusCode).toBe(201);
      const codes = (await Promise.all([post(cookie), post(cookie)]))
        .map((r) => r.statusCode)
        .sort();
      expect(codes).toEqual([201, 409]);
    }
  });

  it("LIM-3.2: with the defaults the message says 200", async () => {
    const plain = buildApp({
      config: testConfig(),
      db: database.db,
      catalog: testCatalog,
      redis: testRedis(),
    });
    try {
      const cookie = await signIn(plain);
      const send = () =>
        plain.inject({
          method: "POST",
          url: "/api/lists",
          headers: { ...sameOrigin, cookie },
          payload: { id: randomUUID(), name: "L" },
        });
      await send();
      await database.db.execute(sql`INSERT INTO lists (workspace_id, id, name)
        SELECT workspace_id, gen_random_uuid(), 'x' FROM lists, generate_series(1, 199) LIMIT 199`);
      const over = await send();
      expect(over.statusCode).toBe(409);
      expect(over.json()).toMatchObject({
        error: {
          message:
            "You've reached the limit of 200 lists. Delete some to make room.",
        },
      });
    } finally {
      await plain.close();
    }
  });
});

describe("archive, the guard and the copies", () => {
  const database = useTestDatabase();
  let app: FastifyInstance;
  let one: Guest;
  let two: Guest;

  beforeEach(async () => {
    app = buildApp({
      config: testConfig(),
      db: database.db,
      catalog: testCatalog,
      redis: testRedis(),
    });
    [one, two] = await twoWorkspaces(app, database.db, testCatalog);
  });

  afterEach(async () => {
    await app.close();
  });

  const archived = {
    error: {
      code: "list_archived",
      message: "This list is archived. Unarchive it to change it.",
    },
  };
  const makeList = async (guest: Guest, payload: object = {}) => {
    const id = randomUUID();
    const response = await guest.inject({
      method: "POST",
      url: "/api/lists",
      payload: { id, name: "L", ...payload },
    });
    expect(response.statusCode).toBe(201);
    return id;
  };
  const patchList = (guest: Guest, id: string, payload: object) =>
    guest.inject({ method: "PATCH", url: `/api/lists/${id}`, payload });
  const read = async (guest: Guest, id: string) => {
    const response = await guest.inject({
      method: "GET",
      url: `/api/lists/${id}`,
    });
    expect(response.statusCode).toBe(200);
    return listWithItemsSchema.parse(response.json());
  };
  const archive = (guest: Guest, lists: object[]) =>
    guest.inject({
      method: "POST",
      url: "/api/lists/archive",
      payload: { lists },
    });
  const unarchive = (guest: Guest, ids: string[]) =>
    guest.inject({
      method: "POST",
      url: "/api/lists/unarchive",
      payload: { ids },
    });
  const addItem = async (guest: Guest, listId: string, payload: object) => {
    const response = await guest.inject({
      method: "POST",
      url: `/api/lists/${listId}/items`,
      payload: { id: uuidv7(), ...payload },
    });
    expect(response.statusCode).toBe(201);
    return listItemSchema.parse(response.json());
  };
  const count = async (table: string) =>
    Number(
      (
        await database.db.execute<{ n: string }>(
          sql.raw(`SELECT count(*) AS n FROM ${table}`),
        )
      ).rows[0]?.n,
    );
  const newOrder = async (guest: Guest) => {
    const id = randomUUID();
    await database.db.execute(
      sql`INSERT INTO category_orders (workspace_id, id, name) VALUES (${guest.context.workspaceId}, ${id}, 'Lidl')`,
    );
    return id;
  };
  // A source with every copied field set, one item checked, and settings that
  // differ from a new list's.
  const fullSource = async (guest: Guest) => {
    const id = await makeList(guest, { name: "Weekly" });
    const first = await addItem(guest, id, {
      name: "Milk",
      quantity: 2000,
      unitId: litre?.id,
      price: 349,
      categoryId: dairy?.id,
      note: "Fresh",
      checkedAt: new Date().toISOString(),
    });
    const second = await addItem(guest, id, { name: "Bread" });
    const third = await addItem(guest, id, {
      name: "Jam",
      unitLabel: "jar",
    });
    const orderId = await newOrder(guest);
    expect(
      (
        await patchList(guest, id, {
          sortByCategory: false,
          categoryOrderId: orderId,
        })
      ).statusCode,
    ).toBe(200);
    await database.db.execute(
      sql`UPDATE lists SET template_name = 'Base', note = 'Aisle 3' WHERE id = ${id}`,
    );
    return { id, orderId, items: [first, second, third] };
  };
  const copied = (item: ListItem) => ({
    name: item.name,
    quantity: item.quantity,
    unitId: item.unitId,
    unitLabel: item.unitLabel,
    price: item.price,
    categoryId: item.categoryId,
    note: item.note,
  });

  it("LST-3.3: PATCH on an archived list is 409 list_archived and changes nothing; { archived: false } alone passes", async () => {
    const id = await makeList(one);
    const done = await patchList(one, id, { archived: true });
    expect(done.statusCode).toBe(200);
    const { archivedAt } = listSchema.parse(done.json());
    expect(archivedAt).not.toBeNull();

    for (const payload of [
      { name: "New" },
      { sortByCategory: false },
      { categoryOrderId: null },
      { archived: true },
      { archived: false, name: "New" },
    ]) {
      const refused = await patchList(one, id, payload);
      expect(refused.statusCode).toBe(409);
      expect(refused.json()).toEqual(archived);
    }
    expect(await read(one, id)).toMatchObject({
      name: "L",
      sortByCategory: true,
      archivedAt,
    });

    const back = await patchList(one, id, { archived: false });
    expect(back.statusCode).toBe(200);
    expect(back.json()).toMatchObject({ archivedAt: null });
    expect((await patchList(one, id, { name: "New" })).statusCode).toBe(200);
  });

  it("LST-3.4: an archived list is still read, deleted and duplicated", async () => {
    const source = await fullSource(one);
    expect((await archive(one, [{ id: source.id }])).statusCode).toBe(204);
    expect((await read(one, source.id)).items).toHaveLength(3);

    const copyId = randomUUID();
    const copy = await one.inject({
      method: "POST",
      url: "/api/lists",
      payload: { id: copyId, name: "Copy", sourceListId: source.id },
    });
    expect(copy.statusCode).toBe(201);
    expect(copy.json()).toMatchObject({ archivedAt: null, itemCount: 3 });

    const removed = await app.inject({
      method: "DELETE",
      url: `/api/lists/${source.id}`,
      headers: {
        "sec-fetch-site": "same-origin",
        origin: testConfig().appOrigin,
        cookie: one.cookie,
      },
    });
    expect(removed.statusCode).toBe(204);
    expect((await read(one, copyId)).items).toHaveLength(3);
  });

  it("LST-3.1, LST-3.2: archives and unarchives one and many; foreign and missing IDs are skipped", async () => {
    const [a, b, c] = [
      await makeList(one),
      await makeList(one),
      await makeList(one),
    ];
    const theirs = await makeList(two);

    expect((await archive(one, [{ id: a }])).statusCode).toBe(204);
    expect((await read(one, a)).archivedAt).not.toBeNull();
    expect(
      (
        await archive(one, [
          { id: b },
          { id: c },
          { id: theirs },
          { id: randomUUID() },
        ])
      ).statusCode,
    ).toBe(204);
    for (const id of [b, c]) {
      expect((await read(one, id)).archivedAt).not.toBeNull();
    }
    expect((await read(two, theirs)).archivedAt).toBeNull();

    // The foreign list is archived by its owner; the other's unarchive skips it.
    expect((await archive(two, [{ id: theirs }])).statusCode).toBe(204);
    expect((await unarchive(one, [a])).statusCode).toBe(204);
    expect((await read(one, a)).archivedAt).toBeNull();
    expect(
      (await unarchive(one, [b, c, theirs, randomUUID()])).statusCode,
    ).toBe(204);
    for (const id of [b, c]) {
      expect((await read(one, id)).archivedAt).toBeNull();
    }
    expect((await read(two, theirs)).archivedAt).not.toBeNull();
  });

  it("LST-3.1: an archive with archivedAt keeps the date given; an archived list is never re-stamped", async () => {
    const [a, b] = [await makeList(one), await makeList(one)];
    const given = "2026-11-02T10:20:30.000Z";
    expect(
      (await archive(one, [{ id: a, archivedAt: given }, { id: b }]))
        .statusCode,
    ).toBe(204);
    expect((await read(one, a)).archivedAt).toBe(given);
    const stamped = (await read(one, b)).archivedAt;
    expect(stamped).not.toBeNull();

    expect(
      (
        await archive(one, [
          { id: a },
          { id: b, archivedAt: "2026-01-01T00:00:00.000Z" },
        ])
      ).statusCode,
    ).toBe(204);
    expect((await read(one, a)).archivedAt).toBe(given);
    expect((await read(one, b)).archivedAt).toBe(stamped);
  });

  it("LST-3.1: an archive of several lists keeps each one's own date given", async () => {
    const [a, b, c] = [
      await makeList(one),
      await makeList(one),
      await makeList(one),
    ];
    const dates = ["2026-11-02T10:20:30.000Z", "2026-11-03T11:21:31.000Z"];

    const response = await archive(one, [
      { id: a, archivedAt: dates[0] },
      { id: b, archivedAt: dates[1] },
      { id: c },
    ]);

    expect(response.statusCode).toBe(204);
    expect((await read(one, a)).archivedAt).toBe(dates[0]);
    expect((await read(one, b)).archivedAt).toBe(dates[1]);
    expect((await read(one, c)).archivedAt).not.toBeNull();
  });

  it("the archive routes are 401 without a session, 400 for a bad body, and make no workspace", async () => {
    for (const [url, payload] of [
      ["/api/lists/archive", { lists: [{ id: randomUUID() }] }],
      ["/api/lists/unarchive", { ids: [randomUUID()] }],
    ] as const) {
      const anonymous = await app.inject({
        method: "POST",
        url,
        headers: sameOrigin,
        payload,
      });
      expect(anonymous.statusCode).toBe(401);
      const bad = await one.inject({ method: "POST", url, payload: {} });
      expect(bad.statusCode).toBe(400);
      const fresh = await signIn(app);
      const none = await app.inject({
        method: "POST",
        url,
        headers: { ...sameOrigin, cookie: fresh },
        payload,
      });
      expect(none.statusCode).toBe(204);
    }
    expect(await count("workspaces")).toBe(2);
  });

  it("LST-4.1, LST-4.2: a duplicate copies the items' fields, unchecked, in order, with the settings and template name; a change to one leaves the other", async () => {
    const source = await fullSource(one);
    const copyId = randomUUID();
    const send = () =>
      one.inject({
        method: "POST",
        url: "/api/lists",
        payload: { id: copyId, name: "Weekly (2)", sourceListId: source.id },
      });
    const response = await send();
    expect(response.statusCode).toBe(201);
    expect(listSchema.parse(response.json())).toMatchObject({
      id: copyId,
      name: "Weekly (2)",
      sortByCategory: false,
      categoryOrderId: source.orderId,
      templateName: "Base",
      archivedAt: null,
      itemCount: 3,
      checkedCount: 0,
    });

    const copy = await read(one, copyId);
    expect(copy.items.map(copied)).toEqual(source.items.map(copied));
    // LST-7.1: a duplicate carries the list's note, a template doesn't.
    expect(copy.note).toBe("Aisle 3");
    const [templateId, fromTemplate] = [randomUUID(), randomUUID()];
    for (const [url, payload] of [
      ["/api/templates", { id: templateId, name: "T", sourceListId: copyId }],
      ["/api/lists", { id: fromTemplate, name: "From T", templateId }],
    ] as const) {
      const made = await one.inject({ method: "POST", url, payload });
      expect(made.statusCode).toBe(201);
    }
    expect((await read(one, fromTemplate)).note).toBeNull();
    expect(copy.items.every((i) => i.checkedAt === null)).toBe(true);
    const sourceIds = new Set(source.items.map((i) => i.id));
    expect(copy.items.some((i) => sourceIds.has(i.id))).toBe(false);

    // A repeated ID answers the list made and copies nothing again.
    const again = await send();
    expect(again.statusCode).toBe(200);
    expect((await read(one, copyId)).items).toHaveLength(3);

    const [item] = copy.items;
    const changed = await one.inject({
      method: "PATCH",
      url: `/api/lists/${copyId}/items/${item?.id ?? ""}`,
      payload: { name: "Oat milk" },
    });
    expect(changed.statusCode).toBe(200);
    expect((await read(one, source.id)).items.map(copied)).toEqual(
      source.items.map(copied),
    );
  });

  it("LST-4.1: a duplicate of a foreign or missing list is 404 and creates nothing", async () => {
    const theirs = await fullSource(two);
    const before = await count("lists");
    for (const sourceListId of [theirs.id, randomUUID()]) {
      const response = await one.inject({
        method: "POST",
        url: "/api/lists",
        payload: { id: randomUUID(), name: "Copy", sourceListId },
      });
      expect(response.statusCode).toBe(404);
      expect(response.json()).toEqual({
        error: { code: "not_found", message: "Not found" },
      });
    }
    expect(await count("lists")).toBe(before);
  });

  it("LST-4.1, TPL-3.1: a list from a missing template is 404 with the body of any other 404", async () => {
    const response = await one.inject({
      method: "POST",
      url: "/api/lists",
      payload: { id: randomUUID(), name: "Copy", templateId: randomUUID() },
    });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({
      error: { code: "not_found", message: "Not found" },
    });
  });

  it("LST-4.1: a duplicate of an empty list has no items; an item added right after a duplicate sorts after the copied ones", async () => {
    const empty = await makeList(one);
    const emptyCopy = await one.inject({
      method: "POST",
      url: "/api/lists",
      payload: { id: randomUUID(), name: "Copy", sourceListId: empty },
    });
    expect(emptyCopy.statusCode).toBe(201);
    expect(emptyCopy.json()).toMatchObject({ itemCount: 0 });

    const source = await makeList(one);
    // Enough items that a copy ending in the future would pass the next add.
    const names = Array.from({ length: 150 }, (_, i) => `Item ${String(i)}`);
    // In one insert: 150 requests pass the time limit on a busy machine.
    const rows = names.map(
      (name, i) =>
        sql`(${one.context.workspaceId}, ${uuidv7(1_000 + i)}, ${source}, ${name})`,
    );
    await database.db.execute(
      sql`INSERT INTO list_items (workspace_id, id, list_id, name) VALUES ${sql.join(rows, sql`, `)}`,
    );
    const copyId = randomUUID();
    await one.inject({
      method: "POST",
      url: "/api/lists",
      payload: { id: copyId, name: "Copy", sourceListId: source },
    });
    await addItem(one, copyId, { name: "Last" });

    expect((await read(one, copyId)).items.map((i) => i.name)).toEqual([
      ...names,
      "Last",
    ]);
  });

  it("TPL-2.2, TPL-3.1, TPL-3.2: a list from a template copies its items with the template's name; a change to the list leaves the template", async () => {
    const templateId = randomUUID();
    const orderId = await newOrder(one);
    const { workspaceId } = one.context;
    await database.db.execute(
      sql`INSERT INTO templates (workspace_id, id, name, sort_by_category, category_order_id) VALUES (${workspaceId}, ${templateId}, 'Party', false, ${orderId})`,
    );
    const itemIds = [uuidv7(1_000), uuidv7(2_000)];
    await database.db.execute(
      sql`INSERT INTO template_items (workspace_id, id, template_id, name, quantity, unit_id, unit_label, price, category_id, note) VALUES
        (${workspaceId}, ${itemIds[0]}, ${templateId}, 'Chips', 3000, ${litre?.id}, NULL, 199, ${dairy?.id}, 'Salted'),
        (${workspaceId}, ${itemIds[1]}, ${templateId}, 'Cola', NULL, NULL, 'can', NULL, NULL, NULL)`,
    );

    const listId = randomUUID();
    const response = await one.inject({
      method: "POST",
      url: "/api/lists",
      payload: { id: listId, name: "Saturday", templateId },
    });
    expect(response.statusCode).toBe(201);
    expect(response.json()).toMatchObject({
      templateName: "Party",
      sortByCategory: false,
      categoryOrderId: orderId,
      itemCount: 2,
      checkedCount: 0,
    });
    const list = await read(one, listId);
    expect(list.items.map(copied)).toEqual([
      {
        name: "Chips",
        quantity: 3000,
        unitId: litre?.id,
        unitLabel: null,
        price: 199,
        categoryId: dairy?.id,
        note: "Salted",
      },
      {
        name: "Cola",
        quantity: null,
        unitId: null,
        unitLabel: "can",
        price: null,
        categoryId: null,
        note: null,
      },
    ]);
    expect(list.items.some((i) => itemIds.includes(i.id))).toBe(false);

    const [item] = list.items;
    await one.inject({
      method: "PATCH",
      url: `/api/lists/${listId}/items/${item?.id ?? ""}`,
      payload: { name: "Crisps" },
    });
    const names = await database.db.execute<{ name: string }>(
      sql`SELECT name FROM template_items ORDER BY id`,
    );
    expect(names.rows.map((r) => r.name)).toEqual(["Chips", "Cola"]);

    const theirs = await two.inject({
      method: "POST",
      url: "/api/lists",
      payload: { id: randomUUID(), name: "Mine", templateId },
    });
    expect(theirs.statusCode).toBe(404);
  });

  it("LST-8.1: a new list has the workspace's currency; a duplicate, a template from a list and a list from a template keep the source's", async () => {
    const setCurrency = async (currency: string) => {
      const response = await one.inject({
        method: "PATCH",
        url: "/api/workspace",
        payload: { currency },
      });
      expect(response.statusCode).toBe(204);
    };
    const create = async (url: string, payload: object) => {
      const id = randomUUID();
      const response = await one.inject({
        method: "POST",
        url,
        payload: { id, name: id, ...payload },
      });
      expect(response.statusCode).toBe(201);
      return id;
    };
    await setCurrency("PLN");
    const source = await create("/api/lists", {});
    await create("/api/templates", {});
    await setCurrency("USD");
    const copy = await create("/api/lists", { sourceListId: source });
    const template = await create("/api/templates", { sourceListId: source });
    const fromTemplate = await create("/api/lists", { templateId: template });
    const fresh = await create("/api/lists", {});

    const stored = await database.db
      .select({ id: lists.id, currency: lists.currency })
      .from(lists);
    expect(new Map(stored.map((l) => [l.id, l.currency]))).toEqual(
      new Map([
        [source, "PLN"],
        [copy, "PLN"],
        [fromTemplate, "PLN"],
        [fresh, "USD"],
      ]),
    );
    const kept = await database.db
      .select({ currency: templates.currency })
      .from(templates);
    expect(kept).toEqual([{ currency: "PLN" }, { currency: "PLN" }]);
  });

  it("LIM-1.1, LIM-1.8: at 199 lists a duplicate of 500 items passes; at 200, archived ones included, it adds nothing", async () => {
    const source = await makeList(one);
    const { workspaceId } = one.context;
    await database.db
      .execute(sql`INSERT INTO list_items (workspace_id, id, list_id, name)
      SELECT ${workspaceId}, gen_random_uuid(), ${source}, 'x' || n FROM generate_series(1, 500) AS n`);
    await database.db
      .execute(sql`INSERT INTO lists (workspace_id, id, name, archived_at)
      SELECT ${workspaceId}, gen_random_uuid(), 'x', now() FROM generate_series(1, 198)`);
    const duplicate = () =>
      one.inject({
        method: "POST",
        url: "/api/lists",
        payload: { id: randomUUID(), name: "Copy", sourceListId: source },
      });

    const passed = await duplicate();
    expect(passed.statusCode).toBe(201);
    expect(passed.json()).toMatchObject({ itemCount: 500 });
    expect(await count("list_items")).toBe(1000);

    const refused = await duplicate();
    expect(refused.statusCode).toBe(409);
    expect(refused.json()).toMatchObject({ error: { code: "quota_exceeded" } });
    expect(await count("lists")).toBe(200);
    expect(await count("list_items")).toBe(1000);
  });

  it("PATCH sets categoryOrderId and clears it with null; an unknown order is 404", async () => {
    const id = await makeList(one);
    const orderId = await newOrder(one);
    const set = await patchList(one, id, { categoryOrderId: orderId });
    expect(set.json()).toMatchObject({ categoryOrderId: orderId });
    const cleared = await patchList(one, id, { categoryOrderId: null });
    expect(cleared.statusCode).toBe(200);
    expect(cleared.json()).toMatchObject({ categoryOrderId: null });
    expect((await read(one, id)).categoryOrderId).toBeNull();

    const theirs = await newOrder(two);
    const unknown = await patchList(one, id, { categoryOrderId: theirs });
    expect(unknown.statusCode).toBe(404);
    expect((await read(one, id)).categoryOrderId).toBeNull();
  });

  it("LST-8.2: PATCH sets the currency and no price; JPY is 400, an archived list refuses", async () => {
    const id = await makeList(one);
    await addItem(one, id, { name: "Milk", price: 349 });
    const changed = await patchList(one, id, { currency: "PLN" });
    expect(changed.statusCode).toBe(200);
    expect(changed.json()).toMatchObject({ currency: "PLN" });
    const after = await read(one, id);
    expect(after.currency).toBe("PLN");
    expect(after.items[0]?.price).toBe(349);
    expect((await patchList(one, id, { currency: "JPY" })).statusCode).toBe(
      400,
    );

    await archive(one, [{ id }]);
    const refused = await patchList(one, id, { currency: "USD" });
    expect(refused.statusCode).toBe(409);
    expect(refused.json()).toMatchObject(archived);
    expect((await read(one, id)).currency).toBe("PLN");
  });

  it("LST-8.3: POST /lists/currency changes my unarchived lists in another currency", async () => {
    const first = await makeList(one);
    const second = await makeList(one);
    const same = await makeList(one);
    const kept = await makeList(one);
    const theirs = await makeList(two);
    await patchList(one, same, { currency: "PLN" });
    await archive(one, [{ id: kept }]);
    const made = await one.inject({
      method: "POST",
      url: "/api/templates",
      payload: { id: randomUUID(), name: "T" },
    });
    expect(made.statusCode).toBe(201);

    const response = await one.inject({
      method: "POST",
      url: "/api/lists/currency",
      payload: { currency: "PLN" },
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ changed: 2 });
    for (const id of [first, second, same])
      expect((await read(one, id)).currency).toBe("PLN");
    expect((await read(one, kept)).currency).toBe("EUR");
    expect((await read(two, theirs)).currency).toBe("EUR");
    expect(made.json()).toMatchObject({ currency: "EUR" });
    const template = await one.inject({
      method: "GET",
      url: `/api/templates/${made.json<{ id: string }>().id}`,
    });
    expect(template.json()).toMatchObject({ currency: "EUR" });
  });
});
