// What is tested: the routes of the items (routes.ts) through the real app, and
// the quota of items on a list.
//
// Cases:
// - the items routes:
//   - NET-1.6: creating twice with the same ID makes one item
//   - ITM-2.3: an item made from a name has no category, quantity, unit, price
//     or note
//   - ITM-6.1: updates each field, and several at once
//   - ITM-6.2: editing an item changes only that item
//   - LST-7.3, SYN-2.2: an old noteBase is 409 [Conflict] note_changed and no
//     field changes; with the item's own note it saves; without one the last
//     write wins
//   - LST-7.3: of two changes at once with one noteBase, one is saved and one
//     409; a missing item stays 404
//   - ITM-7.2 and ITM-7.4: checking twice stays checked and stores the later
//     time; false clears it
//   - APP-3.1: Undo's create brings back every field, checkedAt included
//   - ORD-5.1: the list's sort setting is saved
//   - NFR-4.10: another workspace's list, category, unit or item, and another
//     list's item, are 404; a PATCH's foreign category or unit has its own code
//   - LIM-2.1: the API refuses a name over 100 and a note over 500
//   - UNT-1.3: a unit on a PATCH or a create clears the label, and so does a
//     PATCH's null; a create's null or no unit keeps it; a deleted unit's ID
//     is 404 and the label stays
//   - #547: a PATCH says which is gone: unit_not_found, category_not_found,
//     else not_found
//   - ACC-1.5: a guest's item with a default category and unit is saved
//   - ITM-5.3: a batch answers in the request's order and a repeat keeps it
//   - NFR-4.10: a batch with a foreign category, another list's ID or another
//     user's list is one 404 and stores nothing
//   - NFR-4.13: 500 items with names of 100 characters are stored with 201
//   - NFR-4.13: a batch over 256 KiB is 413 and stores nothing
//   - NFR-4.13: a body over 256 KiB to the check-many route answers 413, with
//     a session
//   - NFR-4.13: a body over 16 KiB to the single add is still 413
//   - NFR-4.13: a batch without a session is 401 before its body is parsed
//   - ACC-1.7: a session near its renewal passes the fresh cookie on from an
//     items route
//   - ACC-2.11: a converted guest's session is 401 guest_converted on the
//     batch, also with an invalid body
//   - a batch with an ID in capitals answers 201 with that item
//   - NET-1.6: an add with an ID in capitals stores it in lowercase, and the
//     same ID in lowercase adds no second item
//   - NFR-4.10: an ID held only by another workspace is free in a batch
//   - LIM-1.8: two batches with the same IDs in opposite orders at once both
//     answer 201 and store each row once
//   - ITM-4.2: two increases at once add up (several rounds); null starts at
//     the amount; the largest holds; a check stays
//   - ITM-4.2: an increase of another user's or list's item is 404
//   - GET returns the list's items in the order added; deleting an item removes
//     it
//   - LST-5.1, LST-5.2: eight checked items set to null come back unchecked,
//     and sent again with their former times they are checked with those
//     times; an item not sent stays
//   - NFR-4.10: one ID of another list, or an unknown one, is 404 and nothing
//     changes
//   - NFR-4.13: 500 items in 60 KB pass, and the route is 401 without a
//     session before its body is parsed
//   - every item write, the batch and the increase included, is 401 without
//     a session
//   - LST-3.3: every item route on an archived list is 409 list_archived and
//     changes nothing
// - the items quota:
//   - LIM-1.2: refuses the item over the limit with 409 and no row; a retry
//     passes; a deletion makes room; another list is not affected
//   - LIM-1.2: someone else's list answers 404 before any quota text, even when
//     full
//   - LIM-1.2: two additions at one below the limit give one 201 and one 409,
//     never a 500
//   - LIM-1.2: a list above a lowered limit still accepts an edit and a
//     deletion, and refuses an add
//   - LIM-3.2: with the defaults the message says 500
//   - LIM-1.8: a batch over the limit stores nothing and the message counts
//     what was there
//   - LIM-1.8: a partly repeated batch over the limit counts the items before
//     the insert
//   - LIM-1.8: the same batch twice leaves one copy, also on a full list
//   - LIM-1.8: two batches, or a batch and an addition, at one below the
//     limit give one success and one 409

import { randomUUID } from "node:crypto";
import { listItemSchema } from "@szop/shared";
import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../app.ts";
import { sameOrigin, signIn } from "../test/auth.ts";
import { testCatalog } from "../test/catalog.ts";
import { testConfig } from "../test/config.ts";
import { useTestDatabase } from "../test/database.ts";
import { twoWorkspaces, type Guest } from "../test/workspaces.ts";
import { testRedis } from "../test/redis.ts";

const [dairy] = testCatalog.categories;
const [litre] = testCatalog.units;
const notFound = { error: { code: "not_found", message: "Not found" } };

describe("the items routes", () => {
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

  const makeList = async (guest: Guest) => {
    const id = randomUUID();
    const response = await guest.inject({
      method: "POST",
      url: "/api/lists",
      payload: { id, name: "L" },
    });
    expect(response.statusCode).toBe(201);
    return id;
  };
  const create = (guest: Guest, listId: string, payload: object) =>
    guest.inject({
      method: "POST",
      url: `/api/lists/${listId}/items`,
      payload,
    });
  const update = (guest: Guest, listId: string, id: string, payload: object) =>
    guest.inject({
      method: "PATCH",
      url: `/api/lists/${listId}/items/${id}`,
      payload,
    });
  // No body, so no JSON content type (Fastify refuses an empty JSON body).
  const noBody = {
    "sec-fetch-site": sameOrigin["sec-fetch-site"],
    origin: sameOrigin.origin,
  };
  const remove = (guest: Guest, listId: string, id: string) =>
    app.inject({
      method: "DELETE",
      url: `/api/lists/${listId}/items/${id}`,
      headers: { ...noBody, cookie: guest.cookie },
    });
  const read = async (guest: Guest, listId: string) =>
    (await guest.inject({ method: "GET", url: `/api/lists/${listId}` })).json<{
      sortByCategory: boolean;
      name: string;
      items: unknown[];
    }>();
  const count = async () =>
    Number(
      (
        await database.db.execute<{ n: string }>(
          sql`SELECT count(*) AS n FROM list_items`,
        )
      ).rows[0]?.n,
    );

  it("NET-1.6: creating twice with the same ID makes one item", async () => {
    const listId = await makeList(one);
    const id = randomUUID();
    const first = await create(one, listId, { id, name: "Milk" });
    expect(first.statusCode).toBe(201);
    const again = await create(one, listId, { id, name: "Other" });
    expect(again.statusCode).toBe(200);
    expect(again.json()).toEqual(first.json());
    expect(await count()).toBe(1);
  });

  it("ITM-2.3: an item made from a name has no category, quantity, unit, price or note", async () => {
    const listId = await makeList(one);
    const id = randomUUID();
    const response = await create(one, listId, { id, name: " Milk " });
    expect(listItemSchema.parse(response.json())).toEqual({
      id,
      name: "Milk",
      quantity: null,
      unitId: null,
      unitLabel: null,
      price: null,
      categoryId: null,
      note: null,
      checkedAt: null,
      checkedBy: null,
    });
  });

  it("ITM-6.1: updates each field, and several at once", async () => {
    const listId = await makeList(one);
    const id = randomUUID();
    await create(one, listId, { id, name: "Milk" });
    const changes = [
      { name: "Oat milk" },
      { quantity: 2500 },
      { unitId: litre?.id },
      { price: 199 },
      { categoryId: dairy?.id },
      { note: "organic" },
    ];
    for (const change of changes) {
      const response = await update(one, listId, id, change);
      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject(change);
    }
    const all = {
      name: "Milk",
      quantity: 1000,
      unitId: null,
      price: null,
      categoryId: null,
      note: null,
    };
    const response = await update(one, listId, id, all);
    expect(response.json()).toEqual({
      id,
      checkedAt: null,
      checkedBy: null,
      unitLabel: null,
      ...all,
    });
  });

  it("LST-7.3, SYN-2.2: an old noteBase changes no field, unless the item has the text already", async () => {
    const listId = await makeList(one);
    const id = randomUUID();
    await create(one, listId, { id, name: "Milk", note: "ripe" });
    const before = await read(one, listId);
    for (const noteBase of [null, "green"]) {
      const refused = await update(one, listId, id, {
        note: "soft",
        noteBase,
        name: "Oat milk",
        checked: true,
        unitId: randomUUID(),
      });
      expect(refused.statusCode, String(noteBase)).toBe(409);
      expect(refused.json()).toMatchObject({
        error: { code: "note_changed" },
      });
    }
    expect(await read(one, listId)).toEqual(before);

    const same = await update(one, listId, id, {
      note: "ripe",
      noteBase: null,
      quantity: 2000,
    });
    expect(same.json()).toMatchObject({ note: "ripe", quantity: 2000 });
    const next = await update(one, listId, id, {
      note: "",
      noteBase: "ripe",
    });
    expect(next.json()).toMatchObject({ note: null });
    const from = await update(one, listId, id, {
      note: "soft",
      noteBase: null,
    });
    expect(from.json()).toMatchObject({ note: "soft" });
    const last = await update(one, listId, id, { note: "firm" });
    expect(last.json()).toMatchObject({ note: "firm" });
  });

  it("LST-7.3: of two changes at once with one noteBase, one is saved and one 409", async () => {
    const listId = await makeList(one);
    const id = randomUUID();
    await create(one, listId, { id, name: "Milk" });
    let noteBase: string | null = null;
    for (let round = 0; round < 5; round++) {
      const answers = await Promise.all(
        ["a", "b"].map((who) =>
          update(one, listId, id, {
            note: `${who}${String(round)}`,
            noteBase,
          }),
        ),
      );
      expect(answers.map((a) => a.statusCode).toSorted()).toEqual([200, 409]);
      const saved = answers.find((a) => a.statusCode === 200);
      noteBase = saved?.json<{ note: string }>().note ?? null;
    }
    const gone = await update(one, listId, randomUUID(), {
      note: "x",
      noteBase: null,
    });
    expect(gone.statusCode).toBe(404);
  });

  it("ITM-6.2: editing an item changes only that item", async () => {
    const listId = await makeList(one);
    const [x = "", y = ""] = [randomUUID(), randomUUID()].sort();
    await create(one, listId, { id: x, name: "X" });
    const other = await create(one, listId, { id: y, name: "Y", price: 5 });
    await update(one, listId, x, { name: "X2", price: 1 });
    const { items } = await read(one, listId);
    expect(items).toEqual([
      expect.objectContaining({ id: x, name: "X2", price: 1 }),
      other.json(),
    ]);
  });

  it("ITM-7.2 and ITM-7.4: checking twice stays checked and stores the later time; false clears it", async () => {
    const listId = await makeList(one);
    const id = randomUUID();
    await create(one, listId, { id, name: "Milk" });
    const first = await update(one, listId, id, { checked: true });
    const firstAt = listItemSchema.parse(first.json()).checkedAt;
    expect(firstAt).not.toBeNull();
    await new Promise((resolve) => setTimeout(resolve, 5));
    const second = await update(one, listId, id, { checked: true });
    const secondAt = listItemSchema.parse(second.json()).checkedAt;
    expect(Date.parse(secondAt ?? "")).toBeGreaterThan(
      Date.parse(firstAt ?? ""),
    );
    const cleared = await update(one, listId, id, { checked: false });
    expect(cleared.json()).toMatchObject({ checkedAt: null });
  });

  it("APP-3.1: Undo's create brings back every field, checkedAt included", async () => {
    const listId = await makeList(one);
    const item = {
      id: randomUUID(),
      name: "Milk",
      quantity: 2000,
      unitId: litre?.id,
      price: 150,
      categoryId: dairy?.id,
      note: "semi-skimmed",
      checkedAt: "2026-11-06T10:00:00.000Z",
      checkedBy: one.user.id,
    };
    expect((await create(one, listId, item)).statusCode).toBe(201);
    expect((await remove(one, listId, item.id)).statusCode).toBe(204);
    const back = await create(one, listId, item);
    expect(back.statusCode).toBe(201);
    expect(back.json()).toEqual({ ...item, unitLabel: null });
  });

  it("ORD-5.1: the list's sort setting is saved", async () => {
    const listId = await makeList(one);
    expect((await read(one, listId)).sortByCategory).toBe(true);
    const response = await one.inject({
      method: "PATCH",
      url: `/api/lists/${listId}`,
      payload: { sortByCategory: false },
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ sortByCategory: false, name: "L" });
    expect(await read(one, listId)).toMatchObject({
      sortByCategory: false,
      name: "L",
      items: [],
    });
    const both = await one.inject({
      method: "PATCH",
      url: `/api/lists/${listId}`,
      payload: { name: "New", sortByCategory: true },
    });
    expect(both.json()).toMatchObject({ sortByCategory: true, name: "New" });
    const empty = await one.inject({
      method: "PATCH",
      url: `/api/lists/${listId}`,
      payload: {},
    });
    expect(empty.statusCode).toBe(400);
  });

  it("NFR-4.10: another workspace's list, category, unit or item, and another list's item, are 404", async () => {
    const mine = await makeList(one);
    const theirs = await makeList(two);
    const otherList = await makeList(one);
    const id = randomUUID();
    await create(one, mine, { id, name: "Mine" });
    const theirItem = randomUUID();
    await create(two, theirs, { id: theirItem, name: "Theirs" });

    // A catalog ID that exists only in the other workspace.
    const foreignCategory = randomUUID();
    const foreignUnit = randomUUID();
    await database.db.execute(sql`
      INSERT INTO categories (workspace_id, id, name, position)
      VALUES (${two.context.workspaceId}, ${foreignCategory}, 'C', 0)`);
    await database.db.execute(sql`
      INSERT INTO units (workspace_id, id, name)
      VALUES (${two.context.workspaceId}, ${foreignUnit}, 'u')`);

    const responses = [
      await create(one, theirs, { id: randomUUID(), name: "X" }),
      await create(one, mine, {
        id: randomUUID(),
        name: "X",
        categoryId: foreignCategory,
      }),
      await create(one, mine, {
        id: randomUUID(),
        name: "X",
        unitId: foreignUnit,
      }),
      await update(one, theirs, theirItem, { name: "Hijack" }),
      await update(one, theirs, theirItem, { checked: true }),
      await remove(one, theirs, theirItem),
      await update(one, otherList, id, { name: "Wrong list" }),
      await remove(one, otherList, id),
      await update(one, mine, randomUUID(), { name: "X" }),
      await update(one, mine, "not-a-uuid", { name: "X" }),
      await create(one, "not-a-uuid", { id: randomUUID(), name: "X" }),
    ];
    for (const response of responses) {
      expect(response.statusCode).toBe(404);
      expect(response.json()).toEqual(notFound);
    }
    // Another user's category or unit reads as a missing one (#547).
    for (const [payload, code] of [
      [{ categoryId: foreignCategory }, "category_not_found"],
      [{ unitId: foreignUnit }, "unit_not_found"],
    ] as const) {
      const response = await update(one, mine, id, payload);
      expect(response.statusCode).toBe(404);
      expect(response.json()).toEqual({
        error: { code, message: "Not found" },
      });
    }
    expect(await read(two, theirs)).toMatchObject({
      items: [{ id: theirItem, name: "Theirs", checkedAt: null }],
    });
    expect(await read(one, mine)).toMatchObject({
      items: [{ id, name: "Mine", categoryId: null, unitId: null }],
    });
  });

  it("LIM-2.1: the API refuses a name over 100 and a note over 500", async () => {
    const listId = await makeList(one);
    const id = randomUUID();
    await create(one, listId, { id, name: "Milk" });
    const bad = [
      await create(one, listId, { id: randomUUID(), name: "a".repeat(101) }),
      await create(one, listId, {
        id: randomUUID(),
        name: "a",
        note: "n".repeat(501),
      }),
      await update(one, listId, id, { name: "a".repeat(101) }),
      await update(one, listId, id, { note: "n".repeat(501) }),
    ];
    for (const response of bad) {
      expect(response.statusCode).toBe(400);
      expect(response.json()).toMatchObject({
        error: { code: "invalid_input" },
      });
    }
    const ok = await update(one, listId, id, { note: "n".repeat(500) });
    expect(ok.statusCode).toBe(200);
  });

  it("UNT-1.3: a unit on a PATCH or a create clears the label, and so does a PATCH's null; a create's null or no unit keeps it", async () => {
    const listId = await makeList(one);
    const id = randomUUID();
    const labelled = { id, name: "Eggs", unitId: null, unitLabel: "pack" };
    expect((await create(one, listId, labelled)).statusCode).toBe(201);

    const other = await update(one, listId, id, { note: "x" });
    expect(other.json()).toMatchObject({ unitLabel: "pack" });
    const cleared = await update(one, listId, id, { unitId: null });
    expect(cleared.json()).toMatchObject({ unitId: null, unitLabel: null });

    const relabelled = { ...labelled, id: randomUUID() };
    expect((await create(one, listId, relabelled)).statusCode).toBe(201);
    const picked = await update(one, listId, relabelled.id, {
      unitId: litre?.id,
    });
    expect(picked.json()).toMatchObject({ unitId: litre?.id, unitLabel: null });

    const created = await create(one, listId, {
      ...labelled,
      id: randomUUID(),
      unitId: litre?.id,
    });
    expect(created.json()).toMatchObject({ unitLabel: null });
    const batch = await one.inject({
      method: "POST",
      url: `/api/lists/${listId}/items/batch`,
      payload: {
        items: [{ ...labelled, id: randomUUID(), unitId: litre?.id }],
      },
    });
    expect(batch.json<{ items: unknown[] }>().items[0]).toMatchObject({
      unitLabel: null,
    });
  });

  it("UNT-1.3: a PATCH with a deleted unit's ID is 404 and the label stays", async () => {
    const listId = await makeList(one);
    const id = randomUUID();
    await create(one, listId, { id, name: "Eggs", unitId: litre?.id });
    const removed = await app.inject({
      method: "DELETE",
      url: `/api/catalog/units/${litre?.id ?? ""}`,
      headers: { ...noBody, cookie: one.cookie },
    });
    expect(removed.statusCode).toBe(204);

    const response = await update(one, listId, id, { unitId: litre?.id });

    expect(response.statusCode).toBe(404);
    const items = (await read(one, listId)).items;
    expect(items[0]).toMatchObject({ unitId: null, unitLabel: "l" });
  });

  it("#547: a PATCH says which is gone: the unit, the category or the item", async () => {
    const listId = await makeList(one);
    const id = randomUUID();
    await create(one, listId, { id, name: "Eggs" });
    for (const url of [
      `/api/catalog/units/${litre?.id ?? ""}`,
      `/api/catalog/categories/${dairy?.id ?? ""}`,
    ]) {
      const removed = await app.inject({
        method: "DELETE",
        url,
        headers: { ...noBody, cookie: one.cookie },
      });
      expect(removed.statusCode).toBe(204);
    }

    for (const [itemId, payload, code] of [
      [id, { unitId: litre?.id }, "unit_not_found"],
      [id, { categoryId: dairy?.id }, "category_not_found"],
      [randomUUID(), { name: "X" }, "not_found"],
    ] as const) {
      const response = await update(one, listId, itemId, payload);
      expect(response.statusCode).toBe(404);
      expect(response.json()).toEqual({
        error: { code, message: "Not found" },
      });
    }
  });

  it("ACC-1.5: a guest's item with a default category and unit is saved", async () => {
    const cookie = await signIn(app);
    const listId = randomUUID();
    const headers = { ...sameOrigin, cookie };
    const made = await app.inject({
      method: "POST",
      url: "/api/lists",
      headers,
      payload: { id: listId, name: "First" },
    });
    expect(made.statusCode).toBe(201);
    const response = await app.inject({
      method: "POST",
      url: `/api/lists/${listId}/items`,
      headers,
      payload: {
        id: randomUUID(),
        name: "Milk",
        categoryId: dairy?.id,
        unitId: litre?.id,
      },
    });
    expect(response.statusCode).toBe(201);
    expect(response.json()).toMatchObject({
      categoryId: dairy?.id,
      unitId: litre?.id,
    });
  });

  const batch = (guest: Guest, listId: string, items: object[]) =>
    guest.inject({
      method: "POST",
      url: `/api/lists/${listId}/items/batch`,
      payload: { items },
    });
  const increase = (guest: Guest, listId: string, id: string, by: number) =>
    guest.inject({
      method: "POST",
      url: `/api/lists/${listId}/items/${id}/increase`,
      payload: { by },
    });
  const setQuantity = (id: string, quantity: number | null) =>
    database.db.execute(
      sql`UPDATE list_items SET quantity = ${quantity} WHERE id = ${id}`,
    );

  it("ITM-5.3: a batch answers its items in the order of the request and a repeat keeps them", async () => {
    const listId = await makeList(one);
    const ids = [randomUUID(), randomUUID(), randomUUID()];
    const items = ids.map((id, i) => ({ id, name: `Item ${String(i)}` }));

    const first = await batch(one, listId, items);
    expect(first.statusCode).toBe(201);
    expect(
      first.json<{ items: { id: string }[] }>().items.map((i) => i.id),
    ).toEqual(ids);
    const again = await batch(one, listId, [
      { id: ids[0], name: "Changed" },
      ...items.slice(1),
    ]);
    expect(again.statusCode).toBe(201);
    expect(again.json()).toEqual(first.json());
    expect(await count()).toBe(3);
  });

  it("NFR-4.10: a batch with a foreign category, an ID of another list or another user's list is one 404 and stores nothing", async () => {
    const mine = await makeList(one);
    const other = await makeList(one);
    const theirs = await makeList(two);
    const foreignCategory = randomUUID();
    await database.db.execute(sql`
      INSERT INTO categories (workspace_id, id, name, position)
      VALUES (${two.context.workspaceId}, ${foreignCategory}, 'C', 0)`);
    const elsewhere = randomUUID();
    await create(one, other, { id: elsewhere, name: "Elsewhere" });

    const responses = [
      await batch(one, mine, [
        { id: randomUUID(), name: "A" },
        { id: randomUUID(), name: "B", categoryId: foreignCategory },
      ]),
      await batch(one, mine, [
        { id: randomUUID(), name: "A" },
        { id: elsewhere, name: "B" },
      ]),
      await batch(one, theirs, [{ id: randomUUID(), name: "A" }]),
      await batch(one, "not-a-uuid", [{ id: randomUUID(), name: "A" }]),
    ];
    for (const response of responses) {
      expect(response.statusCode).toBe(404);
      expect(response.json()).toEqual(notFound);
    }
    expect(await count()).toBe(1);
  });

  it("a batch with an ID in capitals answers 201 with that item", async () => {
    const listId = await makeList(one);
    const id = randomUUID().toUpperCase();

    const response = await batch(one, listId, [{ id, name: "Milk" }]);

    expect(response.statusCode).toBe(201);
    expect(response.json()).toMatchObject({
      items: [{ id: id.toLowerCase(), name: "Milk" }],
    });
  });

  it("NET-1.6: an add with an ID in capitals stores it in lowercase, and the same ID in lowercase adds no second item", async () => {
    const listId = await makeList(one);
    const id = randomUUID();

    const first = await create(one, listId, {
      id: id.toUpperCase(),
      name: "Milk",
    });
    const again = await create(one, listId, { id, name: "Milk" });

    expect(first.statusCode).toBe(201);
    expect(first.json()).toMatchObject({ id, name: "Milk" });
    expect(again.statusCode).toBe(200);
    expect(await count()).toBe(1);
  });

  it("NFR-4.10: an ID held only by another workspace is free in a batch", async () => {
    const mine = await makeList(one);
    const theirs = await makeList(two);
    const id = randomUUID();
    await create(two, theirs, { id, name: "Theirs" });

    const response = await batch(one, mine, [{ id, name: "Mine" }]);

    expect(response.statusCode).toBe(201);
    expect(response.json()).toMatchObject({ items: [{ id, name: "Mine" }] });
    expect((await read(two, theirs)).items).toMatchObject([{ name: "Theirs" }]);
  });

  it("LIM-1.8: two batches with the same IDs in opposite orders at once both answer 201 and store each row once", async () => {
    for (let round = 0; round < 20; round++) {
      const listId = await makeList(one);
      const items = Array.from({ length: 200 }, (_, i) => ({
        id: randomUUID(),
        name: `Item ${String(i)}`,
      }));
      const codes = (
        await Promise.all([
          batch(one, listId, items),
          batch(one, listId, items.toReversed()),
        ])
      ).map((r) => r.statusCode);
      expect(codes).toEqual([201, 201]);
      expect((await read(one, listId)).items).toHaveLength(200);
    }
  });

  it("NFR-4.13: 500 items with names of 100 characters are stored with 201", async () => {
    const listId = await makeList(one);
    const items = Array.from({ length: 500 }, () => ({
      id: randomUUID(),
      name: "x".repeat(100),
      categoryId: dairy?.id,
      unitId: litre?.id,
      quantity: 1000,
      price: 199,
    }));
    // The brief's size, about 143 KB; it must not shrink unseen.
    expect(JSON.stringify({ items }).length).toBeGreaterThan(140_000);
    const response = await batch(one, listId, items);
    expect(response.statusCode).toBe(201);
    expect(await count()).toBe(500);
  });

  it("NFR-4.13: a batch over 256 KiB answers 413 and stores nothing", async () => {
    const listId = await makeList(one);
    const response = await one.inject({
      method: "POST",
      url: `/api/lists/${listId}/items/batch`,
      payload: { items: [{ id: randomUUID(), name: "x".repeat(256 * 1024) }] },
    });
    expect(response.statusCode).toBe(413);
    expect(await count()).toBe(0);
  });

  it("NFR-4.13: a body over 256 KiB to the check-many route answers 413, with a session", async () => {
    const listId = await makeList(one);
    const response = await one.inject({
      method: "PATCH",
      url: `/api/lists/${listId}/items`,
      payload: {
        items: [{ id: randomUUID(), checkedAt: null }],
        pad: "x".repeat(256 * 1024),
      },
    });
    expect(response.statusCode).toBe(413);
  });

  it("NFR-4.13: a body over 16 KiB to the single add still answers 413", async () => {
    const listId = await makeList(one);
    const response = await create(one, listId, {
      id: randomUUID(),
      name: "x".repeat(16 * 1024),
    });
    expect(response.statusCode).toBe(413);
    expect(await count()).toBe(0);
  });

  it("NFR-4.13: a batch without a session is 401 before its body is parsed, though it is over the limit or not JSON", async () => {
    const listId = randomUUID();
    const send = (payload: string) =>
      app.inject({
        method: "POST",
        url: `/api/lists/${listId}/items/batch`,
        headers: sameOrigin,
        payload,
      });
    for (const payload of ["x".repeat(300 * 1024), "{not json"]) {
      const response = await send(payload);
      expect(response.statusCode).toBe(401);
      expect(response.json()).toMatchObject({
        error: { code: "unauthorized" },
      });
    }
  });

  it("ACC-1.7: a session near its renewal passes the fresh cookie on from an items route", async () => {
    const listId = await makeList(one);
    await database.db.execute(
      sql`UPDATE sessions SET expires_at = now() + interval '2 days'`,
    );
    const response = await create(one, listId, {
      id: randomUUID(),
      name: "Milk",
    });
    expect(response.statusCode).toBe(201);
    expect([response.headers["set-cookie"]].flat().join("\n")).toMatch(
      /Max-Age=\d+/i,
    );
  });

  it("ACC-2.11: a converted guest's session answers 401 guest_converted on the batch, also with an invalid body", async () => {
    const listId = await makeList(one);
    await database.db.execute(sql`UPDATE users SET converted_at = now()`);
    const response = await app.inject({
      method: "POST",
      url: `/api/lists/${listId}/items/batch`,
      headers: { ...sameOrigin, cookie: one.cookie },
      payload: "{not json",
    });
    expect(response.statusCode).toBe(401);
    expect(response.json()).toMatchObject({
      error: { code: "guest_converted" },
    });
  });

  it("ITM-4.2: two increases at once add up; a null quantity starts at the amount; the largest holds; a check stays", async () => {
    const listId = await makeList(one);
    const id = randomUUID();
    await create(one, listId, { id, name: "Milk", quantity: 2000 });
    for (let round = 0; round < 10; round++) {
      await setQuantity(id, 2000);
      const both = await Promise.all([
        increase(one, listId, id, 1000),
        increase(one, listId, id, 1000),
      ]);
      expect(both.map((r) => r.statusCode)).toEqual([200, 200]);
      expect((await read(one, listId)).items).toMatchObject([
        { quantity: 4000 },
      ]);
    }

    await setQuantity(id, null);
    expect((await increase(one, listId, id, 100000)).json()).toMatchObject({
      quantity: 200000,
    });
    await setQuantity(id, 9_998_000);
    expect((await increase(one, listId, id, 5000)).json()).toMatchObject({
      quantity: 9_999_000,
    });

    await update(one, listId, id, { checked: true });
    const checked = await increase(one, listId, id, 1000);
    expect(checked.json()).toMatchObject({ quantity: 9_999_000 });
    expect(
      checked.json<{ checkedAt: string | null }>().checkedAt,
    ).not.toBeNull();
  });

  it("ITM-4.2: increasing another user's item, another list's item or a bad amount is refused", async () => {
    const mine = await makeList(one);
    const theirs = await makeList(two);
    const id = randomUUID();
    const theirItem = randomUUID();
    await create(one, mine, { id, name: "Mine", quantity: 1000 });
    await create(two, theirs, {
      id: theirItem,
      name: "Theirs",
      quantity: 1000,
    });
    const otherList = await makeList(one);

    for (const response of [
      await increase(one, theirs, theirItem, 1000),
      await increase(one, otherList, id, 1000),
      await increase(one, mine, randomUUID(), 1000),
    ]) {
      expect(response.statusCode).toBe(404);
      expect(response.json()).toEqual(notFound);
    }
    expect((await increase(one, mine, id, 0)).statusCode).toBe(400);
    expect((await read(two, theirs)).items).toMatchObject([{ quantity: 1000 }]);
  });

  it("GET returns the list's items in the order added; deleting an item removes it", async () => {
    const listId = await makeList(one);
    const ids = [randomUUID(), randomUUID()].sort();
    for (const id of [...ids].reverse())
      await create(one, listId, { id, name: "N" });
    const { items } = await read(one, listId);
    expect(items.map((i) => (i as { id: string }).id)).toEqual(ids);
    const deleted = await remove(one, listId, ids[0] ?? "");
    expect(deleted.statusCode).toBe(204);
    expect(deleted.body).toBe("");
    expect((await read(one, listId)).items).toHaveLength(1);
  });

  const checkMany = (guest: Guest, listId: string, items: object[]) =>
    guest.inject({
      method: "PATCH",
      url: `/api/lists/${listId}/items`,
      payload: { items },
    });
  const checkedTimes = async (guest: Guest, listId: string) =>
    Object.fromEntries(
      (await read(guest, listId)).items.map((i) => {
        const { id, checkedAt } = i as { id: string; checkedAt: string | null };
        return [id, checkedAt];
      }),
    );

  it("LST-5.1, LST-5.2: eight checked items set to null come back unchecked, and sent again with their former times they are checked with those times; an item not sent stays", async () => {
    const listId = await makeList(one);
    const ids = Array.from({ length: 8 }, () => randomUUID());
    const times = ids.map((_, i) => `2026-01-0${String(i + 1)}T10:00:00.000Z`);
    for (const [i, id] of ids.entries()) {
      await create(one, listId, {
        id,
        name: `I${String(i)}`,
        checkedAt: times[i],
      });
    }
    const other = randomUUID();
    await create(one, listId, {
      id: other,
      name: "Other",
      checkedAt: times[0],
    });

    const cleared = await checkMany(
      one,
      listId,
      ids.map((id) => ({ id, checkedAt: null })),
    );
    expect(cleared.statusCode).toBe(200);
    const body = cleared.json<{
      items: { id: string; checkedAt: string | null }[];
    }>();
    expect(body.items.map((i) => i.id).sort()).toEqual([...ids].sort());
    expect(body.items.every((i) => i.checkedAt === null)).toBe(true);
    const after = await checkedTimes(one, listId);
    expect(ids.every((id) => after[id] === null)).toBe(true);
    expect(after[other]).toBe(times[0]);

    const back = await checkMany(
      one,
      listId,
      ids.map((id, i) => ({ id, checkedAt: times[i] })),
    );
    expect(back.statusCode).toBe(200);
    const restored = await checkedTimes(one, listId);
    expect(ids.map((id) => restored[id])).toEqual(times);
  });

  it("NFR-4.10: one ID of another list, or an unknown one, is 404 and nothing changes", async () => {
    const listId = await makeList(one);
    const elsewhere = await makeList(one);
    const mine = randomUUID();
    const foreign = randomUUID();
    const time = "2026-01-01T10:00:00.000Z";
    await create(one, listId, { id: mine, name: "Mine", checkedAt: time });
    await create(one, elsewhere, { id: foreign, name: "Foreign" });

    for (const bad of [foreign, randomUUID()]) {
      const response = await checkMany(one, listId, [
        { id: mine, checkedAt: null },
        { id: bad, checkedAt: time },
      ]);
      expect(response.statusCode).toBe(404);
      expect(response.json()).toEqual(notFound);
    }
    expect((await checkedTimes(one, listId))[mine]).toBe(time);
    expect((await checkedTimes(one, elsewhere))[foreign]).toBeNull();

    const theirs = await checkMany(two, listId, [
      { id: mine, checkedAt: null },
    ]);
    expect(theirs.statusCode).toBe(404);
    expect((await checkedTimes(one, listId))[mine]).toBe(time);
  });

  it("NFR-4.13: 500 items in 60 KB pass, and the route is 401 without a session before its body is parsed", async () => {
    const listId = await makeList(one);
    const ids = Array.from({ length: 500 }, () => randomUUID());
    await database.db
      .execute(sql`INSERT INTO list_items (workspace_id, id, list_id, name)
      SELECT workspace_id, x::uuid, id, 'x'
      FROM lists, jsonb_array_elements_text(${JSON.stringify(ids)}::jsonb) AS x WHERE id = ${listId}`);
    const payload = JSON.stringify({
      items: ids.map((id) => ({ id, checkedAt: "2026-01-01T10:00:00.000Z" })),
    });
    expect(payload.length).toBeLessThan(60 * 1024);

    const response = await one.inject({
      method: "PATCH",
      url: `/api/lists/${listId}/items`,
      headers: { "content-type": "application/json" },
      payload,
    });
    expect(response.statusCode).toBe(200);
    expect(response.json<{ items: unknown[] }>().items).toHaveLength(500);

    for (const body of ["x".repeat(300 * 1024), "{not json"]) {
      const none = await app.inject({
        method: "PATCH",
        url: `/api/lists/${listId}/items`,
        headers: sameOrigin,
        payload: body,
      });
      expect(none.statusCode).toBe(401);
    }
  });

  it("every item write is 401 without a session", async () => {
    const listId = randomUUID();
    const id = randomUUID();
    const send = (
      method: "POST" | "PATCH" | "DELETE",
      url: string,
      payload: object = { id, name: "X" },
    ) =>
      method === "DELETE"
        ? app.inject({ method, url, headers: noBody })
        : app.inject({ method, url, headers: sameOrigin, payload });
    const responses = [
      await send("POST", `/api/lists/${listId}/items`),
      await send("PATCH", `/api/lists/${listId}/items/${id}`),
      await send("DELETE", `/api/lists/${listId}/items/${id}`),
      await send("POST", `/api/lists/${listId}/items/batch`, {
        items: [{ id, name: "X" }],
      }),
      await send("POST", `/api/lists/${listId}/items/${id}/increase`, {
        by: 1000,
      }),
    ];
    for (const response of responses) {
      expect(response.statusCode).toBe(401);
      expect(response.json()).toMatchObject({
        error: { code: "unauthorized", message: "Sign-in required" },
      });
    }
  });

  it("LST-3.3: every item route on an archived list is 409 list_archived and changes nothing", async () => {
    const listId = await makeList(one);
    const id = randomUUID();
    expect((await create(one, listId, { id, name: "Milk" })).statusCode).toBe(
      201,
    );
    await database.db.execute(
      sql`UPDATE lists SET archived_at = now() WHERE id = ${listId}`,
    );
    const before = await database.db.execute(
      sql`SELECT * FROM list_items ORDER BY id`,
    );
    const responses = [
      await create(one, listId, { id: randomUUID(), name: "Bread" }),
      await one.inject({
        method: "POST",
        url: `/api/lists/${listId}/items/batch`,
        payload: { items: [{ id: randomUUID(), name: "Jam" }] },
      }),
      await one.inject({
        method: "PATCH",
        url: `/api/lists/${listId}/items`,
        payload: { items: [{ id, checkedAt: new Date().toISOString() }] },
      }),
      await one.inject({
        method: "POST",
        url: `/api/lists/${listId}/items/${id}/increase`,
        payload: { by: 1000 },
      }),
      await update(one, listId, id, { name: "Oat milk" }),
      await remove(one, listId, id),
    ];
    for (const response of responses) {
      expect(response.statusCode).toBe(409);
      expect(response.json()).toEqual({
        error: {
          code: "list_archived",
          message: "This list is archived. Unarchive it to change it.",
        },
      });
    }
    const after = await database.db.execute(
      sql`SELECT * FROM list_items ORDER BY id`,
    );
    expect(after.rows).toEqual(before.rows);
  });
});

describe("the items quota", () => {
  const database = useTestDatabase();
  let app: FastifyInstance;
  let one: Guest;
  let two: Guest;

  beforeEach(async () => {
    app = buildApp({
      config: testConfig({ limits: { itemsPerList: 3 } }),
      db: database.db,
      catalog: testCatalog,
      redis: testRedis(),
    });
    [one, two] = await twoWorkspaces(app, database.db, testCatalog);
  });

  afterEach(async () => {
    await app.close();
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
  const add = (guest: Guest, listId: string, id = randomUUID()) =>
    guest.inject({
      method: "POST",
      url: `/api/lists/${listId}/items`,
      payload: { id, name: "Milk" },
    });
  const rows = async () =>
    Number(
      (
        await database.db.execute<{ n: string }>(
          sql`SELECT count(*) AS n FROM list_items`,
        )
      ).rows[0]?.n,
    );
  const refusal = {
    error: {
      code: "quota_exceeded",
      message:
        "You've reached the limit of 3 items on this list. Delete some to make room.",
    },
  };

  it("LIM-1.2: refuses the item over the limit with 409 and no row; a retry passes; a deletion makes room; another list is not affected", async () => {
    const listId = await makeList(one);
    const otherList = await makeList(one);
    const first = randomUUID();
    expect((await add(one, listId, first)).statusCode).toBe(201);
    expect((await add(one, listId)).statusCode).toBe(201);
    expect((await add(one, listId)).statusCode).toBe(201);

    const over = await add(one, listId);
    expect(over.statusCode).toBe(409);
    expect(over.json()).toEqual(refusal);
    expect(await rows()).toBe(3);

    expect((await add(one, listId, first)).statusCode).toBe(200);
    expect((await add(one, otherList)).statusCode).toBe(201);

    const deleted = await app.inject({
      method: "DELETE",
      url: `/api/lists/${listId}/items/${first}`,
      headers: {
        "sec-fetch-site": sameOrigin["sec-fetch-site"],
        origin: sameOrigin.origin,
        cookie: one.cookie,
      },
    });
    expect(deleted.statusCode).toBe(204);
    expect((await add(one, listId)).statusCode).toBe(201);
  });

  const addMany = (guest: Guest, listId: string, n: number) =>
    guest.inject({
      method: "POST",
      url: `/api/lists/${listId}/items/batch`,
      payload: {
        items: Array.from({ length: n }, () => ({
          id: randomUUID(),
          name: "Milk",
        })),
      },
    });

  it("LIM-1.8: a batch over the limit stores nothing and the message counts what was there", async () => {
    const listId = await makeList(one);
    await add(one, listId);
    await add(one, listId);

    const over = await addMany(one, listId, 2);

    expect(over.statusCode).toBe(409);
    expect(over.json()).toEqual({
      error: {
        code: "quota_exceeded",
        message:
          "Nothing was added. This list has 2 items and the limit is 3. Untick some products here.",
      },
    });
    expect(await rows()).toBe(2);
  });

  it("LIM-1.8: a partly repeated batch over the limit counts the items before the insert", async () => {
    const listId = await makeList(one);
    const kept = randomUUID();
    await add(one, listId, kept);
    await add(one, listId);

    const over = await one.inject({
      method: "POST",
      url: `/api/lists/${listId}/items/batch`,
      payload: {
        items: [
          { id: kept, name: "Milk" },
          { id: randomUUID(), name: "New" },
          { id: randomUUID(), name: "New" },
        ],
      },
    });

    expect(over.statusCode).toBe(409);
    expect(over.json()).toMatchObject({
      error: {
        message:
          "Nothing was added. This list has 2 items and the limit is 3. Untick some products here.",
      },
    });
    expect(await rows()).toBe(2);
  });

  it("LIM-1.8: the same batch twice leaves one copy, also when the list is full by then", async () => {
    const listId = await makeList(one);
    const items = [randomUUID(), randomUUID(), randomUUID()].map((id) => ({
      id,
      name: "Milk",
    }));
    const send = () =>
      one.inject({
        method: "POST",
        url: `/api/lists/${listId}/items/batch`,
        payload: { items },
      });

    expect((await send()).statusCode).toBe(201);
    expect((await send()).statusCode).toBe(201);
    expect(await rows()).toBe(3);
    // A fourth item is refused, a repeat still is not.
    expect((await add(one, listId)).statusCode).toBe(409);
    expect((await send()).statusCode).toBe(201);
  });

  it("LIM-1.8: two batches, or a batch and an addition, at one below the limit give one success and one 409, never a 500", async () => {
    for (let round = 0; round < 20; round++) {
      const listId = await makeList(one);
      await add(one, listId);
      await add(one, listId);
      const codes = (
        await Promise.all([
          addMany(one, listId, 1),
          round % 2 === 0 ? addMany(one, listId, 1) : add(one, listId),
        ])
      )
        .map((r) => r.statusCode)
        .sort();
      expect(codes).toEqual([201, 409]);
    }
  });

  it("LIM-1.2: someone else's list answers 404 before any quota text, even when full", async () => {
    const listId = await makeList(one);
    for (let i = 0; i < 3; i++) await add(one, listId);

    const response = await add(two, listId);

    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual(notFound);
  });

  it("LIM-1.2: two additions at one below the limit give one 201 and one 409, never a 500", async () => {
    for (let round = 0; round < 20; round++) {
      const listId = await makeList(one);
      await add(one, listId);
      await add(one, listId);
      const codes = (await Promise.all([add(one, listId), add(one, listId)]))
        .map((r) => r.statusCode)
        .sort();
      expect(codes).toEqual([201, 409]);
    }
  });

  it("LIM-1.2: a list above a lowered limit still accepts an edit and a deletion, and refuses an add", async () => {
    const listId = await makeList(one);
    const kept = randomUUID();
    await database.db
      .execute(sql`INSERT INTO list_items (workspace_id, list_id, id, name)
      SELECT workspace_id, id, ${kept}::uuid, 'x' FROM lists WHERE id = ${listId}`);
    await database.db
      .execute(sql`INSERT INTO list_items (workspace_id, list_id, id, name)
      SELECT workspace_id, id, gen_random_uuid(), 'x' FROM lists, generate_series(1, 4) WHERE id = ${listId}`);
    const headers = {
      "sec-fetch-site": sameOrigin["sec-fetch-site"],
      origin: sameOrigin.origin,
      cookie: one.cookie,
    };

    expect((await add(one, listId)).statusCode).toBe(409);
    const edited = await one.inject({
      method: "PATCH",
      url: `/api/lists/${listId}/items/${kept}`,
      payload: { name: "Edited" },
    });
    expect(edited.statusCode).toBe(200);
    const deleted = await app.inject({
      method: "DELETE",
      url: `/api/lists/${listId}/items/${kept}`,
      headers,
    });
    expect(deleted.statusCode).toBe(204);
  });

  it("LIM-3.2: with the defaults the message says 500", async () => {
    const plain = buildApp({
      config: testConfig(),
      db: database.db,
      catalog: testCatalog,
      redis: testRedis(),
    });
    try {
      const listId = await makeList(one);
      await database.db
        .execute(sql`INSERT INTO list_items (workspace_id, list_id, id, name)
        SELECT workspace_id, id, gen_random_uuid(), 'x' FROM lists, generate_series(1, 500)
        WHERE id = ${listId}`);
      const over = await plain.inject({
        method: "POST",
        url: `/api/lists/${listId}/items`,
        headers: { ...sameOrigin, cookie: one.cookie },
        payload: { id: randomUUID(), name: "Milk" },
      });
      expect(over.statusCode).toBe(409);
      expect(over.json()).toMatchObject({
        error: {
          message:
            "You've reached the limit of 500 items on this list. Delete some to make room.",
        },
      });
    } finally {
      await plain.close();
    }
  });
});
