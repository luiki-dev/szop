// What is tested: what a list shared with other people answers and keeps,
// through the real app. Who may do what on it is in access/levels.test.ts, and
// the people it names in sharing/people.test.ts.
//
// Cases:
// - two lists with one ID in two workspaces: each person opens and changes
//   their own, and no change reaches the other
// - SHR-1.2: GET /lists holds the lists shared with me among my own, newest
//   first, with my level and nothing of who else is on them; my own come with
//   their members and whether a link still works
// - SHR-1.2: a shared list with the ID of one of mine is left out
// - SHR-1.2: a guest without a workspace gets the shared ones, and still has
//   no workspace
// - SHR-5.1: a collaborator gets the owner's categories, their order and the
//   units, and no product; the owner gets no catalog; CAT-5.6: a category
//   comes with the owner's icon and its starting one
// - a collaborator doesn't get the name of the template a list was made from
// - SHR-5.2: an editor's item takes the owner's category and unit; one of the
//   editor's own is 404 [Not found], and nothing is stored
// - SHR-4.6: a check stores who made it, also on a list nobody else is on;
//   unchecking answers null
// - SHR-4.6: "Put all back" by another person and its "Undo" keep who it was,
//   also when the item was unchecked by itself in between
// - SHR-4.6: an item added checked keeps the person it names while they are on
//   the list, alone and in a batch; without one it is who adds it
// - LST-4.2: a duplicate of a shared list has no people, links or marks
// - the list's note:
//   - LST-7.1, LIM-2.3: 2,000 characters are saved and everyone on the list
//     reads them, 2,001 are 400 [Bad Request], and spaces only remove it
//   - LST-7.3, SYN-2.2: an old base is 409 [Conflict] note_changed and changes
//     nothing; with the list's own text it is 204
//   - LST-7.3: of two writes at once with one base, one is saved and one 409
// - SHR-4.3: a duplicate, a template and a change of several lists with a list
//   shared with me are 403 [Forbidden] and change nothing, my own lists of the
//   request included; nor do they make a workspace
// - SHR-4.3: the same with an ID that is also one of mine changes mine

import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import type { List, ListItem, ListWithItems } from "@szop/shared";
import { and, eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../app.ts";
import {
  categories,
  categoryOrderPositions,
  categoryOrders,
  listItems,
  listLinks,
  lists,
  templates,
  units,
  workspaces,
} from "../db/schema.ts";
import { testCatalog, testSeed } from "../test/catalog.ts";
import { testConfig } from "../test/config.ts";
import { useTestDatabase } from "../test/database.ts";
import { testRedis } from "../test/redis.ts";
import {
  addMember,
  newVisitor,
  twoWorkspaces,
  type Guest,
  type Visitor,
} from "../test/workspaces.ts";

describe("a shared list", () => {
  const database = useTestDatabase();
  let app: FastifyInstance;
  let owner: Guest;
  let editor: Guest;
  let shopper: Visitor;

  beforeEach(async () => {
    app = buildApp({
      config: testConfig(),
      db: database.db,
      catalog: testSeed,
      redis: testRedis(),
    });
    [owner, editor] = await twoWorkspaces(app, database.db, testCatalog);
    shopper = await newVisitor(app);
  });

  afterEach(async () => {
    await app.close();
  });

  // A list made on this day of the month.
  async function addList(
    { context: { workspaceId } }: Guest,
    fields: Partial<typeof lists.$inferInsert> = {},
    day = 1,
  ) {
    const id = randomUUID();
    await database.db.insert(lists).values({
      workspaceId,
      id,
      name: "List",
      createdAt: new Date(Date.UTC(2026, 5, day)),
      ...fields,
    });
    return fields.id ?? id;
  }

  async function addItem(
    { context: { workspaceId } }: Guest,
    listId: string,
    fields: Partial<typeof listItems.$inferInsert> = {},
  ) {
    const id = randomUUID();
    await database.db
      .insert(listItems)
      .values({ workspaceId, listId, id, name: "Bread", ...fields });
    return fields.id ?? id;
  }

  // The owner's list, with the editor and the shopper on it.
  async function sharedList(fields: Partial<typeof lists.$inferInsert> = {}) {
    const listId = await addList(owner, fields);
    await addMember(database.db, owner, listId, editor, "editor", {
      createdAt: new Date(Date.UTC(2026, 5, 1)),
    });
    await addMember(database.db, owner, listId, shopper, "shopper", {
      createdAt: new Date(Date.UTC(2026, 5, 2)),
    });
    return listId;
  }

  // The headers say JSON, and Fastify refuses an empty JSON body: a DELETE gets
  // `{}`.
  const send = (
    who: Visitor,
    method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
    path: string,
    payload?: object,
  ) => who.inject({ method, url: `/api${path}`, ...(payload && { payload }) });
  const open = async (who: Visitor, listId: string) =>
    (await send(who, "GET", `/lists/${listId}`)).json<ListWithItems>();
  const overview = async (who: Visitor) =>
    (await send(who, "GET", "/lists")).json<{
      lists: List[];
      hasWorkspace: boolean;
    }>();

  // Everything a request about lists could change.
  const everything = async () => ({
    lists: await database.db
      .select()
      .from(lists)
      .orderBy(lists.workspaceId, lists.id),
    items: await database.db.select().from(listItems).orderBy(listItems.id),
    templates: await database.db.select().from(templates),
    workspaces: (await database.db.select().from(workspaces)).length,
  });

  it("opens and changes one's own of two lists with one ID", async () => {
    const id = await sharedList({ name: "The owner's" });
    const itemId = await addItem(owner, id);
    await addList(editor, { id, name: "The editor's" });
    await addItem(editor, id, { id: itemId, name: "Salt" });

    expect(await open(owner, id)).toMatchObject({ name: "The owner's" });
    expect(await open(shopper, id)).toMatchObject({
      name: "The owner's",
      role: "shopper",
      items: [{ name: "Bread" }],
    });
    expect(await open(editor, id)).toMatchObject({
      name: "The editor's",
      role: "owner",
      items: [{ name: "Salt" }],
      catalog: null,
      members: [],
    });
    // A guest's own name is one Better Auth made up, so it isn't sent.
    expect((await open(editor, id)).people).toEqual([
      {
        id: editor.user.id,
        name: null,
        guestNumber: null,
        role: "owner",
        you: true,
      },
    ]);

    const ownersList = await open(owner, id);
    await send(editor, "PATCH", `/lists/${id}`, { name: "New" });
    await send(editor, "PATCH", `/lists/${id}/items/${itemId}`, {
      checked: true,
    });
    await send(editor, "POST", `/lists/${id}/items`, {
      id: randomUUID(),
      name: "Milk",
    });
    expect(await open(owner, id)).toEqual(ownersList);

    const editorsList = await open(editor, id);
    expect(editorsList).toMatchObject({ name: "New", itemCount: 2 });
    await send(shopper, "PATCH", `/lists/${id}/items/${itemId}`, {
      note: "ripe",
    });
    await send(shopper, "PATCH", `/lists/${id}/items`, {
      items: [{ id: itemId, checkedAt: "2026-06-02T10:00:00.000Z" }],
    });
    expect((await open(owner, id)).items).toMatchObject([
      { note: "ripe", checkedAt: "2026-06-02T10:00:00.000Z" },
    ]);
    expect(await open(editor, id)).toEqual(editorsList);

    await send(editor, "DELETE", `/lists/${id}/items/${itemId}`, {});
    expect(await open(editor, id)).toMatchObject({ itemCount: 1 });
    await send(editor, "DELETE", `/lists/${id}`, {});
    // Without a list of their own, the shared one opens for the editor too.
    expect(await open(editor, id)).toMatchObject({
      name: "The owner's",
      role: "editor",
      itemCount: 1,
    });
  });

  it("SHR-1.2: GET /lists holds the lists shared with me among my own", async () => {
    const shared = await sharedList({
      name: "Shared",
      templateName: "The owner's template",
      createdAt: new Date(Date.UTC(2026, 5, 2)),
    });
    await addItem(owner, shared);
    await addItem(owner, shared, { checkedAt: new Date() });
    const alone = await addList(owner, { name: "Alone" }, 5);
    const older = await addList(editor, { name: "Older" }, 1);
    const newer = await addList(editor, { name: "Newer" }, 3);
    const link = (listId: string, expiresAt: string) =>
      database.db.insert(listLinks).values({
        workspaceId: owner.context.workspaceId,
        id: randomUUID(),
        listId,
        role: "editor",
        expiresAt: new Date(expiresAt),
      });
    await link(shared, "2099-01-01T00:00:00Z");
    await link(alone, "2020-01-01T00:00:00Z");

    const ofEditor = await overview(editor);
    expect(ofEditor.lists.map(({ id, role }) => ({ id, role }))).toEqual([
      { id: newer, role: "owner" },
      { id: shared, role: "editor" },
      { id: older, role: "owner" },
    ]);
    expect(ofEditor.lists[1]).toMatchObject({
      name: "Shared",
      itemCount: 2,
      checkedCount: 1,
      members: [],
      openLinks: false,
      templateName: null,
    });

    expect((await overview(owner)).lists).toMatchObject([
      { id: alone, role: "owner", members: [], openLinks: false },
      {
        id: shared,
        role: "owner",
        members: [editor.user.id, shopper.user.id],
        openLinks: true,
        itemCount: 2,
        checkedCount: 1,
        templateName: "The owner's template",
      },
    ]);
  });

  it("SHR-1.2: leaves out a shared list with the ID of one of mine", async () => {
    const id = await sharedList({ name: "The owner's" });
    await addList(editor, { id, name: "The editor's" });

    expect((await overview(editor)).lists).toMatchObject([
      { id, name: "The editor's", role: "owner" },
    ]);
  });

  it("SHR-1.2: gives a guest without a workspace the shared lists", async () => {
    const id = await sharedList();
    await open(shopper, id);

    expect(await overview(shopper)).toMatchObject({
      lists: [{ id, role: "shopper" }],
      hasWorkspace: false,
    });
  });

  it("SHR-5.1, CAT-5.6: gives a collaborator the owner's categories, their order and the units", async () => {
    const { workspaceId } = owner.context;
    // testCatalog's two, the second inside the first.
    const [parentId, childId] = [
      "00000000-0000-5000-8000-000000000001",
      "00000000-0000-5000-8000-000000000002",
    ];
    const orderId = randomUUID();
    await database.db
      .insert(categoryOrders)
      .values({ workspaceId, id: orderId, name: "Market" });
    await database.db.insert(categoryOrderPositions).values({
      workspaceId,
      orderId,
      categoryId: childId,
      position: 7,
    });
    // Only the owner's catalog has these.
    await database.db
      .update(categories)
      .set({ name: "Cheese", position: 4, icon: "carrot" })
      .where(
        and(
          eq(categories.workspaceId, workspaceId),
          eq(categories.id, parentId),
        ),
      );
    await database.db
      .insert(units)
      .values({ workspaceId, id: randomUUID(), name: "box", step: 1000 });
    const listId = await sharedList({ categoryOrderId: orderId });

    for (const who of [editor, shopper]) {
      const { catalog, categoryOrder } = await open(who, listId);
      expect(Object.keys(catalog ?? {}).toSorted()).toEqual([
        "categories",
        "units",
      ]);
      expect(
        catalog?.categories.toSorted((a, b) => a.id.localeCompare(b.id)),
      ).toEqual([
        {
          id: parentId,
          parentId: null,
          position: 4,
          name: "Cheese",
          icon: "carrot",
          startingIcon: "cheese-wedge",
        },
        {
          id: childId,
          parentId,
          position: 0,
          name: "Milk",
          icon: null,
          startingIcon: "glass-of-milk",
        },
      ]);
      expect(catalog?.units.map((unit) => unit.name)).toEqual(["box", "l"]);
      expect(categoryOrder).toEqual({
        id: orderId,
        name: "Market",
        positions: { [childId]: 7 },
      });
    }
    expect((await open(owner, listId)).catalog).toBeNull();
  });

  it("gives the name of the list's template to the owner only", async () => {
    const listId = await sharedList({ templateName: "Every week" });

    expect((await open(owner, listId)).templateName).toBe("Every week");
    expect((await open(editor, listId)).templateName).toBeNull();
    const patched = await send(editor, "PATCH", `/lists/${listId}`, {
      sortByCategory: false,
    });
    expect(patched.json()).toMatchObject({
      sortByCategory: false,
      role: "editor",
      templateName: null,
      members: [],
    });
  });

  it("SHR-5.2: an editor's item takes only the owner's category and unit", async () => {
    const listId = await sharedList();
    const ofGuest = async ({ context: { workspaceId } }: Guest) => {
      const [categoryId, unitId] = [randomUUID(), randomUUID()];
      const name = `Of ${workspaceId}`;
      await database.db.insert(categories).values({
        workspaceId,
        id: categoryId,
        parentId: null,
        position: 9,
        name,
      });
      await database.db
        .insert(units)
        .values({ workspaceId, id: unitId, name: "jar", step: 1000 });
      return { categoryId, unitId };
    };
    const owners = await ofGuest(owner);
    const editors = await ofGuest(editor);

    const added = await send(editor, "POST", `/lists/${listId}/items`, {
      id: randomUUID(),
      name: "Jam",
      ...owners,
    });
    expect(added.statusCode).toBe(201);
    const jam = added.json<ListItem>();
    expect(jam).toMatchObject(owners);

    const before = await everything();
    for (const [field, id] of Object.entries(editors)) {
      const item = { id: randomUUID(), name: "Honey", [field]: id };
      const path = `/lists/${listId}/items`;
      const [one, batch, change] = [
        await send(editor, "POST", path, item),
        await send(editor, "POST", `${path}/batch`, { items: [item] }),
        await send(editor, "PATCH", `${path}/${jam.id}`, { [field]: id }),
      ];
      expect([one, batch, change].map((r) => r.statusCode)).toEqual([
        404, 404, 404,
      ]);
      expect(change.json()).toMatchObject({
        error: {
          code: field === "unitId" ? "unit_not_found" : "category_not_found",
        },
      });
    }
    expect(await everything()).toEqual(before);
  });

  it("SHR-4.6: a check stores who made it, and unchecking answers null", async () => {
    const listId = await sharedList();
    const itemId = await addItem(owner, listId);
    const check = async (who: Visitor, checked: boolean, list = listId) => {
      const response = await send(
        who,
        "PATCH",
        `/lists/${list}/items/${itemId}`,
        { checked },
      );
      return response.json<ListItem>().checkedBy;
    };

    expect((await open(owner, listId)).items[0]?.checkedBy).toBeNull();
    expect(await check(shopper, true)).toBe(shopper.user.id);
    expect((await open(owner, listId)).items[0]?.checkedBy).toBe(
      shopper.user.id,
    );
    expect(await check(editor, false)).toBeNull();
    expect((await open(owner, listId)).items[0]?.checkedBy).toBeNull();
    expect(await check(editor, true)).toBe(editor.user.id);

    // Nobody else is on this one.
    const alone = await addList(editor);
    await addItem(editor, alone, { id: itemId });
    expect(await check(editor, true, alone)).toBe(editor.user.id);
  });

  it('SHR-4.6: "Put all back" by another person and its "Undo" keep who checked it', async () => {
    const listId = await sharedList();
    const itemId = await addItem(owner, listId);
    await send(shopper, "PATCH", `/lists/${listId}/items/${itemId}`, {
      checked: true,
    });
    const setAll = async (checkedAt: string | null) =>
      (
        await send(editor, "PATCH", `/lists/${listId}/items`, {
          items: [{ id: itemId, checkedAt }],
        })
      ).json<{ items: ListItem[] }>().items[0]?.checkedBy;

    expect(await setAll(null)).toBeNull();
    // Unchecking the item by itself, too, leaves who it was.
    await send(editor, "PATCH", `/lists/${listId}/items/${itemId}`, {
      checked: false,
    });
    expect(await setAll("2026-06-02T10:00:00.000Z")).toBe(shopper.user.id);
  });

  it("SHR-4.6: an item added checked keeps the person it names while they are on the list", async () => {
    const listId = await sharedList();
    const stranger = await newVisitor(app);
    const checkedAt = "2026-06-02T10:00:00.000Z";
    const me = editor.user.id;
    // What is sent, and what is kept.
    const cases: [object, string | null][] = [
      [{ checkedAt }, me],
      [{ checkedAt, checkedBy: me }, me],
      [{ checkedAt, checkedBy: shopper.user.id }, shopper.user.id],
      [{ checkedAt, checkedBy: owner.user.id }, owner.user.id],
      [{ checkedAt, checkedBy: stranger.user.id }, null],
      [{ checkedAt, checkedBy: null }, null],
      [{ checkedBy: shopper.user.id }, null],
    ];
    const newItems = () =>
      cases.map(([sent]) => ({ id: randomUUID(), name: "Milk", ...sent }));
    const kept = cases.map(([, checkedBy]) => checkedBy);

    const one = [];
    for (const item of newItems()) {
      const response = await send(
        editor,
        "POST",
        `/lists/${listId}/items`,
        item,
      );
      expect(response.statusCode).toBe(201);
      one.push(response.json<ListItem>().checkedBy);
    }
    expect(one).toEqual(kept);

    const batch = await send(editor, "POST", `/lists/${listId}/items/batch`, {
      items: newItems(),
    });
    expect(
      batch.json<{ items: ListItem[] }>().items.map((item) => item.checkedBy),
    ).toEqual(kept);
    // An unchecked item keeps nobody in the table either.
    const rows = await database.db
      .select({ at: listItems.checkedAt, by: listItems.checkedBy })
      .from(listItems);
    expect(rows.filter((row) => !row.at && row.by)).toEqual([]);
  });

  it("LST-4.2: a duplicate of a shared list has no people, links or marks", async () => {
    const listId = await sharedList();
    await addItem(owner, listId, {
      checkedAt: new Date(),
      checkedBy: shopper.user.id,
    });
    await database.db.insert(listLinks).values({
      workspaceId: owner.context.workspaceId,
      id: randomUUID(),
      listId,
      role: "editor",
      expiresAt: new Date("2099-01-01T00:00:00Z"),
    });
    const id = randomUUID();

    const response = await send(owner, "POST", "/lists", {
      id,
      name: "Copy",
      sourceListId: listId,
    });
    expect(response.statusCode).toBe(201);
    expect(response.json()).toMatchObject({
      role: "owner",
      members: [],
      openLinks: false,
    });
    const copy = await open(owner, id);
    expect(copy.people.map((person) => person.role)).toEqual(["owner"]);
    expect(copy.items).toMatchObject([{ checkedAt: null, checkedBy: null }]);
    expect((await open(editor, id)).id).toBeUndefined();
  });

  // The requests that take only my own lists, for these IDs.
  const onlyOwn = (ids: [string, ...string[]]) =>
    ({
      "a duplicate": [
        "/lists",
        { id: randomUUID(), name: "Copy", sourceListId: ids[0] },
      ],
      "a template": [
        "/templates",
        { id: randomUUID(), name: "Copy", sourceListId: ids[0] },
      ],
      "delete several": ["/lists/delete", { ids }],
      "archive several": [
        "/lists/archive",
        { lists: ids.map((id) => ({ id })) },
      ],
      "unarchive several": ["/lists/unarchive", { ids }],
      "a saved order on several": [
        "/lists/category-order",
        { ids, categoryOrderId: null },
      ],
    }) satisfies Record<string, [string, object]>;
  const kinds = [
    "a duplicate",
    "a template",
    "delete several",
    "archive several",
    "unarchive several",
    "a saved order on several",
  ] as const;

  it.each(kinds)(
    "SHR-4.3: %s with a list shared with me is 403 and changes nothing",
    async (kind) => {
      const { workspaceId } = editor.context;
      const orderId = randomUUID();
      await database.db
        .insert(categoryOrders)
        .values({ workspaceId, id: orderId, name: "Market" });
      const shared = await sharedList();
      const [mine, archived] = [
        await addList(editor, { categoryOrderId: orderId }),
        await addList(editor, { archivedAt: new Date() }),
      ];
      const before = await everything();

      // The shared one first, since a copy has a single source.
      const [path, body] = onlyOwn([shared, mine, archived])[kind];
      for (const who of [editor, shopper]) {
        const response = await send(who, "POST", path, body);
        expect(response.statusCode).toBe(403);
        expect(response.json()).toMatchObject({
          error: { code: "forbidden", message: "Forbidden" },
        });
        expect(await everything()).toEqual(before);
      }
    },
  );

  it.each(kinds)(
    "SHR-4.3: %s with an ID that is also one of mine takes mine",
    async (kind) => {
      const id = await sharedList({ name: "The owner's" });
      await addList(editor, { id, name: "The editor's" });
      const ofOwner = () =>
        database.db
          .select()
          .from(lists)
          .where(eq(lists.workspaceId, owner.context.workspaceId));
      const before = await ofOwner();

      const [path, body] = onlyOwn([id])[kind];
      const response = await send(editor, "POST", path, body);
      expect([201, 204]).toContain(response.statusCode);
      expect(await ofOwner()).toEqual(before);
    },
  );

  const putNote = (
    who: Visitor,
    listId: string,
    note: string | null,
    base: string | null,
  ) => send(who, "PUT", `/lists/${listId}/note`, { note, base });
  const noteChanged = { error: { code: "note_changed" } };

  it("LST-7.1, LIM-2.3: saves a note of 2,000 characters, not of 2,001", async () => {
    const id = await sharedList();
    expect((await open(owner, id)).note).toBeNull();
    const note = "a".repeat(2000);
    expect((await putNote(shopper, id, note, null)).statusCode).toBe(204);
    for (const who of [owner, editor, shopper]) {
      expect((await open(who, id)).note).toBe(note);
    }
    const long = await putNote(owner, id, `${note}a`, note);
    expect(long.statusCode).toBe(400);
    expect((await open(owner, id)).note).toBe(note);
    expect((await putNote(owner, id, "  \n ", note)).statusCode).toBe(204);
    expect((await open(owner, id)).note).toBeNull();
  });

  it("LST-7.3, SYN-2.2: an old base changes nothing, unless the list has the text already", async () => {
    const id = await sharedList({ note: "Aisle 3" });
    const before = await everything();
    for (const base of [null, "Aisle 2", "Aisle 3 "]) {
      const refused = await putNote(editor, id, "Aisle 4", base);
      expect(refused.statusCode, String(base)).toBe(409);
      expect(refused.json()).toMatchObject(noteChanged);
    }
    expect(await everything()).toEqual(before);
    expect((await putNote(editor, id, "Aisle 3", null)).statusCode).toBe(204);
    expect((await open(owner, id)).note).toBe("Aisle 3");
  });

  it("LST-7.3: of two writes at once with one base, one is saved and one 409", async () => {
    let base: string | null = null;
    const id = await sharedList();
    for (let round = 0; round < 5; round++) {
      const notes = [`owner ${String(round)}`, `editor ${String(round)}`];
      const answers = await Promise.all([
        putNote(owner, id, notes[0] ?? "", base),
        putNote(editor, id, notes[1] ?? "", base),
      ]);
      const statuses = answers.map((answer) => answer.statusCode);
      expect(statuses.toSorted()).toEqual([204, 409]);
      base = (await open(owner, id)).note;
      expect(base).toBe(notes[statuses.indexOf(204)]);
    }
  });
});
