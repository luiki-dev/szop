// What is tested: that every route which changes something a list's people see
// tells them, by walking the app's own route table: each route that is not a
// read is here, either with the change it announces or with the reason it is
// quiet (PH-32 spec, 2.6, point 7).
//
// Cases:
// - names every route of the app that is not a read, and no other
// - each announcing route sends one event for its change
// - a guest's discarded lists are announced to the account
// - a repeated creation announces nothing

import { randomUUID } from "node:crypto";
import type { FastifyInstance, InjectOptions } from "fastify";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../app.ts";
import { users } from "../db/schema.ts";
import { sameOrigin } from "../test/auth.ts";
import { testCatalog } from "../test/catalog.ts";
import { openChanges } from "../test/changes.ts";
import { testConfig } from "../test/config.ts";
import { useTestDatabase } from "../test/database.ts";
import { guestThenAccount } from "../test/guest-then-account.ts";
import {
  fakeEmail,
  signInRequest,
  verifiedAccount,
} from "../test/registration.ts";
import { testRedis } from "../test/redis.ts";
import {
  addMember,
  newVisitor,
  twoWorkspaces,
  type Guest,
  type Visitor,
} from "../test/workspaces.ts";

const ownCatalog = "one's own catalog; a list's screen reads it when it opens";
const ownTemplates = "one's own templates; nobody else sees them";
const ownContacts =
  "one's own contacts; the browser that changes one asks again";

// Routes that change nothing a list's people see, each with why.
const quiet: Record<string, string> = {
  "POST /api/auth/*": "sessions; a login's move of memberships",
  "POST /api/password/forgot": "an email",
  "POST /api/password/reset": "a password",
  "POST /api/password/reset/check": "reads",
  "POST /api/registration/resend": "an email",
  "POST /api/account/password": "a password",
  "PATCH /api/workspace": "the currency of new lists",
  "PUT /api/language": "one's own language",
  "POST /api/contacts": ownContacts,
  "PATCH /api/contacts/:id": ownContacts,
  "DELETE /api/contacts/:id": ownContacts,
  "POST /api/catalog/categories": ownCatalog,
  "PATCH /api/catalog/categories/:id": ownCatalog,
  "DELETE /api/catalog/categories/:id": ownCatalog,
  "PUT /api/catalog/categories/order": ownCatalog,
  "PUT /api/catalog/categories/positions": ownCatalog,
  "POST /api/catalog/orders": ownCatalog,
  "PATCH /api/catalog/orders/:id": ownCatalog,
  "DELETE /api/catalog/orders/:id": ownCatalog,
  "POST /api/catalog/products": ownCatalog,
  "PATCH /api/catalog/products/:id": ownCatalog,
  "DELETE /api/catalog/products/:id": ownCatalog,
  "POST /api/catalog/starting-language": ownCatalog,
  "POST /api/catalog/units": ownCatalog,
  "PATCH /api/catalog/units/:id": ownCatalog,
  "DELETE /api/catalog/units/:id": ownCatalog,
  "POST /api/templates": ownTemplates,
  "PATCH /api/templates/:id": ownTemplates,
  "DELETE /api/templates/:id": ownTemplates,
  "POST /api/templates/delete": ownTemplates,
  "POST /api/templates/:templateId/items": ownTemplates,
  "POST /api/templates/:templateId/items/batch": ownTemplates,
  "PATCH /api/templates/:templateId/items/:id": ownTemplates,
  "DELETE /api/templates/:templateId/items/:id": ownTemplates,
};

// A request that changes something, who watches, and what they are told.
interface Change {
  watch: string;
  send(): Promise<{ statusCode: number; body: string }>;
  list: string | null;
}

describe("the announcing routes", () => {
  const database = useTestDatabase();
  let app: FastifyInstance;
  let routes: string[];
  let fake: ReturnType<typeof fakeEmail>;
  let ada: Guest;
  let bob: Visitor;
  let party: string;
  let trip: string;
  let item: string;

  beforeEach(async () => {
    fake = fakeEmail();
    routes = [];
    app = buildApp({
      config: testConfig(),
      db: database.db,
      catalog: testCatalog,
      redis: testRedis(),
      email: fake.sender,
      breachFetch: () => Promise.resolve(new Response("")),
    });
    app.addHook("onRoute", (route) => {
      for (const method of [route.method].flat()) {
        if (["GET", "HEAD", "OPTIONS"].includes(method)) continue;
        routes.push(`${method} ${route.url}`);
      }
    });
    await app.ready();
    [ada] = await twoWorkspaces(app, database.db, testCatalog);
    await database.db
      .update(users)
      .set({ name: "Ada", isAnonymous: false, email: "ada@live.example" })
      .where(eq(users.id, ada.user.id));
    bob = await newVisitor(app);
    party = randomUUID();
    trip = randomUUID();
    item = randomUUID();
    await ok(ada, "POST", "/api/lists", { id: party, name: "Party" });
    await ok(ada, "POST", "/api/lists", { id: trip, name: "Trip" });
    await ok(ada, "POST", `/api/lists/${party}/items`, {
      id: item,
      name: "Milk",
    });
    await addMember(database.db, ada, party, bob, "editor");
  });

  afterEach(async () => {
    await app.close();
  });

  async function ok(
    who: Visitor,
    method: InjectOptions["method"],
    url: string,
    payload?: object,
  ) {
    const response = await who.inject({ method, url, payload });
    expect(response.statusCode, response.body).toBeLessThan(300);
    return response;
  }

  // A change by a member of Party, watched by the editor or the owner.
  const by = (
    who: Visitor,
    method: InjectOptions["method"],
    url: string,
    payload: object | undefined,
    list: string | null,
    watch: Visitor = bob,
  ): Change => ({
    watch: watch.cookie,
    send: () => who.inject({ method, url, payload: payload ?? {} }),
    list,
  });

  const items = () => `/api/lists/${party}/items`;

  async function linkToken(): Promise<string> {
    const response = await ok(
      ada,
      "PUT",
      `/api/lists/${trip}/links/editor`,
      {},
    );
    const { url } = response.json<{ url: string }>();
    return new URL(url).searchParams.get("token") ?? "";
  }

  async function invitation(): Promise<string> {
    const response = await ok(ada, "POST", `/api/lists/${party}/invitations`, {
      email: "cat@live.example",
      role: "editor",
    });
    return response.json<{ id: string }>().id;
  }

  const cookieOf = (response: { cookies: { name: string; value: string }[] }) =>
    response.cookies.map((c) => `${c.name}=${c.value}`).join("; ");

  const announces: Record<string, () => Promise<Change> | Change> = {
    "POST /api/lists": () => {
      const id = randomUUID();
      return by(ada, "POST", "/api/lists", { id, name: "New" }, id, ada);
    },
    "PATCH /api/lists/:id": () =>
      by(ada, "PATCH", `/api/lists/${party}`, { name: "Feast" }, party),
    "PUT /api/lists/:id/note": () =>
      by(
        bob,
        "PUT",
        `/api/lists/${party}/note`,
        { note: "Cake", base: null },
        party,
      ),
    "DELETE /api/lists/:id": () =>
      by(ada, "DELETE", `/api/lists/${party}`, undefined, party),
    "POST /api/lists/delete": () =>
      by(ada, "POST", "/api/lists/delete", { ids: [party, trip] }, null),
    "POST /api/lists/archive": () =>
      by(
        ada,
        "POST",
        "/api/lists/archive",
        {
          lists: [party, trip].map((id) => ({
            id,
            archivedAt: "2026-01-01T10:00:00.000Z",
          })),
        },
        null,
      ),
    "POST /api/lists/unarchive": async () => {
      await ok(ada, "POST", "/api/lists/archive", {
        lists: [{ id: party, archivedAt: "2026-01-01T10:00:00.000Z" }],
      });
      return by(ada, "POST", "/api/lists/unarchive", { ids: [party] }, party);
    },
    "POST /api/lists/currency": () =>
      by(ada, "POST", "/api/lists/currency", { currency: "PLN" }, null),
    "POST /api/lists/category-order": () =>
      by(
        ada,
        "POST",
        "/api/lists/category-order",
        { ids: [party], categoryOrderId: null },
        party,
      ),
    "POST /api/lists/:listId/items": () =>
      by(bob, "POST", items(), { id: randomUUID(), name: "Bread" }, party, ada),
    "POST /api/lists/:listId/items/batch": () =>
      by(
        ada,
        "POST",
        `${items()}/batch`,
        { items: [{ id: randomUUID(), name: "Eggs" }] },
        party,
      ),
    "PATCH /api/lists/:listId/items": () =>
      by(
        ada,
        "PATCH",
        items(),
        { items: [{ id: item, checkedAt: "2026-01-01T10:00:00.000Z" }] },
        party,
      ),
    "POST /api/lists/:listId/items/:id/increase": () =>
      by(ada, "POST", `${items()}/${item}/increase`, { by: 1 }, party),
    "PATCH /api/lists/:listId/items/:id": () =>
      by(ada, "PATCH", `${items()}/${item}`, { checked: true }, party),
    "DELETE /api/lists/:listId/items/:id": () =>
      by(ada, "DELETE", `${items()}/${item}`, undefined, party),
    "PUT /api/lists/:id/links/:role": () =>
      by(ada, "PUT", `/api/lists/${party}/links/shopper`, {}, party),
    "DELETE /api/lists/:id/links/:role": () =>
      by(ada, "DELETE", `/api/lists/${party}/links/editor`, undefined, party),
    "POST /api/lists/:id/invitations": () =>
      by(
        ada,
        "POST",
        `/api/lists/${party}/invitations`,
        { email: "cat@live.example", role: "editor" },
        party,
      ),
    "POST /api/lists/:id/invitations/:invitationId/resend": async () => {
      const id = await invitation();
      return by(
        ada,
        "POST",
        `/api/lists/${party}/invitations/${id}/resend`,
        {},
        party,
      );
    },
    "DELETE /api/lists/:id/invitations/:invitationId": async () => {
      const id = await invitation();
      return by(
        ada,
        "DELETE",
        `/api/lists/${party}/invitations/${id}`,
        undefined,
        party,
      );
    },
    "PATCH /api/lists/:id/people/:userId": () =>
      by(
        ada,
        "PATCH",
        `/api/lists/${party}/people/${bob.user.id}`,
        { role: "shopper" },
        party,
      ),
    "DELETE /api/lists/:id/people/:userId": () =>
      by(
        ada,
        "DELETE",
        `/api/lists/${party}/people/${bob.user.id}`,
        undefined,
        party,
      ),
    "DELETE /api/lists/:id/people/me": () =>
      by(bob, "DELETE", `/api/lists/${party}/people/me`, undefined, party, ada),
    "POST /api/join": async () => {
      const token = await linkToken();
      return by(bob, "POST", "/api/join", { token, name: "Bob" }, trip, ada);
    },
    "PATCH /api/account": () =>
      by(ada, "PATCH", "/api/account", { displayName: "Adele" }, null),
    "POST /api/account/delete": async () => {
      const account = await verifiedAccount(app, fake);
      const cookie = cookieOf(await signInRequest(app, account));
      return {
        watch: cookie,
        list: null,
        send: () =>
          app.inject({
            method: "POST",
            url: "/api/account/delete",
            headers: { ...sameOrigin, cookie },
            payload: { password: account.password },
          }),
      };
    },
    "DELETE /api/guest": () =>
      by(bob, "DELETE", "/api/guest", undefined, null, ada),
    "POST /api/import": async () => {
      const { cookie, guest } = await guestThenAccount(app, database.db, fake);
      return {
        watch: cookie,
        list: null,
        send: () =>
          app.inject({
            method: "POST",
            url: "/api/import",
            headers: { ...sameOrigin, cookie },
            payload: { listIds: guest.listIds, templateIds: [] },
          }),
      };
    },
    "POST /api/import/discard": async () => {
      const { cookie } = await guestThenAccount(app, database.db, fake);
      return {
        watch: cookie,
        list: null,
        send: () =>
          app.inject({
            method: "POST",
            url: "/api/import/discard",
            headers: { ...sameOrigin, cookie },
            payload: {},
          }),
      };
    },
  };

  it("names every route of the app that is not a read, and no other", () => {
    const named = [...Object.keys(announces), ...Object.keys(quiet)];
    expect(routes.toSorted()).toEqual(named.toSorted());
  });

  it.each(Object.keys(announces))("announces %s", async (route) => {
    const change = await announces[route]?.();
    if (!change) throw new Error(`No change for ${route}`);
    const stream = await openChanges(app, change.watch);

    const response = await change.send();

    expect(response.statusCode, response.body).toBeLessThan(300);
    await vi.waitFor(() => {
      expect(stream.changes()).toEqual([change.list]);
    });
  });

  it("announces nothing for a repeated creation", async () => {
    const stream = await openChanges(app, ada.cookie);
    await ok(ada, "POST", "/api/lists", { id: party, name: "Party" });
    await ok(ada, "POST", items(), { id: item, name: "Milk" });
    await ok(ada, "PATCH", `/api/lists/${trip}`, { name: "Marker" });

    await vi.waitFor(() => {
      expect(stream.changes()).toEqual([trip]);
    });
  });
});
