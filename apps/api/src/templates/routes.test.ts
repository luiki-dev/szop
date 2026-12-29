// What is tested: the routes of the templates (routes.ts) through the real app:
// creating from scratch or from a list, the unique name, the quotas, the items,
// the lists and the deletes; and what deleting a category or a unit does to a
// template's items.
//
// Cases:
// - templates, create and read:
//   - TPL-1.1: creates a template, repeats idempotently, keeps the first name
//   - TPL-1.1: without a session is 401, a bad body is 400 [Bad request]
//   - TPL-1.2, LST-6.1: from a list, copies the items unchecked in order with
//     the sort and the order, and a change to one leaves the other
//   - LST-3.4: from an archived list passes
//   - TPL-1.2: from a foreign or missing list is 404 and creates nothing
//   - TPL-1.4: a foreign template is 404 on every address
//   - LST-7.3: an item's note sent with an old noteBase is 409 note_changed
// - TPL-1.5: the name:
//   - "weekly" beside "Weekly" is 409 name_taken, on create and rename; a
//     rename to its own name in another case passes; a list may share the name
//   - the same name in another workspace passes
//   - TPL-1.1: a repeated ID refused by the name's index answers 200
//   - a taken name is 409 also when another user has the ID
// - the quotas:
//   - LIM-1.3: the 101st template is refused with the message, and leaves none
//   - LIM-1.3: the limit is per workspace and a retried ID checks nothing
//   - LIM-1.2: the 501st item of a template is refused, one and in a batch
// - TPL-2.1: the items:
//   - adds, adds several, edits and removes; a retried ID keeps the first
//   - a foreign category or unit, or a foreign template's ID, is 404 and a
//     batch stores nothing
//   - #547: a PATCH says which is gone: unit_not_found, category_not_found,
//     else not_found
//   - a bad item or batch is 400; a checkedAt is not part of it
//   - a sent unit replaces the label
// - TPL-1.3, TPL-3.3: the list by name with counts, one and several deletes
// - PATCH sets the sort and the order; an unknown order is 404
// - LST-8.2: PATCH sets the currency and no price; an unknown one is 400
// - CAT-3.3: a deleted category leaves template items uncategorized, and the
//   usage counts them; a deleted unit leaves them without a unit

import { randomUUID } from "node:crypto";
import {
  type ListItem,
  templatesResponseSchema,
  templateWithItemsSchema,
  uuidv7,
} from "@szop/shared";
import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../app.ts";
import { sameOrigin, signIn } from "../test/auth.ts";
import { testCatalog } from "../test/catalog.ts";
import { testConfig } from "../test/config.ts";
import { refuseNames, useTestDatabase } from "../test/database.ts";
import { testRedis } from "../test/redis.ts";
import { type Guest, twoWorkspaces } from "../test/workspaces.ts";

const [dairy] = testCatalog.categories;
const [litre] = testCatalog.units;
const dairyId = dairy?.id ?? "";
const litreId = litre?.id ?? "";

describe("the templates routes", () => {
  const database = useTestDatabase();
  let app: FastifyInstance;
  let one: Guest;
  let two: Guest;

  const build = (limits: { templates?: number; itemsPerList?: number } = {}) =>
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
  const create = (guest: Guest, payload: object) =>
    guest.inject({ method: "POST", url: "/api/templates", payload });
  const makeTemplate = async (guest: Guest, name = "Weekly") => {
    const id = randomUUID();
    const response = await create(guest, { id, name });
    expect(response.statusCode).toBe(201);
    return id;
  };
  const read = async (guest: Guest, id: string) => {
    const response = await guest.inject({
      method: "GET",
      url: `/api/templates/${id}`,
    });
    expect(response.statusCode).toBe(200);
    return templateWithItemsSchema.parse(response.json());
  };
  const patch = (guest: Guest, id: string, payload: object) =>
    guest.inject({ method: "PATCH", url: `/api/templates/${id}`, payload });
  const addItem = (guest: Guest, templateId: string, payload: object) =>
    guest.inject({
      method: "POST",
      url: `/api/templates/${templateId}/items`,
      payload: { id: uuidv7(), ...payload },
    });
  const addBatch = (guest: Guest, templateId: string, items: object[]) =>
    guest.inject({
      method: "POST",
      url: `/api/templates/${templateId}/items/batch`,
      payload: { items },
    });
  const makeList = async (guest: Guest, payload: object = {}) => {
    const id = randomUUID();
    const response = await guest.inject({
      method: "POST",
      url: "/api/lists",
      payload: { id, name: "Weekly", ...payload },
    });
    expect(response.statusCode).toBe(201);
    return id;
  };
  const addListItem = async (
    guest: Guest,
    listId: string,
    payload: object,
  ): Promise<ListItem> => {
    const response = await guest.inject({
      method: "POST",
      url: `/api/lists/${listId}/items`,
      payload: { id: uuidv7(), ...payload },
    });
    expect(response.statusCode).toBe(201);
    return response.json<ListItem>();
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
  // `n` more templates or template items straight into the table, the way the
  // quota tests fill a workspace.
  const fillTemplates = (guest: Guest, n: number) =>
    database.db.execute(
      sql`INSERT INTO templates (workspace_id, id, name) SELECT ${guest.context.workspaceId}, gen_random_uuid(), 'f' || g FROM generate_series(1, ${n}) g`,
    );
  const fillItems = (guest: Guest, templateId: string, n: number) =>
    database.db.execute(
      sql`INSERT INTO template_items (workspace_id, id, template_id, name) SELECT ${guest.context.workspaceId}, gen_random_uuid(), ${templateId}, 'i' || g FROM generate_series(1, ${n}) g`,
    );

  describe("create and read", () => {
    it("TPL-1.1: creates a template, repeats idempotently, keeps the first name", async () => {
      const id = randomUUID();
      const first = await create(one, { id, name: "Weekly" });
      expect(first.statusCode).toBe(201);
      expect(first.json()).toEqual({
        id,
        name: "Weekly",
        sortByCategory: true,
        categoryOrderId: null,
        currency: "EUR",
        itemCount: 0,
        createdAt: expect.any(String) as string,
      });

      const again = await create(one, { id, name: "Other" });
      expect(again.statusCode).toBe(200);
      expect(again.json()).toEqual(first.json());
      expect(await count("templates")).toBe(1);
      expect(await read(one, id)).toMatchObject({
        name: "Weekly",
        items: [],
        categoryOrder: null,
      });
    });

    it("TPL-1.1: without a session is 401, a bad body is 400", async () => {
      const anonymous = await app.inject({
        method: "POST",
        url: "/api/templates",
        headers: sameOrigin,
        payload: { id: randomUUID(), name: "X" },
      });
      expect(anonymous.statusCode).toBe(401);
      for (const payload of [
        { name: "X" },
        { id: "x", name: "X" },
        { id: randomUUID(), name: "   " },
        { id: randomUUID(), name: "a".repeat(101) },
        { id: randomUUID(), name: "X", sourceListId: "x" },
      ]) {
        const response = await create(one, payload);
        expect(response.statusCode).toBe(400);
        expect(response.json()).toMatchObject({
          error: { code: "invalid_input" },
        });
      }
      expect(await count("templates")).toBe(0);
    });

    it("TPL-1.2, LST-6.1: from a list, copies the items unchecked in order with the sort and the order, and a change to one leaves the other", async () => {
      const orderId = await newOrder(one);
      const listId = await makeList(one);
      const milk = await addListItem(one, listId, {
        name: "Milk",
        quantity: 2000,
        unitId: litre?.id,
        price: 199,
        categoryId: dairy?.id,
        note: "Fresh",
        checkedAt: new Date().toISOString(),
      });
      await addListItem(one, listId, { name: "Bread", unitLabel: "loaf" });
      await one.inject({
        method: "PATCH",
        url: `/api/lists/${listId}`,
        payload: { sortByCategory: false, categoryOrderId: orderId },
      });

      const id = randomUUID();
      const response = await create(one, {
        id,
        name: "Party",
        sourceListId: listId,
      });
      expect(response.statusCode).toBe(201);
      expect(response.json()).toMatchObject({
        sortByCategory: false,
        categoryOrderId: orderId,
        itemCount: 2,
      });
      const template = await read(one, id);
      expect(template.items).toMatchObject([
        {
          name: "Milk",
          quantity: 2000,
          unitId: litre?.id,
          unitLabel: null,
          price: 199,
          categoryId: dairy?.id,
          note: "Fresh",
        },
        {
          name: "Bread",
          quantity: null,
          unitId: null,
          unitLabel: "loaf",
          price: null,
          categoryId: null,
          note: null,
        },
      ]);
      expect(template.items.every((item) => !("checkedAt" in item))).toBe(true);
      expect(template.items.some((item) => item.id === milk.id)).toBe(false);

      // TPL-3.2: a change to the list leaves the template, and the reverse.
      await one.inject({
        method: "PATCH",
        url: `/api/lists/${listId}/items/${milk.id}`,
        payload: { name: "Oat milk" },
      });
      await addItem(one, id, { name: "Eggs" });
      expect((await read(one, id)).items.map((i) => i.name)).toEqual([
        "Milk",
        "Bread",
        "Eggs",
      ]);
      const listItems = (
        await one.inject({ method: "GET", url: `/api/lists/${listId}` })
      ).json<{ items: { name: string }[] }>().items;
      expect(listItems.map((i) => i.name)).toEqual(["Oat milk", "Bread"]);
    });

    it("LST-3.4: from an archived list passes", async () => {
      const listId = await makeList(one);
      await addListItem(one, listId, { name: "Milk" });
      await one.inject({
        method: "PATCH",
        url: `/api/lists/${listId}`,
        payload: { archived: true },
      });

      const id = randomUUID();
      const response = await create(one, {
        id,
        name: "Saved",
        sourceListId: listId,
      });
      expect(response.statusCode).toBe(201);
      expect((await read(one, id)).items.map((i) => i.name)).toEqual(["Milk"]);
    });

    it("TPL-1.2: from a foreign or missing list is 404 and creates nothing", async () => {
      const theirs = await makeList(two);
      for (const sourceListId of [theirs, randomUUID()]) {
        const response = await create(one, {
          id: randomUUID(),
          name: "X",
          sourceListId,
        });
        expect(response.statusCode).toBe(404);
      }
      expect(await count("templates")).toBe(0);
    });

    it("TPL-1.4: a foreign template is 404 on every address", async () => {
      const theirs = await makeTemplate(two);
      const itemId = uuidv7();
      await addItem(two, theirs, { id: itemId, name: "Milk" });
      const urls: [string, string, object?][] = [
        ["GET", `/api/templates/${theirs}`],
        ["PATCH", `/api/templates/${theirs}`, { name: "Mine" }],
        ["DELETE", `/api/templates/${theirs}`],
        ["POST", `/api/templates/${theirs}/items`, { id: uuidv7(), name: "X" }],
        [
          "POST",
          `/api/templates/${theirs}/items/batch`,
          { items: [{ id: uuidv7(), name: "X" }] },
        ],
        ["PATCH", `/api/templates/${theirs}/items/${itemId}`, { name: "X" }],
        ["DELETE", `/api/templates/${theirs}/items/${itemId}`],
        ["GET", `/api/templates/${randomUUID()}`],
        ["GET", "/api/templates/not-a-uuid"],
      ];
      for (const [method, url, payload] of urls) {
        const response =
          method === "DELETE"
            ? await remove(one, url)
            : await one.inject({
                method: method as "GET",
                url,
                ...(payload ? { payload } : {}),
              });
        expect([method, url, response.statusCode]).toEqual([method, url, 404]);
      }
      expect((await read(two, theirs)).items).toHaveLength(1);
    });

    it("TPL-1.3: lists by name with the item counts; no cookie and no workspace give none", async () => {
      const zebra = await makeTemplate(one, "zebra");
      const apple = await makeTemplate(one, "Apple");
      await addItem(one, zebra, { name: "A" });
      await addItem(one, zebra, { name: "B" });
      await makeTemplate(two, "Other");

      const response = await one.inject({
        method: "GET",
        url: "/api/templates",
      });
      expect(response.statusCode).toBe(200);
      const { templates } = templatesResponseSchema.parse(response.json());
      expect(templates.map((t) => [t.id, t.name, t.itemCount])).toEqual([
        [apple, "Apple", 0],
        [zebra, "zebra", 2],
      ]);

      const visitor = await app.inject({
        method: "GET",
        url: "/api/templates",
      });
      expect(visitor.statusCode).toBe(200);
      expect(visitor.json()).toEqual({ templates: [] });
      const fresh = await signIn(app);
      const none = await app.inject({
        method: "GET",
        url: "/api/templates",
        headers: { cookie: fresh },
      });
      expect(none.json()).toEqual({ templates: [] });
      expect(await count("workspaces")).toBe(2);
    });
  });

  describe("the name", () => {
    it("TPL-1.1: a repeated ID that the database refuses by the name's index answers 200 with the stored template", async () => {
      const id = await makeTemplate(one);
      await refuseNames(database.db, "templates");

      const again = await create(one, { id, name: "Weekly" });

      expect(again.statusCode).toBe(200);
      expect(again.json()).toMatchObject({ id, name: "Weekly", itemCount: 0 });
    });

    it("TPL-1.5: a taken name is 409 name_taken also when another user has a template with the ID", async () => {
      const id = await makeTemplate(two, "Theirs");
      await makeTemplate(one);

      const response = await create(one, { id, name: "Weekly" });

      expect(response.statusCode).toBe(409);
      expect(response.json()).toMatchObject({ error: { code: "name_taken" } });
    });

    it("TPL-1.5: 'weekly' beside 'Weekly' is 409 name_taken on create and rename; its own name in another case passes; a list may share it", async () => {
      const id = await makeTemplate(one, "Weekly");
      const other = await makeTemplate(one, "Party");

      const created = await create(one, { id: randomUUID(), name: "weekly" });
      expect(created.statusCode).toBe(409);
      expect(created.json()).toEqual({
        error: {
          code: "name_taken",
          message: "A template with this name already exists.",
        },
      });
      const renamed = await patch(one, other, { name: "WEEKLY" });
      expect(renamed.statusCode).toBe(409);
      expect(renamed.json()).toMatchObject({ error: { code: "name_taken" } });
      expect(await count("templates")).toBe(2);

      const own = await patch(one, id, { name: "weekly" });
      expect(own.statusCode).toBe(200);
      expect(own.json()).toMatchObject({ name: "weekly" });

      // A list named like a template is fine (the lists made no template).
      await makeList(one, { name: "Party" });
      expect(await count("lists")).toBe(1);
    });

    it("TPL-1.5: the same name in another workspace passes", async () => {
      await makeTemplate(one, "Weekly");
      expect(
        (await create(two, { id: randomUUID(), name: "weekly" })).statusCode,
      ).toBe(201);
    });

    it("a repeated ID with a name another template has answers the stored one", async () => {
      const id = await makeTemplate(one, "Weekly");
      await makeTemplate(one, "Party");
      const again = await create(one, { id, name: "party" });
      expect(again.statusCode).toBe(200);
      expect(again.json()).toMatchObject({ id, name: "Weekly" });
    });
  });

  describe("the quotas", () => {
    it("LIM-1.3: the 101st template is refused with the message, and leaves none", async () => {
      await fillTemplates(one, 99);
      expect(
        (await create(one, { id: randomUUID(), name: "Number 100" }))
          .statusCode,
      ).toBe(201);
      const id = randomUUID();
      const over = await create(one, { id, name: "Number 101" });
      expect(over.statusCode).toBe(409);
      expect(over.json()).toEqual({
        error: {
          code: "quota_exceeded",
          message:
            "You've reached the limit of 100 templates. Delete some to make room.",
        },
      });
      expect(await count("templates")).toBe(100);
      // Another workspace is not counted.
      expect(
        (await create(two, { id: randomUUID(), name: "Mine" })).statusCode,
      ).toBe(201);
    });

    it("LIM-1.3: a repeated ID at the limit checks nothing, a copy over it leaves no template or items", async () => {
      const small = build({ templates: 2 });
      try {
        const [a] = await twoWorkspaces(small, database.db, testCatalog);
        const first = await makeTemplate(a, "One");
        await makeTemplate(a, "Two");
        expect((await create(a, { id: first, name: "One" })).statusCode).toBe(
          200,
        );

        const listId = await makeList(a);
        await addListItem(a, listId, { name: "Milk" });
        const over = await create(a, {
          id: randomUUID(),
          name: "Three",
          sourceListId: listId,
        });
        expect(over.statusCode).toBe(409);
        expect(await count("templates")).toBe(2);
        expect(await count("template_items")).toBe(0);
      } finally {
        await small.close();
      }
    });

    it("LIM-1.2: the 501st item of a template is refused, one and in a batch", async () => {
      const id = await makeTemplate(one);
      await fillItems(one, id, 499);
      expect((await addItem(one, id, { name: "Number 500" })).statusCode).toBe(
        201,
      );

      const over = await addItem(one, id, { name: "Number 501" });
      expect(over.statusCode).toBe(409);
      expect(over.json()).toMatchObject({ error: { code: "quota_exceeded" } });
      const batch = await addBatch(one, id, [{ id: uuidv7(), name: "Batch" }]);
      expect(batch.statusCode).toBe(409);
      expect(batch.json()).toMatchObject({ error: { code: "quota_exceeded" } });
      expect(await count("template_items")).toBe(500);

      // A retried item at the limit is not refused, and a removal makes room.
      const kept = uuidv7();
      await database.db.execute(
        sql`DELETE FROM template_items WHERE id = (SELECT id FROM template_items LIMIT 1)`,
      );
      expect(
        (await addItem(one, id, { id: kept, name: "Last" })).statusCode,
      ).toBe(201);
      expect(
        (await addItem(one, id, { id: kept, name: "Last" })).statusCode,
      ).toBe(200);
    });
  });

  describe("the items", () => {
    it("TPL-2.1: adds, adds several, edits and removes; a retried ID keeps the first", async () => {
      const id = await makeTemplate(one);
      const itemId = uuidv7();
      const added = await addItem(one, id, {
        id: itemId,
        name: "Milk",
        quantity: 2000,
        unitId: litre?.id,
        price: 150,
        categoryId: dairy?.id,
        note: "Fresh",
      });
      expect(added.statusCode).toBe(201);
      expect(added.json()).toEqual({
        id: itemId,
        name: "Milk",
        quantity: 2000,
        unitId: litre?.id,
        unitLabel: null,
        price: 150,
        categoryId: dairy?.id,
        note: "Fresh",
      });
      const again = await addItem(one, id, { id: itemId, name: "Other" });
      expect(again.statusCode).toBe(200);
      expect(again.json()).toMatchObject({ name: "Milk" });

      const batch = [
        { id: uuidv7(2_000), name: "Bread" },
        { id: uuidv7(1_000), name: "Eggs", unitLabel: "dozen" },
      ];
      const several = await addBatch(one, id, batch);
      expect(several.statusCode).toBe(201);
      expect(
        several.json<{ items: { name: string }[] }>().items.map((i) => i.name),
      ).toEqual(["Bread", "Eggs"]);
      // By ID, which is by time: the batch's old IDs come before the new one.
      expect((await read(one, id)).items.map((i) => i.name)).toEqual([
        "Eggs",
        "Bread",
        "Milk",
      ]);
      expect((await addBatch(one, id, batch)).statusCode).toBe(201);
      expect(await count("template_items")).toBe(3);

      const edited = await one.inject({
        method: "PATCH",
        url: `/api/templates/${id}/items/${itemId}`,
        payload: { name: "Oat milk", quantity: null, note: null },
      });
      expect(edited.statusCode).toBe(200);
      expect(edited.json()).toMatchObject({
        name: "Oat milk",
        quantity: null,
        note: null,
        price: 150,
      });
      // LST-7.3: an item's noteBase is compared here too.
      const note = (noteBase: string | null) =>
        one.inject({
          method: "PATCH",
          url: `/api/templates/${id}/items/${itemId}`,
          payload: { note: "Ripe", noteBase, quantity: 3000 },
        });
      const refused = await note("Fresh");
      expect(refused.statusCode).toBe(409);
      expect(refused.json()).toMatchObject({
        error: { code: "note_changed" },
      });
      expect(
        (await read(one, id)).items.find((i) => i.id === itemId),
      ).toMatchObject({ note: null, quantity: null });
      const saved = await note(null);
      expect(saved.json()).toMatchObject({ note: "Ripe", quantity: 3000 });
      // A unit sent replaces the label.
      const eggs = batch[1]?.id;
      const unit = await one.inject({
        method: "PATCH",
        url: `/api/templates/${id}/items/${eggs ?? ""}`,
        payload: { unitId: litre?.id },
      });
      expect(unit.json()).toMatchObject({ unitId: litre?.id, unitLabel: null });

      const removed = await remove(one, `/api/templates/${id}/items/${itemId}`);
      expect(removed.statusCode).toBe(204);
      expect(
        (await remove(one, `/api/templates/${id}/items/${itemId}`)).statusCode,
      ).toBe(404);
      expect((await note("Ripe")).statusCode).toBe(404);
      expect((await read(one, id)).items).toHaveLength(2);
    });

    it("a foreign category or unit is 404, and a batch with one stores nothing", async () => {
      const id = await makeTemplate(one);
      const foreign = randomUUID();
      expect(
        (await addItem(one, id, { name: "X", categoryId: foreign })).statusCode,
      ).toBe(404);
      expect(
        (await addItem(one, id, { name: "X", unitId: foreign })).statusCode,
      ).toBe(404);
      const batch = await addBatch(one, id, [
        { id: uuidv7(), name: "Fine" },
        { id: uuidv7(), name: "Bad", categoryId: foreign },
      ]);
      expect(batch.statusCode).toBe(404);
      const itemId = uuidv7();
      await addItem(one, id, { id: itemId, name: "Ok" });
      for (const [payload, code] of [
        [{ categoryId: foreign }, "category_not_found"],
        [{ unitId: foreign }, "unit_not_found"],
      ] as const) {
        const patched = await one.inject({
          method: "PATCH",
          url: `/api/templates/${id}/items/${itemId}`,
          payload,
        });
        expect(patched.statusCode).toBe(404);
        expect(patched.json()).toMatchObject({ error: { code } });
      }
      expect(await count("template_items")).toBe(1);
    });

    it("#547: a PATCH says which is gone: the unit, the category or the item", async () => {
      const id = await makeTemplate(one);
      const itemId = uuidv7();
      await addItem(one, id, { id: itemId, name: "Eggs" });
      expect(
        (await remove(one, `/api/catalog/units/${litreId}`)).statusCode,
      ).toBe(204);
      expect(
        (await remove(one, `/api/catalog/categories/${dairyId}`)).statusCode,
      ).toBe(204);

      for (const [item, payload, code] of [
        [itemId, { unitId: litreId }, "unit_not_found"],
        [itemId, { categoryId: dairyId }, "category_not_found"],
        [uuidv7(), { name: "X" }, "not_found"],
      ] as const) {
        const response = await one.inject({
          method: "PATCH",
          url: `/api/templates/${id}/items/${item}`,
          payload,
        });
        expect(response.statusCode).toBe(404);
        expect(response.json()).toEqual({
          error: { code, message: "Not found" },
        });
      }
    });

    it("a batch that repeats an ID of another template is 404 and stores nothing", async () => {
      const mine = await makeTemplate(one, "Mine");
      const other = await makeTemplate(one, "Other");
      const itemId = uuidv7();
      await addItem(one, other, { id: itemId, name: "There" });
      const response = await addBatch(one, mine, [
        { id: uuidv7(), name: "New" },
        { id: itemId, name: "There" },
      ]);
      expect(response.statusCode).toBe(404);
      expect(await count("template_items")).toBe(1);
    });

    it("a bad item or batch is 400, and an item takes no check", async () => {
      const id = await makeTemplate(one);
      const dup = uuidv7();
      for (const payload of [
        { items: [] },
        {
          items: [
            { id: dup, name: "A" },
            { id: dup, name: "B" },
          ],
        },
        { items: [{ id: uuidv7(), name: "  " }] },
      ]) {
        const response = await one.inject({
          method: "POST",
          url: `/api/templates/${id}/items/batch`,
          payload,
        });
        expect(response.statusCode).toBe(400);
      }
      expect((await addItem(one, id, { name: "" })).statusCode).toBe(400);
      const added = await addItem(one, id, {
        name: "Milk",
        checkedAt: new Date().toISOString(),
      });
      expect(added.statusCode).toBe(201);
      expect(added.json()).not.toHaveProperty("checkedAt");
      const empty = await one.inject({
        method: "PATCH",
        url: `/api/templates/${id}/items/${added.json<{ id: string }>().id}`,
        payload: {},
      });
      expect(empty.statusCode).toBe(400);
    });

    it("the item routes are 401 without a session", async () => {
      const id = await makeTemplate(one);
      for (const [method, url] of [
        ["POST", `/api/templates/${id}/items`],
        ["POST", `/api/templates/${id}/items/batch`],
        ["PATCH", `/api/templates/${id}/items/${uuidv7()}`],
        ["DELETE", `/api/templates/${id}/items/${uuidv7()}`],
      ] as const) {
        const response = await app.inject({
          method,
          url,
          headers:
            method === "DELETE"
              ? { origin: sameOrigin.origin, "sec-fetch-site": "same-origin" }
              : sameOrigin,
          ...(method === "DELETE"
            ? {}
            : {
                payload: {
                  id: uuidv7(),
                  name: "x",
                  items: [{ id: uuidv7(), name: "x" }],
                },
              }),
        });
        expect([url, response.statusCode]).toEqual([url, 401]);
      }
    });
  });

  describe("change and delete", () => {
    it("PATCH sets the sort and the order; null clears it; an unknown order is 404", async () => {
      const id = await makeTemplate(one);
      const orderId = await newOrder(one);
      const set = await patch(one, id, {
        sortByCategory: false,
        categoryOrderId: orderId,
      });
      expect(set.json()).toMatchObject({
        sortByCategory: false,
        categoryOrderId: orderId,
      });
      expect(
        (await patch(one, id, { categoryOrderId: null })).json(),
      ).toMatchObject({ categoryOrderId: null });
      expect(
        (await patch(one, id, { categoryOrderId: randomUUID() })).statusCode,
      ).toBe(404);
      expect(
        (await patch(one, id, { categoryOrderId: await newOrder(two) }))
          .statusCode,
      ).toBe(404);
      expect((await patch(one, id, {})).statusCode).toBe(400);
    });

    it("LST-8.2: PATCH sets the currency and no price; JPY is 400", async () => {
      const id = await makeTemplate(one);
      await addItem(one, id, { name: "Milk", price: 349 });
      expect((await patch(one, id, { currency: "PLN" })).json()).toMatchObject({
        currency: "PLN",
      });
      const after = await read(one, id);
      expect(after.currency).toBe("PLN");
      expect(after.items[0]?.price).toBe(349);
      expect((await patch(one, id, { currency: "JPY" })).statusCode).toBe(400);
    });

    it("PATCH writes nothing, so updated_at stays, when no field changes", async () => {
      const id = await makeTemplate(one);
      const stamp = async () =>
        (
          await database.db.execute<{ t: string }>(
            sql`SELECT updated_at::text AS t FROM templates WHERE id = ${id}`,
          )
        ).rows[0]?.t;
      const before = await stamp();
      await patch(one, id, { name: "Weekly" });
      expect(await stamp()).toBe(before);
      await patch(one, id, { name: "Changed" });
      expect(await stamp()).not.toBe(before);
    });

    it("TPL-3.3: deletes one, with its items, and leaves the lists made from it", async () => {
      const id = await makeTemplate(one, "Party");
      await addItem(one, id, { name: "Chips" });
      const listId = randomUUID();
      const made = await one.inject({
        method: "POST",
        url: "/api/lists",
        payload: { id: listId, name: "Saturday", templateId: id },
      });
      expect(made.statusCode).toBe(201);

      const removed = await remove(one, `/api/templates/${id}`);
      expect(removed.statusCode).toBe(204);
      expect(await count("template_items")).toBe(0);
      expect((await remove(one, `/api/templates/${id}`)).statusCode).toBe(404);
      const list = await one.inject({
        method: "GET",
        url: `/api/lists/${listId}`,
      });
      expect(list.json()).toMatchObject({
        templateName: "Party",
        itemCount: 1,
      });
    });

    it("TPL-1.3, TPL-3.3: deletes several among the caller's, skips foreign and missing ones", async () => {
      const [x, y, z] = [
        await makeTemplate(one, "X"),
        await makeTemplate(one, "Y"),
        await makeTemplate(one, "Z"),
      ];
      const theirs = await makeTemplate(two, "Theirs");
      const response = await one.inject({
        method: "POST",
        url: "/api/templates/delete",
        payload: { ids: [x, y, theirs, randomUUID()] },
      });
      expect(response.statusCode).toBe(204);
      const names = (
        await database.db.execute<{ name: string }>(
          sql`SELECT name FROM templates ORDER BY name`,
        )
      ).rows.map((r) => r.name);
      expect(names).toEqual(["Theirs", "Z"]);
      expect(z).toBeDefined();

      for (const ids of [[], [x, x], ["nope"], undefined]) {
        const bad = await one.inject({
          method: "POST",
          url: "/api/templates/delete",
          payload: { ids },
        });
        expect(bad.statusCode).toBe(400);
      }
      const anonymous = await app.inject({
        method: "POST",
        url: "/api/templates/delete",
        headers: sameOrigin,
        payload: { ids: [x] },
      });
      expect(anonymous.statusCode).toBe(401);
    });
  });

  describe("categories and units", () => {
    it("CAT-3.3: a deleted category leaves template items uncategorized, and the usage counts them", async () => {
      const id = await makeTemplate(one);
      await addItem(one, id, { name: "Milk", categoryId: dairy?.id });
      const listId = await makeList(one);
      await addListItem(one, listId, { name: "Cheese", categoryId: dairy?.id });

      const usage = await one.inject({
        method: "GET",
        url: `/api/catalog/categories/${dairyId}/usage`,
      });
      expect(usage.json()).toEqual({ items: 2 });
      expect(
        (
          await two.inject({
            method: "GET",
            url: `/api/catalog/categories/${dairyId}/usage`,
          })
        ).json(),
      ).toEqual({ items: 0 });

      const removed = await remove(one, `/api/catalog/categories/${dairyId}`);
      expect(removed.statusCode).toBe(204);
      const [item] = (await read(one, id)).items;
      expect(item).toMatchObject({ name: "Milk", categoryId: null });
      const list = await one.inject({
        method: "GET",
        url: `/api/lists/${listId}`,
      });
      expect(
        list.json<{ items: { categoryId: null }[] }>().items[0]?.categoryId,
      ).toBeNull();
    });

    it("a deleted unit leaves its template items without a unit, keeping its name as the label", async () => {
      const id = await makeTemplate(one);
      await addItem(one, id, { name: "Milk", unitId: litre?.id });
      const removed = await remove(one, `/api/catalog/units/${litreId}`);
      expect(removed.statusCode).toBe(204);
      expect((await read(one, id)).items[0]).toMatchObject({
        name: "Milk",
        unitId: null,
        unitLabel: litre?.name,
      });
    });
  });
});
