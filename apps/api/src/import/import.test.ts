// What is tested: the two writes of the import (routes.ts): importing a guest's
// lists and discarding them, also two at once and over the quotas.
//
// Cases:
// - POST /api/import:
//   - ACC-4.2, ACC-4.3, ACC-4.6, ACC-4.7: importing two of three lists copies
//     them with their items and fields, maps categories and units, and deletes
//     the guest with the third
//   - UNT-1.3: a guest item whose unit the account lacks arrives with the
//     unit's name as its label
//   - the import creates the account's workspace when it had none
//   - ACC-4.4: after an import, GET answers 204 and a second POST 409
//     nothing_to_import
//   - POST /api/import refuses an empty array, a repeated ID and another
//     guest's list with 400, and changes nothing
//   - a failure after the insert leaves both workspaces as they were
//   - two imports at once on one session: one 200, one 409, the lists copied
//     once
//   - two sign-ins with one guest's cookie, imports at once: one 200, one 409,
//     the lists copied once
//   - ACC-4.2: lists and items made in one millisecond keep their order in the
//     copies
//   - a guest category chain that loops copies the items by the category's name
//   - POST /api/import answers 401 without a session and 404 for a guest's
//     session
//   - ACC-4.4: discarding deletes the guest, its workspace and lists; GET
//     answers 204 and a second discard 409
//   - a discard with a body is refused with 400 and deletes nothing
//   - a discard and an import at once: one 200, one 409
//   - POST /api/import/discard answers 401 without a session and 404 for a
//     guest's session
// - the import routes under load and refusal:
//   - on each of the three routes a refusal stops the handler, so nothing is
//     logged as a failure
//   - ACC-4.4: an import and a discard wait for the guest's row, and find the
//     guest gone when it is released
//   - GET /api/import reads without waiting for a lock on the guest
//   - ACC-4.2: a guest list of exactly 2000 items is copied whole
// - POST /api/import templates and own products:
//   - ACC-4.2, ACC-4.7, CAT-4.6: ticked templates are copied with their items
//     and no saved order, unticked ones are deleted with the guest
//   - ACC-4.2: an empty listIds imports the ticked templates alone
//   - LST-7.1: an imported list keeps its note
//   - LST-8.1: a list and a template keep their currency in an account with
//     another one
//   - ACC-4.2: an archived list stays archived, keeps its template's name and
//     has no saved order
//   - ACC-4.2: a template whose name the account has gets " 2" or the next
//     free number
//   - ACC-4.11: own products the account lacks are copied, matched; on a clash
//     the account's stays
//   - ACC-4.11: untouched seed products are not copied
//   - ACC-4.12: with the two catalogs in different languages, starting
//     categories and units match, renamed ones do not, and an unmatched unit
//     leaves the guest's name for it
//   - ACC-4.12: a starting product the account has in another language is not
//     copied when the guest changed its price; the guest's own product with
//     the name of one is
//   - ACC-4.5: over the products or templates limit, or a template over the
//     items limit, nothing is imported and the guest stays
//   - another guest's template is refused with 400
//   - ACC-4.4: a guest with one list and one template, no products, is asked
//   - ACC-4.2: a template of 1001 items is copied whole
//   - ACC-4.11: 1001 own products are copied whole
// - POST /api/import quotas:
//   - ACC-4.5: an import that would pass the lists limit is refused with 409,
//     copies nothing and keeps the guest; fewer lists then pass
//   - ACC-4.5: with one list in the account the message says '1 list'
//   - LIM-1.8: a list over the items limit refuses the import with 409, copies
//     nothing and keeps the guest; unticked it passes

import { randomUUID } from "node:crypto";
import { importSummarySchema } from "@szop/shared";
import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
} from "vitest";
import { buildApp } from "../app.ts";
import type { Limits } from "../limits/limits.ts";
import { sameOrigin, signIn } from "../test/auth.ts";
import { testCatalog, testSeed } from "../test/catalog.ts";
import { testConfig } from "../test/config.ts";
import { useTestDatabase } from "../test/database.ts";
import { captureLog } from "../test/log.ts";
import { guestThenAccount } from "../test/guest-then-account.ts";
import { fakeEmail, signInRequest } from "../test/registration.ts";
import { testRedis } from "../test/redis.ts";

// Any message with a word in it: the body's message is for people to read.
const someText = expect.stringMatching(/\S/) as string;

const DAIRY = "00000000-0000-5000-8000-000000000001";
const MILK = "00000000-0000-5000-8000-000000000002";
const LITRE = "00000000-0000-5000-8000-000000000004";

describe("POST /api/import", () => {
  const database = useTestDatabase();

  let app: FastifyInstance;
  let fake: ReturnType<typeof fakeEmail>;

  beforeEach(() => {
    fake = fakeEmail();
    app = buildApp({
      config: testConfig(),
      db: database.db,
      catalog: testCatalog,
      email: fake.sender,
      breachFetch: () => Promise.resolve(new Response("")),
      redis: testRedis(),
    });
  });

  afterEach(async () => {
    await app.close();
  });

  const request = (method: "GET" | "POST", cookie?: string, payload?: object) =>
    app.inject({
      method,
      url: "/api/import",
      headers: { ...sameOrigin, ...(cookie ? { cookie } : {}) },
      ...(payload ? { payload: { templateIds: [], ...payload } } : {}),
    });

  const run = async (...queries: ReturnType<typeof sql>[]) => {
    for (const query of queries) await database.db.execute(query);
  };

  const rows = async <T extends Record<string, unknown>>(
    query: ReturnType<typeof sql>,
  ) => (await database.db.execute<T>(query)).rows;

  const workspaceOf = async (userId: string) =>
    (
      await rows<{ id: string }>(
        sql`SELECT id FROM workspaces WHERE user_id = ${userId}`,
      )
    )[0]?.id;

  // The account's workspace: made by its first list, as in the app.
  async function accountWorkspace(cookie: string, email: string) {
    await app.inject({
      method: "POST",
      url: "/api/lists",
      headers: { ...sameOrigin, cookie },
      payload: { id: randomUUID(), name: "Mine" },
    });
    return (
      await rows<{ id: string }>(
        sql`SELECT w.id FROM workspaces w JOIN users u ON u.id = w.user_id WHERE u.email = ${email}`,
      )
    )[0]?.id;
  }

  it("UNT-1.3: a guest item whose unit the account lacks arrives with the unit's name as its label", async () => {
    const { cookie, guest, account } = await guestThenAccount(
      app,
      database.db,
      fake,
      { itemCounts: [0] },
    );
    const guestWs = (await workspaceOf(guest.userId)) ?? "";
    const accountWs = (await accountWorkspace(cookie, account.email)) ?? "";
    const box = randomUUID();
    await run(
      sql`INSERT INTO units (workspace_id, id, name) VALUES (${guestWs}, ${box}, 'box')`,
      sql`INSERT INTO list_items (workspace_id, id, list_id, name, unit_id)
        VALUES (${guestWs}, ${randomUUID()}, ${guest.listIds[0]}, 'Tea', ${box}),
          (${guestWs}, ${randomUUID()}, ${guest.listIds[0]}, 'Plain', NULL)`,
      sql`INSERT INTO list_items (workspace_id, id, list_id, name, unit_label)
        VALUES (${guestWs}, ${randomUUID()}, ${guest.listIds[0]}, 'Kept', 'pack')`,
    );

    const response = await request("POST", cookie, {
      listIds: guest.listIds,
    });

    expect(response.statusCode).toBe(200);
    const copied = await rows<{
      name: string;
      unit_id: string | null;
      unit_label: string | null;
    }>(
      sql`SELECT name, unit_id, unit_label FROM list_items WHERE workspace_id = ${accountWs} ORDER BY name`,
    );
    expect(copied).toEqual([
      { name: "Kept", unit_id: null, unit_label: "pack" },
      { name: "Plain", unit_id: null, unit_label: null },
      { name: "Tea", unit_id: null, unit_label: "box" },
    ]);
  });

  it("ACC-4.2, ACC-4.3, ACC-4.6, ACC-4.7: importing two of three lists copies them with their items and fields, maps categories and units, and deletes the guest with the third", async () => {
    const { cookie, guest, account } = await guestThenAccount(
      app,
      database.db,
      fake,
      {
        itemCounts: [0, 0, 0],
      },
    );
    const guestWs = (await workspaceOf(guest.userId)) ?? "";
    const accountWs = (await accountWorkspace(cookie, account.email)) ?? "";
    const [l0, l1, l2] = guest.listIds;

    // The account's catalog differs from the guest's: Milk is renamed (same
    // ID), the litre is gone, "pcs" and "Fruit" have other IDs.
    const [gPcs, aPcs, gFruit, aFruit] = [
      randomUUID(),
      randomUUID(),
      randomUUID(),
      randomUUID(),
    ];
    await run(
      sql`UPDATE categories SET name = 'Cheese' WHERE workspace_id = ${accountWs} AND id = ${MILK}`,
      sql`DELETE FROM units WHERE workspace_id = ${accountWs} AND id = ${LITRE}`,
      sql`INSERT INTO units (workspace_id, id, name) VALUES (${guestWs}, ${gPcs}, 'pcs'), (${accountWs}, ${aPcs}, ' PCS')`,
      sql`INSERT INTO categories (workspace_id, id, position, name) VALUES (${guestWs}, ${gFruit}, 5, 'Fruit'), (${accountWs}, ${aFruit}, 6, 'fruit')`,
      sql`UPDATE lists SET sort_by_category = false, created_at = '2026-01-01T10:00:00Z' WHERE workspace_id = ${guestWs} AND id = ${l0}`,
    );
    const item = (
      id: string,
      listId: string | undefined,
      name: string,
      category: string | null,
      unit: string | null,
    ) => sql`INSERT INTO list_items
      (workspace_id, id, list_id, name, quantity, unit_id, price, category_id, note, checked_at, created_at)
      VALUES (${guestWs}, ${id}, ${listId}, ${name}, 2500, ${unit}, 199, ${category}, 'a note', '2026-01-03T10:00:00Z', '2026-01-02T10:00:00Z')`;
    await database.db.execute(item(randomUUID(), l0, "Milky", MILK, LITRE));
    await database.db.execute(item(randomUUID(), l0, "Dairyish", DAIRY, gPcs));
    await database.db.execute(item(randomUUID(), l1, "Apple", gFruit, null));
    await database.db.execute(
      item(randomUUID(), l2, "Left behind", null, null),
    );

    const response = await request("POST", cookie, { listIds: [l0, l1] });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ imported: 2 });
    const copied = await rows<{
      name: string;
      list: string;
      sort: boolean;
      qty: number;
      price: number;
      note: string;
      category_id: string | null;
      unit_id: string | null;
      checked: string;
      created: string;
    }>(sql`SELECT i.name, l.name AS list, l.sort_by_category AS sort,
        i.quantity AS qty, i.price, i.note, i.category_id, i.unit_id,
        i.checked_at::text AS checked, i.created_at::text AS created
      FROM list_items i JOIN lists l ON l.workspace_id = i.workspace_id AND l.id = i.list_id
      WHERE i.workspace_id = ${accountWs} ORDER BY i.name`);
    const by = Object.fromEntries(copied.map((r) => [r.name, r]));
    expect(Object.keys(by)).toEqual(["Apple", "Dairyish", "Milky"]);
    expect(by["Milky"]).toMatchObject({
      list: "Guest list 0",
      sort: false,
      qty: 2500,
      price: 199,
      note: "a note",
      category_id: null,
      unit_id: null,
    });
    expect(by["Milky"]?.created).toContain("2026-01-02 10:00:00");
    expect(by["Milky"]?.checked).toContain("2026-01-03 10:00:00");
    expect(by["Dairyish"]).toMatchObject({ category_id: DAIRY, unit_id: aPcs });
    expect(by["Apple"]).toMatchObject({
      list: "Guest list 1",
      category_id: aFruit,
      unit_id: null,
    });
    const names = await rows<{ name: string; created: string }>(
      sql`SELECT name, created_at::text AS created FROM lists WHERE workspace_id = ${accountWs} ORDER BY name`,
    );
    expect(names.map((r) => r.name)).toEqual([
      "Guest list 0",
      "Guest list 1",
      "Mine",
    ]);
    expect(names[0]?.created).toContain("2026-01-01 10:00:00");

    expect(
      await rows(sql`SELECT 1 FROM users WHERE id = ${guest.userId}`),
    ).toEqual([]);
    expect(
      await rows(sql`SELECT 1 FROM workspaces WHERE id = ${guestWs}`),
    ).toEqual([]);
    expect(
      await rows(sql`SELECT 1 FROM lists WHERE workspace_id = ${guestWs}`),
    ).toEqual([]);
  });

  it("the import creates the account's workspace when it had none", async () => {
    const { cookie, account } = await guestThenAccount(app, database.db, fake, {
      itemCounts: [1],
    });
    const summary = importSummarySchema.parse(
      (await request("GET", cookie)).json(),
    );

    const response = await request("POST", cookie, {
      listIds: summary.lists.map((l) => l.id),
    });

    expect(response.statusCode).toBe(200);
    const own = await rows<{ n: string }>(sql`
      SELECT count(*) AS n FROM lists l JOIN workspaces w ON w.id = l.workspace_id
      JOIN users u ON u.id = w.user_id WHERE u.email = ${account.email}`);
    expect(own[0]?.n).toBe("1");
    const cats = await rows<{ n: string }>(sql`
      SELECT count(*) AS n FROM categories c JOIN workspaces w ON w.id = c.workspace_id
      JOIN users u ON u.id = w.user_id WHERE u.email = ${account.email}`);
    expect(cats[0]?.n).toBe(String(testCatalog.categories.length));
  });

  it("ACC-4.4: after an import, GET answers 204 and a second POST 409 nothing_to_import", async () => {
    const { cookie, guest } = await guestThenAccount(app, database.db, fake);
    await request("POST", cookie, { listIds: guest.listIds });

    expect((await request("GET", cookie)).statusCode).toBe(204);
    const again = await request("POST", cookie, { listIds: guest.listIds });
    expect(again.statusCode).toBe(409);
    expect(again.json()).toMatchObject({
      error: {
        code: "nothing_to_import",
        message: someText,
      },
    });
  });

  it("POST /api/import refuses an empty array, a repeated ID and another guest's list with 400, and changes nothing", async () => {
    const first = await guestThenAccount(app, database.db, fake);
    const second = await guestThenAccount(app, database.db, fake, {
      account: first.account,
    });
    const [mine] = first.guest.listIds;
    const [other] = second.guest.listIds;

    // An empty choice is valid now (a guest with only own products).
    for (const listIds of [[mine, mine]]) {
      const response = await request("POST", first.cookie, { listIds });
      expect(response.statusCode).toBe(400);
      expect(response.json()).toMatchObject({
        error: { code: "invalid_input" },
      });
    }
    for (const listIds of [[mine, other], [randomUUID()]]) {
      const response = await request("POST", first.cookie, { listIds });
      expect(response.statusCode).toBe(400);
      expect(response.json()).toMatchObject({
        error: { code: "unknown_list", message: someText },
      });
    }
    const noBody = await request("POST", first.cookie, {});
    expect(noBody.statusCode).toBe(400);
    expect(noBody.json()).toMatchObject({ error: { code: "invalid_input" } });
    const unknown = await request("POST", first.cookie, { listIds: [other] });
    expect(unknown.json()).toMatchObject({
      error: { code: "unknown_list", message: someText },
    });

    expect(
      (await rows(sql`SELECT 1 FROM users WHERE id = ${first.guest.userId}`))
        .length,
    ).toBe(1);
    expect(
      (await rows(sql`SELECT 1 FROM lists WHERE name LIKE 'Guest list%'`))
        .length,
    ).toBe(4);
    expect(
      (
        await rows(
          sql`SELECT 1 FROM workspaces WHERE user_id IN (SELECT id FROM users WHERE email = ${first.account.email})`,
        )
      ).length,
    ).toBe(0);
  });

  it("a failure after the insert leaves both workspaces as they were", async () => {
    const { cookie, guest, account } = await guestThenAccount(
      app,
      database.db,
      fake,
      {
        itemCounts: [1, 1, 1],
      },
    );
    const accountWs = (await accountWorkspace(cookie, account.email)) ?? "";
    // Fails the last step, the deletion of this guest.
    // Not a `finally`: a test that times out never reaches it.
    onTestFinished(async () => {
      await run(sql`DROP FUNCTION IF EXISTS fail_guest_delete CASCADE`);
    });
    await run(
      sql.raw(`CREATE FUNCTION fail_guest_delete() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
          IF OLD.id = '${guest.userId}' THEN RAISE EXCEPTION 'test failure'; END IF;
          RETURN OLD;
        END $$`),
      sql`CREATE TRIGGER fail_guest_delete BEFORE DELETE ON users
        FOR EACH ROW EXECUTE FUNCTION fail_guest_delete()`,
    );
    const response = await request("POST", cookie, {
      listIds: guest.listIds.slice(0, 2),
    });
    expect(response.statusCode).toBe(500);

    const own = await rows(
      sql`SELECT 1 FROM lists WHERE workspace_id = ${accountWs}`,
    );
    expect(own.length).toBe(1);
    const guestWs = await workspaceOf(guest.userId);
    expect(
      (await rows(sql`SELECT 1 FROM lists WHERE workspace_id = ${guestWs}`))
        .length,
    ).toBe(3);
    expect((await request("GET", cookie)).statusCode).toBe(200);
  });

  it("two imports at once on one session: one 200, one 409, the lists copied once", async () => {
    const { cookie, guest, account } = await guestThenAccount(
      app,
      database.db,
      fake,
      {
        itemCounts: [2, 1],
      },
    );
    const accountWs = (await accountWorkspace(cookie, account.email)) ?? "";

    const answers = await Promise.all([
      request("POST", cookie, { listIds: guest.listIds }),
      request("POST", cookie, { listIds: guest.listIds }),
    ]);

    expect(answers.map((r) => r.statusCode).sort()).toEqual([200, 409]);
    expect(
      (await rows(sql`SELECT 1 FROM lists WHERE workspace_id = ${accountWs}`))
        .length,
    ).toBe(3);
    expect(
      (
        await rows(
          sql`SELECT 1 FROM list_items WHERE workspace_id = ${accountWs}`,
        )
      ).length,
    ).toBe(3);
  });

  it("two sign-ins with one guest's cookie, imports at once: one 200, one 409, the lists copied once", async () => {
    const { cookie, guest, account } = await guestThenAccount(
      app,
      database.db,
      fake,
      { itemCounts: [2, 1] },
    );
    const accountWs = (await accountWorkspace(cookie, account.email)) ?? "";
    const second = await signInRequest(app, account, { cookie: guest.cookie });
    const secondCookie = second.cookies
      .map((c) => `${c.name}=${c.value}`)
      .join("; ");

    const answers = await Promise.all([
      request("POST", cookie, { listIds: guest.listIds }),
      request("POST", secondCookie, { listIds: guest.listIds }),
    ]);

    expect(answers.map((r) => r.statusCode).sort()).toEqual([200, 409]);
    expect(
      (await rows(sql`SELECT 1 FROM lists WHERE workspace_id = ${accountWs}`))
        .length,
    ).toBe(3);
    expect(
      (
        await rows(
          sql`SELECT 1 FROM list_items WHERE workspace_id = ${accountWs}`,
        )
      ).length,
    ).toBe(3);
  });

  it("ACC-4.2: lists and items made in one millisecond keep their order in the copies", async () => {
    const { cookie, guest, account } = await guestThenAccount(
      app,
      database.db,
      fake,
      {
        itemCounts: [0, 0, 0],
      },
    );
    const guestWs = (await workspaceOf(guest.userId)) ?? "";
    await database.db.execute(
      sql`UPDATE lists SET created_at = '2026-01-01T10:00:00Z' WHERE workspace_id = ${guestWs}`,
    );
    const l0 = guest.listIds[0];
    for (const n of [0, 1, 2, 3]) {
      await database.db
        .execute(sql`INSERT INTO list_items (workspace_id, id, list_id, name, created_at)
        VALUES (${guestWs}, ${`00000000-0000-7000-8000-00000000000${String(n)}`}, ${l0}, ${`Item ${String(n)}`}, '2026-01-01T10:00:00Z')`);
    }
    const original = await rows<{ name: string }>(
      sql`SELECT name FROM lists WHERE workspace_id = ${guestWs} ORDER BY created_at, id`,
    );

    await request("POST", cookie, { listIds: guest.listIds });

    const copy = await rows<{ name: string }>(sql`SELECT l.name FROM lists l
      JOIN workspaces w ON w.id = l.workspace_id JOIN users u ON u.id = w.user_id
      WHERE u.email = ${account.email} ORDER BY l.id`);
    expect(copy.map((r) => r.name)).toEqual(original.map((r) => r.name));
    const items = await rows<{
      name: string;
    }>(sql`SELECT i.name FROM list_items i
      JOIN workspaces w ON w.id = i.workspace_id JOIN users u ON u.id = w.user_id
      WHERE u.email = ${account.email} ORDER BY i.id`);
    expect(items.map((r) => r.name)).toEqual([
      "Item 0",
      "Item 1",
      "Item 2",
      "Item 3",
    ]);
  });

  it("a guest category chain that loops copies the items by the category's name", async () => {
    const { cookie, guest, account } = await guestThenAccount(
      app,
      database.db,
      fake,
      {
        itemCounts: [0],
      },
    );
    const guestWs = (await workspaceOf(guest.userId)) ?? "";
    const accountWs = (await accountWorkspace(cookie, account.email)) ?? "";
    const [a, b] = [randomUUID(), randomUUID()];
    await run(
      sql`INSERT INTO categories (workspace_id, id, position, name) VALUES (${guestWs}, ${a}, 7, 'Loop'), (${guestWs}, ${b}, 8, 'Other')`,
      sql`UPDATE categories SET parent_id = ${b} WHERE workspace_id = ${guestWs} AND id = ${a}`,
      sql`UPDATE categories SET parent_id = ${a} WHERE workspace_id = ${guestWs} AND id = ${b}`,
      sql`INSERT INTO categories (workspace_id, id, position, name) VALUES (${accountWs}, ${randomUUID()}, 9, 'LOOP')`,
      sql`INSERT INTO list_items (workspace_id, id, list_id, name, category_id)
        VALUES (${guestWs}, ${randomUUID()}, ${guest.listIds[0]}, 'Looped', ${a})`,
    );

    const response = await request("POST", cookie, { listIds: guest.listIds });

    expect(response.statusCode).toBe(200);
    const [row] = await rows<{
      name: string;
    }>(sql`SELECT c.name FROM list_items i
      JOIN categories c ON c.workspace_id = i.workspace_id AND c.id = i.category_id
      WHERE i.workspace_id = ${accountWs}`);
    expect(row?.name).toBe("LOOP");
  });

  it("POST /api/import answers 401 without a session and 404 for a guest's session", async () => {
    const none = await request("POST", undefined, { listIds: [randomUUID()] });
    expect(none.statusCode).toBe(401);
    expect(none.json()).toMatchObject({
      error: { code: "unauthorized", message: someText },
    });
    const guest = await request("POST", await signIn(app), {
      listIds: [randomUUID()],
    });
    expect(guest.statusCode).toBe(404);
    expect(guest.json()).toMatchObject({
      error: { code: "not_found", message: someText },
    });
  });

  const discard = (cookie?: string, payload: object = {}) =>
    app.inject({
      method: "POST",
      url: "/api/import/discard",
      headers: { ...sameOrigin, ...(cookie ? { cookie } : {}) },
      payload,
    });

  it("ACC-4.4: discarding deletes the guest, its workspace and lists; GET answers 204 and a second discard 409", async () => {
    const { cookie, guest, account } = await guestThenAccount(
      app,
      database.db,
      fake,
    );
    const guestWs = (await workspaceOf(guest.userId)) ?? "";
    const accountWs = (await accountWorkspace(cookie, account.email)) ?? "";

    const answer = await discard(cookie);

    expect(answer.statusCode).toBe(200);
    expect(answer.json()).toEqual({ discarded: 2 });
    expect(
      await rows(sql`SELECT 1 FROM users WHERE id = ${guest.userId}`),
    ).toHaveLength(0);
    expect(
      await rows(sql`SELECT 1 FROM lists WHERE workspace_id = ${guestWs}`),
    ).toHaveLength(0);
    expect(
      await rows(sql`SELECT 1 FROM lists WHERE workspace_id = ${accountWs}`),
    ).toHaveLength(1);
    expect((await request("GET", cookie)).statusCode).toBe(204);
    const again = await discard(cookie);
    expect(again.statusCode).toBe(409);
    expect(again.json()).toMatchObject({
      error: {
        code: "nothing_to_import",
        message: someText,
      },
    });
  });

  it("a discard with a body is refused with 400 and deletes nothing", async () => {
    const { cookie, guest } = await guestThenAccount(app, database.db, fake);

    const answer = await discard(cookie, { x: 1 });

    expect(answer.statusCode).toBe(400);
    expect(
      await rows(sql`SELECT 1 FROM users WHERE id = ${guest.userId}`),
    ).toHaveLength(1);
  });

  it("a discard and an import at once: one 200, one 409", async () => {
    const { cookie, guest } = await guestThenAccount(app, database.db, fake);

    const answers = await Promise.all([
      discard(cookie),
      request("POST", cookie, { listIds: guest.listIds }),
    ]);

    expect(answers.map((r) => r.statusCode).sort()).toEqual([200, 409]);
  });

  it("POST /api/import/discard answers 401 without a session and 404 for a guest's session", async () => {
    const none = await discard();
    expect(none.statusCode).toBe(401);
    expect(none.json()).toMatchObject({
      error: { code: "unauthorized", message: someText },
    });
    const guest = await discard(await signIn(app));
    expect(guest.statusCode).toBe(404);
    expect(guest.json()).toMatchObject({
      error: { code: "not_found", message: someText },
    });
  });
});

describe("the import routes under load and refusal", () => {
  const database = useTestDatabase();
  let app: FastifyInstance;
  let fake: ReturnType<typeof fakeEmail>;
  let log: ReturnType<typeof captureLog>;

  beforeEach(() => {
    fake = fakeEmail();
    log = captureLog();
    app = buildApp({
      // The 2000-item test is about chunked inserts, so its limit is raised.
      config: testConfig({ logLevel: "error", limits: { itemsPerList: 2000 } }),
      db: database.db,
      catalog: testCatalog,
      email: fake.sender,
      logStream: log.stream,
      breachFetch: () => Promise.resolve(new Response("")),
      redis: testRedis(),
    });
  });

  afterEach(async () => {
    await app.close();
  });

  const call = (
    method: "GET" | "POST",
    url: string,
    cookie?: string,
    payload?: object,
  ) =>
    app.inject({
      method,
      url,
      headers: { ...sameOrigin, ...(cookie ? { cookie } : {}) },
      ...(payload ? { payload } : {}),
    });

  it.each([
    ["GET", "/api/import", undefined],
    ["POST", "/api/import", { listIds: [randomUUID()], templateIds: [] }],
    ["POST", "/api/import/discard", {}],
  ] as const)(
    "%s %s: a refusal stops the handler, so nothing is logged as a failure",
    async (method, url, payload) => {
      const guest = await signIn(app);

      expect((await call(method, url, undefined, payload)).statusCode).toBe(
        401,
      );
      expect((await call(method, url, guest, payload)).statusCode).toBe(404);

      expect(log.lines()).toEqual([]);
    },
  );

  // Holds the guest's row locked in another transaction, and deletes the guest
  // there, until `release` is called: whoever waits for the lock then finds no
  // guest, and one that did not wait has already answered.
  async function holdingGuest(guestId: string) {
    let release = () => {};
    const released = new Promise<void>((resolve) => {
      release = resolve;
    });
    let locked = () => {};
    const isLocked = new Promise<void>((resolve) => {
      locked = resolve;
    });
    const holder = database.db.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT id FROM users WHERE id = ${guestId} FOR UPDATE`,
      );
      await tx.execute(sql`DELETE FROM users WHERE id = ${guestId}`);
      locked();
      await released;
    });
    await isLocked;
    return { release, holder };
  }
  const wait = (ms: number) =>
    new Promise((resolve) => setTimeout(resolve, ms));

  it.each([
    [
      "an import",
      "/api/import",
      (ids: string[]) => ({ listIds: ids, templateIds: [] }),
    ],
    ["a discard", "/api/import/discard", () => ({})],
  ] as const)(
    "ACC-4.4: %s waits for the guest's row, and finds the guest gone when it is released",
    async (_name, url, payload) => {
      const { cookie, guest } = await guestThenAccount(app, database.db, fake);
      const { release, holder } = await holdingGuest(guest.userId);

      let answered = false;
      const answer = call("POST", url, cookie, payload(guest.listIds)).then(
        (r) => {
          answered = true;
          return r;
        },
      );
      await wait(300);
      expect(answered).toBe(false);
      release();
      await holder;

      expect((await answer).statusCode).toBe(409);
    },
  );

  it("GET /api/import reads without waiting for a lock on the guest", async () => {
    const { cookie, guest } = await guestThenAccount(app, database.db, fake);
    const { release, holder } = await holdingGuest(guest.userId);

    const answer = await Promise.race([
      call("GET", "/api/import", cookie),
      wait(1500).then(() => "blocked" as const),
    ]);
    release();
    await holder;

    expect(answer).not.toBe("blocked");
  });

  it("ACC-4.2: a guest list of exactly 2000 items is copied whole", async () => {
    const { cookie, guest } = await guestThenAccount(app, database.db, fake, {
      itemCounts: [0],
    });
    await database.db
      .execute(sql`INSERT INTO list_items (workspace_id, id, list_id, name)
      SELECT l.workspace_id, gen_random_uuid(), l.id, 'Item ' || n
      FROM lists l, generate_series(1, 2000) n WHERE l.id = ${guest.listIds[0]}`);

    const answer = await call("POST", "/api/import", cookie, {
      listIds: guest.listIds,
      templateIds: [],
    });

    expect(answer.statusCode).toBe(200);
    const { rows } = await database.db.execute<{ n: string }>(
      sql`SELECT count(*) AS n FROM list_items i JOIN workspaces w ON w.id = i.workspace_id
        JOIN users u ON u.id = w.user_id WHERE u.is_anonymous = false`,
    );
    expect(rows[0]?.n).toBe("2000");
  });
});

describe("POST /api/import quotas", () => {
  const database = useTestDatabase();

  let app: FastifyInstance;
  let fake: ReturnType<typeof fakeEmail>;

  beforeEach(() => {
    fake = fakeEmail();
    app = buildApp({
      config: testConfig({ limits: { lists: 3, itemsPerList: 3 } }),
      db: database.db,
      catalog: testCatalog,
      email: fake.sender,
      breachFetch: () => Promise.resolve(new Response("")),
      redis: testRedis(),
    });
  });

  afterEach(async () => {
    await app.close();
  });

  const post = (cookie: string, listIds: string[]) =>
    app.inject({
      method: "POST",
      url: "/api/import",
      headers: { ...sameOrigin, cookie },
      payload: { listIds, templateIds: [] },
    });
  const count = async (query: ReturnType<typeof sql>) =>
    Number((await database.db.execute<{ n: string }>(query)).rows[0]?.n);
  const guestStillThere = async (userId: string) => ({
    user: await count(
      sql`SELECT count(*) AS n FROM users WHERE id = ${userId}`,
    ),
    lists: await count(
      sql`SELECT count(*) AS n FROM lists WHERE workspace_id IN (SELECT id FROM workspaces WHERE user_id = ${userId})`,
    ),
    items: await count(
      sql`SELECT count(*) AS n FROM list_items WHERE workspace_id IN (SELECT id FROM workspaces WHERE user_id = ${userId})`,
    ),
    all: await count(sql`SELECT count(*) AS n FROM lists`),
  });

  it("ACC-4.5: an import that would pass the lists limit is refused with 409, copies nothing and keeps the guest; fewer lists then pass", async () => {
    const { cookie, guest } = await guestThenAccount(app, database.db, fake, {
      itemCounts: [1, 1],
    });
    for (const name of ["a", "b"]) {
      const made = await app.inject({
        method: "POST",
        url: "/api/lists",
        headers: { ...sameOrigin, cookie },
        payload: { id: randomUUID(), name },
      });
      expect(made.statusCode).toBe(201);
    }
    const before = await guestStillThere(guest.userId);

    const refused = await post(cookie, guest.listIds);

    expect(refused.statusCode).toBe(409);
    expect(refused.json()).toEqual({
      error: {
        code: "quota_exceeded",
        message:
          "Nothing was imported. Your account has 2 lists and the limit is 3. Untick some lists here, or delete some from your account first.",
      },
    });
    expect(await guestStillThere(guest.userId)).toEqual(before);
    expect(
      (
        await app.inject({
          method: "GET",
          url: "/api/import",
          headers: { cookie },
        })
      ).statusCode,
    ).toBe(200);

    const fewer = await post(cookie, [guest.listIds[0] ?? ""]);
    expect(fewer.statusCode).toBe(200);
    expect(fewer.json()).toEqual({ imported: 1 });
  });

  it("ACC-4.5: with one list in the account the message says '1 list'", async () => {
    const { cookie, guest } = await guestThenAccount(app, database.db, fake, {
      itemCounts: [0, 0, 0],
    });
    await app.inject({
      method: "POST",
      url: "/api/lists",
      headers: { ...sameOrigin, cookie },
      payload: { id: randomUUID(), name: "a" },
    });

    const refused = await post(cookie, guest.listIds);

    expect(refused.json()).toMatchObject({
      error: {
        message:
          "Nothing was imported. Your account has 1 list and the limit is 3. Untick some lists here, or delete some from your account first.",
      },
    });
  });

  it("LIM-1.8: a list over the items limit refuses the import with 409, copies nothing and keeps the guest; unticked it passes", async () => {
    const { cookie, guest } = await guestThenAccount(app, database.db, fake, {
      itemCounts: [2, 1],
    });
    // The limit was lowered after the guest filled this list.
    await database.db.execute(
      sql`INSERT INTO list_items (workspace_id, list_id, id, name)
          SELECT workspace_id, id, gen_random_uuid(), 'extra'
          FROM lists, generate_series(1, 2) WHERE id = ${guest.listIds[0] ?? ""}`,
    );
    const before = await guestStillThere(guest.userId);

    const refused = await post(cookie, guest.listIds);

    expect(refused.statusCode).toBe(409);
    expect(refused.json()).toEqual({
      error: {
        code: "quota_exceeded",
        message:
          "Nothing was imported. “Guest list 0” has more than 3 items, the limit for a list. Untick it here.",
      },
    });
    expect(await guestStillThere(guest.userId)).toEqual(before);

    const fewer = await post(cookie, [guest.listIds[1] ?? ""]);
    expect(fewer.statusCode).toBe(200);
  });
});

describe("POST /api/import templates and own products", () => {
  const database = useTestDatabase();

  let app: FastifyInstance;
  let fake: ReturnType<typeof fakeEmail>;

  const build = (limits: Partial<Limits> = {}, catalog = testCatalog) => {
    app = buildApp({
      config: testConfig({ limits }),
      db: database.db,
      catalog,
      email: fake.sender,
      breachFetch: () => Promise.resolve(new Response("")),
      redis: testRedis(),
    });
  };

  beforeEach(() => {
    fake = fakeEmail();
    build();
  });

  afterEach(async () => {
    await app.close();
  });

  const run = async (...queries: ReturnType<typeof sql>[]) => {
    for (const query of queries) await database.db.execute(query);
  };
  const rows = async <T extends Record<string, unknown>>(
    query: ReturnType<typeof sql>,
  ) => (await database.db.execute<T>(query)).rows;
  const post = (cookie: string, listIds: string[], templateIds: string[]) =>
    app.inject({
      method: "POST",
      url: "/api/import",
      headers: { ...sameOrigin, cookie },
      payload: { listIds, templateIds },
    });
  const workspaceOf = async (userId: string) =>
    (
      await rows<{ id: string }>(
        sql`SELECT id FROM workspaces WHERE user_id = ${userId}`,
      )
    )[0]?.id ?? "";

  // A guest (with `itemCounts` lists) and an account that has a workspace.
  async function setup(itemCounts: number[] = [0]) {
    const context = await guestThenAccount(app, database.db, fake, {
      itemCounts,
    });
    const accountId = (
      await rows<{ id: string }>(
        sql`SELECT id FROM users WHERE email = ${context.account.email}`,
      )
    )[0]?.id;
    await app.inject({
      method: "POST",
      url: "/api/lists",
      headers: { ...sameOrigin, cookie: context.cookie },
      payload: { id: randomUUID(), name: "Mine" },
    });
    return {
      ...context,
      guestWs: await workspaceOf(context.guest.userId),
      accountWs: await workspaceOf(accountId ?? ""),
    };
  }

  const template = (ws: string, id: string, name: string) =>
    sql`INSERT INTO templates (workspace_id, id, name, sort_by_category) VALUES (${ws}, ${id}, ${name}, false)`;
  const templateItem = (ws: string, templateId: string, name: string) =>
    sql`INSERT INTO template_items (workspace_id, id, template_id, name, quantity, price, note, category_id, unit_id)
      VALUES (${ws}, ${randomUUID()}, ${templateId}, ${name}, 2500, 199, 'a note', ${MILK}, ${LITRE})`;

  it("ACC-4.2, ACC-4.7, CAT-4.6: ticked templates are copied with their items and no saved order, unticked ones are deleted with the guest", async () => {
    const { cookie, guest, guestWs, accountWs } = await setup();
    const [t1, t2] = [randomUUID(), randomUUID()];
    const order = randomUUID();
    await run(
      sql`INSERT INTO category_orders (workspace_id, id, name) VALUES (${guestWs}, ${order}, 'Lidl')`,
      template(guestWs, t1, "Weekly"),
      template(guestWs, t2, "Left behind"),
      sql`UPDATE templates SET category_order_id = ${order} WHERE id = ${t1}`,
      templateItem(guestWs, t1, "Milky"),
      templateItem(guestWs, t2, "Gone"),
    );

    const response = await post(cookie, [], [t1]);

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ imported: 1 });
    expect(
      await rows(
        sql`SELECT t.name, t.sort_by_category AS sort, t.category_order_id AS ord, i.name AS item, i.quantity, i.price, i.note, i.category_id, i.unit_id
          FROM templates t JOIN template_items i ON i.workspace_id = t.workspace_id AND i.template_id = t.id
          WHERE t.workspace_id = ${accountWs}`,
      ),
    ).toEqual([
      {
        name: "Weekly",
        sort: false,
        ord: null,
        item: "Milky",
        quantity: 2500,
        price: 199,
        note: "a note",
        category_id: MILK,
        unit_id: LITRE,
      },
    ]);
    expect(
      await rows(sql`SELECT 1 FROM users WHERE id = ${guest.userId}`),
    ).toEqual([]);
    expect(await rows(sql`SELECT 1 FROM templates WHERE id = ${t2}`)).toEqual(
      [],
    );
  });

  it("ACC-4.2: an empty listIds imports the ticked templates alone and no list", async () => {
    const { cookie, guestWs, accountWs } = await setup([1]);
    const t = randomUUID();
    await run(template(guestWs, t, "Weekly"));

    const response = await post(cookie, [], [t]);

    expect(response.statusCode).toBe(200);
    expect(
      await rows(sql`SELECT name FROM lists WHERE workspace_id = ${accountWs}`),
    ).toEqual([{ name: "Mine" }]);
  });

  it("LST-7.1: an imported list keeps its note", async () => {
    const { cookie, guest, guestWs, accountWs } = await setup();
    await run(
      sql`UPDATE lists SET note = 'Aisle 3' WHERE workspace_id = ${guestWs}`,
    );

    const response = await post(cookie, guest.listIds, []);

    expect(response.statusCode).toBe(200);
    expect(
      await rows(
        sql`SELECT note FROM lists WHERE workspace_id = ${accountWs} AND name <> 'Mine'`,
      ),
    ).toEqual(guest.listIds.map(() => ({ note: "Aisle 3" })));
  });

  it("LST-8.1: a list and a template keep their currency in an account with another one", async () => {
    const { cookie, guest, guestWs, accountWs } = await setup();
    const id = randomUUID();
    await run(
      template(guestWs, id, "Weekly"),
      sql`UPDATE lists SET currency = 'USD' WHERE workspace_id = ${guestWs}`,
      sql`UPDATE templates SET currency = 'USD' WHERE workspace_id = ${guestWs}`,
    );

    const response = await post(cookie, guest.listIds, [id]);

    expect(response.statusCode).toBe(200);
    expect(
      await rows(sql`
        SELECT l.currency AS list, t.currency AS template
        FROM lists l JOIN templates t ON t.workspace_id = l.workspace_id
        WHERE l.workspace_id = ${accountWs} AND l.name <> 'Mine'`),
    ).toEqual(guest.listIds.map(() => ({ list: "USD", template: "USD" })));
  });

  it("ACC-4.2: an archived list stays archived, keeps its template's name, and has no saved order", async () => {
    const { cookie, guest, guestWs, accountWs } = await setup();
    const order = randomUUID();
    await run(
      sql`INSERT INTO category_orders (workspace_id, id, name) VALUES (${guestWs}, ${order}, 'Lidl')`,
      sql`UPDATE lists SET archived_at = '2026-02-01T10:00:00Z', template_name = 'Weekly', category_order_id = ${order} WHERE workspace_id = ${guestWs}`,
    );

    const response = await post(cookie, guest.listIds, []);

    expect(response.statusCode).toBe(200);
    expect(
      await rows(
        sql`SELECT archived_at::text AS archived, template_name AS tpl, category_order_id AS ord FROM lists WHERE workspace_id = ${accountWs} AND name = 'Guest list 0'`,
      ),
    ).toEqual([
      {
        archived: expect.stringContaining("2026-02-01") as string,
        tpl: "Weekly",
        ord: null,
      },
    ]);
  });

  it("ACC-4.2: a template whose name the account has gets ' 2', or the next free number", async () => {
    const { cookie, guestWs, accountWs } = await setup();
    const [a, b] = [randomUUID(), randomUUID()];
    await run(
      template(guestWs, a, "Weekly"),
      template(guestWs, b, "Party"),
      template(accountWs, randomUUID(), "weekly"),
      template(accountWs, randomUUID(), "Party"),
      template(accountWs, randomUUID(), "Party 2"),
    );

    const response = await post(cookie, [], [a, b]);

    expect(response.statusCode).toBe(200);
    expect(
      (
        await rows<{ name: string }>(
          sql`SELECT name FROM templates WHERE workspace_id = ${accountWs}`,
        )
      )
        .map((r) => r.name)
        .sort(),
    ).toEqual(["Party", "Party 2", "Party 3", "Weekly 2", "weekly"].sort());
  });

  it("ACC-4.11: own products the account lacks are copied with category and unit matched; on a clash the account's stays", async () => {
    const { cookie, guestWs, accountWs } = await setup();
    await run(
      sql`INSERT INTO products (workspace_id, id, name, category_id, unit_id, price) VALUES
        (${guestWs}, ${randomUUID()}, 'Oat drink', ${MILK}, ${LITRE}, 250)`,
      sql`UPDATE products SET price = 999, name = 'SALT' WHERE workspace_id = ${guestWs} AND name = 'Salt'`,
      sql`UPDATE products SET price = 100 WHERE workspace_id = ${accountWs} AND name = 'Salt'`,
    );

    const response = await post(cookie, [], []);

    expect(response.statusCode).toBe(200);
    expect(
      await rows(
        sql`SELECT name, category_id, unit_id, price FROM products WHERE workspace_id = ${accountWs} AND lower(name) IN ('oat drink', 'salt') ORDER BY name`,
      ),
    ).toEqual([
      { name: "Oat drink", category_id: MILK, unit_id: LITRE, price: 250 },
      { name: "Salt", category_id: null, unit_id: null, price: 100 },
    ]);
  });

  it("ACC-4.11: a guest's untouched seed products are not copied", async () => {
    const { cookie, guest, accountWs } = await setup();
    await run(
      sql`UPDATE products SET name = 'Gone' WHERE workspace_id = ${accountWs} AND name = 'Salt'`,
    );

    await post(cookie, guest.listIds, []);

    expect(
      await rows(
        sql`SELECT name FROM products WHERE workspace_id = ${accountWs} AND lower(name) = 'salt'`,
      ),
    ).toEqual([]);
  });

  // Both workspaces start in English; the guest's then goes to Ukrainian, the
  // one language with another name for the unit.
  async function setupInTwoLanguages() {
    await app.close();
    build({}, testSeed);
    const context = await setup([1]);
    const changed = await app.inject({
      method: "POST",
      url: "/api/catalog/starting-language",
      headers: { ...sameOrigin, cookie: context.guest.cookie },
      payload: { language: "uk" },
    });
    expect(changed.json()).toEqual({ changed: 5 });
    return context;
  }

  it("ACC-4.12: starting categories and units match in different languages", async () => {
    const { cookie, guest, guestWs, accountWs } = await setupInTwoLanguages();
    await run(
      sql`UPDATE list_items SET category_id = ${MILK}, unit_id = ${LITRE} WHERE workspace_id = ${guestWs}`,
    );

    const response = await post(cookie, guest.listIds, []);

    expect(response.statusCode).toBe(200);
    expect(
      await rows(
        sql`SELECT category_id, unit_id, unit_label FROM list_items WHERE workspace_id = ${accountWs}`,
      ),
    ).toEqual([{ category_id: MILK, unit_id: LITRE, unit_label: null }]);
  });

  it("ACC-4.12: a renamed category or unit does not match its counterpart, and the unit leaves the guest's name for it", async () => {
    const { cookie, guest, guestWs, accountWs } = await setupInTwoLanguages();
    await run(
      sql`UPDATE list_items SET category_id = ${MILK}, unit_id = ${LITRE} WHERE workspace_id = ${guestWs}`,
      sql`UPDATE categories SET name = 'Drinks' WHERE workspace_id = ${accountWs} AND id = ${MILK}`,
      sql`UPDATE units SET name = 'litre' WHERE workspace_id = ${accountWs}`,
    );

    await post(cookie, guest.listIds, []);

    expect(
      await rows(
        sql`SELECT category_id, unit_id, unit_label FROM list_items WHERE workspace_id = ${accountWs}`,
      ),
    ).toEqual([{ category_id: null, unit_id: null, unit_label: "л" }]);
  });

  it("ACC-4.12: a starting product the account has in another language is not copied when the guest changed its price; the guest's own product with the name of one is", async () => {
    const { cookie, guestWs, accountWs } = await setupInTwoLanguages();
    await run(
      sql`UPDATE products SET price = 999, updated_at = now() WHERE workspace_id = ${guestWs} AND name = 'Сіль'`,
      sql`INSERT INTO products (workspace_id, id, name) VALUES (${guestWs}, ${randomUUID()}, 'Mleko owsiane')`,
    );
    const summary = await app.inject({
      method: "GET",
      url: "/api/import",
      headers: { cookie },
    });
    expect(summary.json()).toMatchObject({ ownProductCount: 1 });

    await post(cookie, [], []);

    expect(
      (
        await rows<{ name: string }>(
          sql`SELECT name FROM products WHERE workspace_id = ${accountWs} ORDER BY name`,
        )
      ).map((p) => p.name),
    ).toEqual(["Mleko owsiane", "Oat milk", "Salt"]);
  });

  it("ACC-4.5: over the products limit nothing is imported, lists and templates neither, and the guest stays; fewer products then pass", async () => {
    await app.close();
    build({ products: 3 });
    const { cookie, guest, guestWs, accountWs } = await setup();
    const t = randomUUID();
    await run(
      template(guestWs, t, "Weekly"),
      sql`INSERT INTO products (workspace_id, id, name) VALUES (${guestWs}, ${randomUUID()}, 'One'), (${guestWs}, ${randomUUID()}, 'Two')`,
    );

    const refused = await post(cookie, guest.listIds, [t]);

    expect(refused.statusCode).toBe(409);
    expect(refused.json()).toMatchObject({
      error: { code: "quota_exceeded", message: someText },
    });
    expect(
      await rows(sql`SELECT 1 FROM users WHERE id = ${guest.userId}`),
    ).toHaveLength(1);
    expect(
      await rows(sql`SELECT 1 FROM lists WHERE workspace_id = ${accountWs}`),
    ).toHaveLength(1);
    expect(
      await rows(
        sql`SELECT 1 FROM templates WHERE workspace_id = ${accountWs}`,
      ),
    ).toEqual([]);

    await run(sql`DELETE FROM products WHERE name = 'Two'`);
    expect((await post(cookie, guest.listIds, [t])).statusCode).toBe(200);
  });

  it("ACC-4.5: over the templates limit nothing is imported", async () => {
    await app.close();
    build({ templates: 1 });
    const { cookie, guest, guestWs } = await setup();
    const [a, b] = [randomUUID(), randomUUID()];
    await run(template(guestWs, a, "A"), template(guestWs, b, "B"));

    const refused = await post(cookie, [], [a, b]);

    expect(refused.statusCode).toBe(409);
    expect(refused.json()).toMatchObject({ error: { code: "quota_exceeded" } });
    expect(
      await rows(sql`SELECT 1 FROM users WHERE id = ${guest.userId}`),
    ).toHaveLength(1);
    expect((await post(cookie, [], [a])).statusCode).toBe(200);
  });

  it("LIM-1.2: a template over the items limit refuses the import with 409 and keeps the guest", async () => {
    await app.close();
    build({ itemsPerList: 1 });
    const { cookie, guest, guestWs } = await setup();
    const t = randomUUID();
    await run(
      template(guestWs, t, "Big"),
      templateItem(guestWs, t, "a"),
      templateItem(guestWs, t, "b"),
    );

    const refused = await post(cookie, [], [t]);

    expect(refused.statusCode).toBe(409);
    expect(refused.json()).toMatchObject({ error: { code: "quota_exceeded" } });
    expect(
      await rows(sql`SELECT 1 FROM users WHERE id = ${guest.userId}`),
    ).toHaveLength(1);
  });

  it("POST /api/import refuses another guest's template with 400", async () => {
    const { cookie } = await setup();

    const response = await post(cookie, [], [randomUUID()]);

    expect(response.statusCode).toBe(400);
  });

  it("ACC-4.4: a guest with one list and one template and no own product is asked what to import", async () => {
    const { cookie, guestWs } = await setup([0]);
    await run(template(guestWs, randomUUID(), "Weekly"));

    const response = await app.inject({
      method: "GET",
      url: "/api/import",
      headers: { ...sameOrigin, cookie },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      lists: [expect.anything()],
      templates: [expect.anything()],
      ownProductCount: 0,
    });
  });

  // 1001 is one more than the import's 1000-row chunk (import/repository.ts); the result is the requirement's, so a chunk change must move this number.
  it("ACC-4.2: a template of 1001 items is copied whole", async () => {
    await app.close();
    build({ itemsPerList: 2000 });
    const { cookie, guestWs, accountWs } = await setup();
    const t = randomUUID();
    await run(
      template(guestWs, t, "Big"),
      sql`INSERT INTO template_items (workspace_id, id, template_id, name)
        SELECT ${guestWs}, gen_random_uuid(), ${t}, 'Item ' || n FROM generate_series(1, 1001) n`,
    );

    const response = await post(cookie, [], [t]);

    expect(response.statusCode).toBe(200);
    expect(
      await rows(
        sql`SELECT count(*)::int AS n FROM template_items WHERE workspace_id = ${accountWs}`,
      ),
    ).toEqual([{ n: 1001 }]);
  });

  // 1001 is one more than the import's 1000-row chunk (import/repository.ts); the result is the requirement's, so a chunk change must move this number.
  it("ACC-4.11: 1001 own products are copied whole", async () => {
    await app.close();
    build({ products: 3000 });
    const { cookie, guestWs, accountWs } = await setup();
    await run(
      sql`INSERT INTO products (workspace_id, id, name)
        SELECT ${guestWs}, gen_random_uuid(), 'Own ' || n FROM generate_series(1, 1001) n`,
    );

    const response = await post(cookie, [], []);

    expect(response.statusCode).toBe(200);
    expect(
      await rows(
        sql`SELECT count(*)::int AS n FROM products WHERE workspace_id = ${accountWs} AND name LIKE 'Own %'`,
      ),
    ).toEqual([{ n: 1001 }]);
  });
});
