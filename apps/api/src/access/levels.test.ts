// What is tested: who may do what on a list, through the real app: every route
// that reads or changes one list, for the owner, an editor, a shopper, a
// person taken off the list and a stranger.
//
// Cases:
// - SHR-4.4: each route on an open list answers by the person's level, 403
//   forbidden for a level too low and 404 for the removed and the stranger;
//   the routes of sharing with accounts, as a guest is refused before them
// - SHR-4.5: the same on an archived list: a change is 409 list_archived, and
//   reading works for everyone on it
// - a refused request changes no list, item or template
//
// A new route of one list is a new row of `routes`.

import { randomUUID } from "node:crypto";
import type { FastifyInstance, InjectOptions } from "fastify";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../app.ts";
import {
  listItems,
  listLinks,
  listMembers,
  lists,
  templates,
  users,
} from "../db/schema.ts";
import { testCatalog } from "../test/catalog.ts";
import { testConfig } from "../test/config.ts";
import { useTestDatabase } from "../test/database.ts";
import { testRedis } from "../test/redis.ts";
import { fakeEmail } from "../test/registration.ts";
import {
  addMember,
  newVisitor,
  twoWorkspaces,
  type Guest,
  type Visitor,
} from "../test/workspaces.ts";

interface Route {
  what: string;
  method: InjectOptions["method"];
  // Under /api, for the list, its one item, its editor and its invitation.
  url: (
    listId: string,
    itemId: string,
    editorId: string,
    invitationId: string,
  ) => string;
  // A route of sharing: all five have accounts, since a guest is refused
  // before the list is looked up.
  account?: true;
  body?: (listId: string, itemId: string) => object;
  // The answers for the owner, an editor and a shopper; anyone else gets 404.
  open: [number, number, number];
  archived: [number, number, number];
}

const list = (listId: string) => `/lists/${listId}`;
const items = (listId: string) => `/lists/${listId}/items`;
const item = (listId: string, itemId: string) =>
  `/lists/${listId}/items/${itemId}`;

// A list's own fields, which only the owner changes (SHR-4.3).
const ownerPatch = (what: string, body: object): Route => ({
  what: `PATCH a list: ${what}`,
  method: "PATCH",
  url: list,
  body: () => body,
  open: [200, 403, 403],
  archived: [409, 403, 403],
});

const itemPatch = (
  body: object,
  open: Route["open"],
  archived: Route["archived"],
): Route => ({
  what: `PATCH an item: ${Object.keys(body).join(" and ")}`,
  method: "PATCH",
  url: item,
  body: () => body,
  open,
  archived,
});

const routes: Route[] = [
  {
    what: "GET a list",
    method: "GET",
    url: list,
    open: [200, 200, 200],
    archived: [200, 200, 200],
  },
  {
    what: "PATCH a list: only sortByCategory",
    method: "PATCH",
    url: list,
    body: () => ({ sortByCategory: false }),
    open: [200, 200, 403],
    archived: [409, 409, 403],
  },
  ownerPatch("the name", { name: "New" }),
  ownerPatch("the currency", { currency: "PLN" }),
  ownerPatch("the categories order", { categoryOrderId: null }),
  ownerPatch("archiving", { archived: true }),
  ownerPatch("sortByCategory with another field", {
    sortByCategory: false,
    name: "New",
  }),
  ownerPatch("unarchiving with another field", {
    archived: false,
    name: "New",
  }),
  {
    ...ownerPatch("only unarchiving", { archived: false }),
    archived: [200, 403, 403],
  },
  {
    what: "DELETE a list",
    method: "DELETE",
    url: list,
    open: [204, 403, 403],
    archived: [204, 403, 403],
  },
  {
    what: "PATCH the items: put back",
    method: "PATCH",
    url: items,
    body: (_, id) => ({ items: [{ id, checkedAt: null }] }),
    open: [200, 200, 200],
    archived: [409, 409, 409],
  },
  itemPatch({ checked: true }, [200, 200, 200], [409, 409, 409]),
  itemPatch({ note: "ripe" }, [200, 200, 200], [409, 409, 409]),
  itemPatch({ checked: true, note: "ripe" }, [200, 200, 200], [409, 409, 409]),
  itemPatch({ note: "ripe", noteBase: null }, [200, 200, 200], [409, 409, 409]),
  {
    what: "PUT the note",
    method: "PUT",
    url: (listId) => `${list(listId)}/note`,
    body: () => ({ note: "Aisle 3", base: null }),
    open: [204, 204, 204],
    archived: [409, 409, 409],
  },
  itemPatch({ quantity: 2000 }, [200, 200, 403], [409, 409, 403]),
  itemPatch({ checked: true, name: "New" }, [200, 200, 403], [409, 409, 403]),
  {
    what: "POST an item",
    method: "POST",
    url: items,
    body: () => ({ id: randomUUID(), name: "Milk" }),
    open: [201, 201, 403],
    archived: [409, 409, 403],
  },
  {
    what: "POST a batch of items",
    method: "POST",
    url: (listId) => `${items(listId)}/batch`,
    body: () => ({ items: [{ id: randomUUID(), name: "Milk" }] }),
    open: [201, 201, 403],
    archived: [409, 409, 403],
  },
  {
    what: "POST an increase",
    method: "POST",
    url: (listId, id) => `${item(listId, id)}/increase`,
    body: () => ({ by: 1000 }),
    open: [200, 200, 403],
    archived: [409, 409, 403],
  },
  {
    what: "DELETE an item",
    method: "DELETE",
    url: item,
    open: [204, 204, 403],
    archived: [409, 409, 403],
  },
  {
    what: "POST a duplicate",
    method: "POST",
    url: () => "/lists",
    body: (sourceListId) => ({ id: randomUUID(), name: "Copy", sourceListId }),
    open: [201, 403, 403],
    archived: [201, 403, 403],
  },
  {
    what: "POST a template of the list",
    method: "POST",
    url: () => "/templates",
    body: (sourceListId) => ({
      id: randomUUID(),
      name: randomUUID(),
      sourceListId,
    }),
    open: [201, 403, 403],
    archived: [201, 403, 403],
  },
];

const sharing = (
  what: string,
  method: Route["method"],
  url: Route["url"],
  open: Route["open"],
  archived: Route["archived"],
  body?: Route["body"],
): Route => ({ what, method, url, open, archived, body, account: true });

const invitation = () => ({ email: "new@example.com", role: "shopper" });

routes.push(
  sharing(
    "GET the sharing",
    "GET",
    (id) => `${list(id)}/sharing`,
    [200, 403, 403],
    [200, 403, 403],
  ),
  sharing(
    "PUT a link",
    "PUT",
    (id) => `${list(id)}/links/editor`,
    [200, 403, 403],
    [409, 403, 403],
  ),
  sharing(
    "DELETE a link",
    "DELETE",
    (id) => `${list(id)}/links/editor`,
    [204, 403, 403],
    [204, 403, 403],
  ),
  sharing(
    "POST an invitation",
    "POST",
    (id) => `${list(id)}/invitations`,
    [201, 403, 403],
    [409, 403, 403],
    invitation,
  ),
  sharing(
    "POST a resend",
    "POST",
    (id, _item, _editor, sent) => `${list(id)}/invitations/${sent}/resend`,
    [200, 403, 403],
    [409, 403, 403],
  ),
  sharing(
    "DELETE an invitation",
    "DELETE",
    (id, _item, _editor, sent) => `${list(id)}/invitations/${sent}`,
    [204, 403, 403],
    [204, 403, 403],
  ),
  sharing(
    "PATCH a person",
    "PATCH",
    (id, _item, editor) => `${list(id)}/people/${editor}`,
    [204, 403, 403],
    [409, 403, 403],
    () => ({ role: "shopper" }),
  ),
  sharing(
    "DELETE a person",
    "DELETE",
    (id, _item, editor) => `${list(id)}/people/${editor}`,
    [204, 403, 403],
    [204, 403, 403],
  ),
  {
    what: "DELETE myself from the people",
    method: "DELETE",
    url: (id) => `${list(id)}/people/me`,
    open: [403, 204, 204],
    archived: [403, 204, 204],
  },
);

const refusals: Record<number, { code: string; message?: string }> = {
  403: { code: "forbidden", message: "Forbidden" },
  404: { code: "not_found", message: "Not found" },
  409: { code: "list_archived" },
};

describe("a list's routes by level", () => {
  const database = useTestDatabase();
  let app: FastifyInstance;
  let owner: Guest;
  let people: Record<
    "owner" | "editor" | "shopper" | "removed" | "stranger",
    Visitor
  >;

  beforeEach(async () => {
    app = buildApp({
      config: testConfig(),
      db: database.db,
      catalog: testCatalog,
      redis: testRedis(),
      email: fakeEmail().sender,
    });
    // The editor has a workspace of their own, the others have none.
    const [one, editor] = await twoWorkspaces(app, database.db, testCatalog);
    owner = one;
    people = {
      owner,
      editor,
      shopper: await newVisitor(app),
      removed: await newVisitor(app),
      stranger: await newVisitor(app),
    };
  });

  afterEach(async () => {
    await app.close();
  });

  // The owner's list with one item, shared with the editor and the shopper.
  async function sharedList(archived: boolean) {
    const { workspaceId } = owner.context;
    const [listId, itemId] = [randomUUID(), randomUUID()];
    await database.db.insert(lists).values({
      workspaceId,
      id: listId,
      name: "Shared",
      archivedAt: archived ? new Date() : null,
    });
    await database.db
      .insert(listItems)
      .values({ workspaceId, listId, id: itemId, name: "Bread" });
    await addMember(database.db, owner, listId, people.editor, "editor");
    await addMember(database.db, owner, listId, people.shopper, "shopper");
    await addMember(database.db, owner, listId, people.removed, "editor");
    await database.db
      .delete(listMembers)
      .where(eq(listMembers.userId, people.removed.user.id));
    const [sent] = await database.db
      .insert(listLinks)
      .values({
        workspaceId,
        listId,
        role: "editor",
        email: "kuba@example.com",
        expiresAt: new Date(Date.now() + 60_000),
      })
      .returning({ id: listLinks.id });
    return { listId, itemId, invitationId: sent?.id ?? "" };
  }

  const everything = async () => ({
    lists: await database.db.select().from(lists).orderBy(lists.id),
    items: await database.db.select().from(listItems).orderBy(listItems.id),
    templates: await database.db.select().from(templates),
    members: await database.db
      .select()
      .from(listMembers)
      .orderBy(listMembers.listId, listMembers.userId),
    links: await database.db.select().from(listLinks).orderBy(listLinks.id),
  });

  // One request of each person, on a list of its own.
  async function answers(route: Route, archived: boolean) {
    const statuses: Record<string, number> = {};
    if (route.account) {
      for (const { user } of Object.values(people)) {
        await database.db
          .update(users)
          .set({ isAnonymous: false })
          .where(eq(users.id, user.id));
      }
    }
    for (const [who, person] of Object.entries(people)) {
      const { listId, itemId, invitationId } = await sharedList(archived);
      const before = await everything();
      const response = await person.inject({
        method: route.method,
        url: `/api${route.url(listId, itemId, people.editor.user.id, invitationId)}`,
        // The headers say JSON, and Fastify refuses an empty JSON body.
        ...(route.method !== "GET" && {
          payload: route.body?.(listId, itemId) ?? {},
        }),
      });
      statuses[who] = response.statusCode;
      if (response.statusCode >= 400) {
        expect(response.json(), who).toMatchObject({
          error: refusals[response.statusCode],
        });
        expect(await everything(), who).toEqual(before);
      }
    }
    return statuses;
  }

  const expected = ([owner, editor, shopper]: Route["open"]) => ({
    owner,
    editor,
    shopper,
    removed: 404,
    stranger: 404,
  });

  it.each(routes)("SHR-4.4: $what, on an open list", async (route) => {
    expect(await answers(route, false)).toEqual(expected(route.open));
  });

  it.each(routes)("SHR-4.5: $what, on an archived list", async (route) => {
    expect(await answers(route, true)).toEqual(expected(route.archived));
  });
});
