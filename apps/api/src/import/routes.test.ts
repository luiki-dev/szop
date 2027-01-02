// What is tested: the route GET /api/import (routes.ts): what is offered for
// import, and to whom.
//
// Cases:
// - the import routes:
//   - ACC-4.1: GET /api/import answers the guest's lists with item counts and
//     the account's count
//   - ACC-4.10: ownProductCount, through the real routes:
//     - a fresh copy of the seed counts 0
//     - a first write that is a POST of a product counts 1
//     - ACC-4.11: a changed seed product, or one the account added too, counts
//       only under a name the account lacks
//     - an added and a changed product count 2, and a removed one is not
//       counted
//     - a seed product removed and brought back with Undo counts 0
//     - ACC-4.12: a starting product counts neither after a change of the
//       starting catalog's language nor in an account of another language
//   - ACC-4.10: ownCategoryCount and ownUnitCount, through the real routes:
//     - a fresh copy counts 0 and 0
//     - CAT-5.7: a changed icon alone counts the category as own
//     - an added and a renamed category count 2, an added unit counts 1
//   - ACC-4.1: the summary lists the guest's templates and counts its saved
//     orders
//   - ACC-4.1: a guest with only templates or only own products is asked; one
//     with only saved orders is not
//   - ACC-4.1: GET /api/import answers 204 for a guest without lists, a guest
//     that never wrote, and a sign-in without a guest
//   - ACC-4.1: GET /api/import answers 204 for a guest whose lists were all
//     deleted
//   - ACC-4.1: GET /api/import answers 204 when the recorded user is not an
//     anonymous guest
//   - a converted guest's lists are not offered
//   - GET /api/import answers 401 without a session and 404 for a guest's
//     session
//   - ACC-5.2: an import leaves the account's currency as it was
//   - two browsers with their own guests each see their own guest's lists

import { randomUUID } from "node:crypto";
import { importSummarySchema } from "@szop/shared";
import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../app.ts";
import { sameOrigin, signIn } from "../test/auth.ts";
import { testCatalog, testSeed } from "../test/catalog.ts";
import { testConfig } from "../test/config.ts";
import { useTestDatabase } from "../test/database.ts";
import { guestThenAccount } from "../test/guest-then-account.ts";
import {
  fakeEmail,
  signInRequest,
  verifiedAccount,
} from "../test/registration.ts";
import { testRedis } from "../test/redis.ts";

// Any message with a word in it: the body's message is for people to read.
const someText = expect.stringMatching(/\S/) as string;

describe("the import routes", () => {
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

  const get = (cookie?: string) =>
    app.inject({
      method: "GET",
      url: "/api/import",
      headers: cookie ? { cookie } : {},
    });

  it("ACC-4.1: GET /api/import answers the guest's lists with item counts and the account's count", async () => {
    const { cookie, guest } = await guestThenAccount(app, database.db, fake, {
      itemCounts: [2, 0],
    });
    // The account's own list is not part of the answer.
    await app.inject({
      method: "POST",
      url: "/api/lists",
      headers: {
        "sec-fetch-site": "same-origin",
        origin: testConfig().appOrigin,
        "content-type": "application/json",
        cookie,
      },
      payload: { id: crypto.randomUUID(), name: "Mine" },
    });

    // Distinct creation times, so the order does not depend on the clock.
    await database.db.execute(sql`UPDATE lists SET created_at = CASE id
      WHEN ${guest.listIds[0]} THEN '2026-01-01T10:00:00Z'::timestamptz
      ELSE '2026-01-02T10:00:00Z'::timestamptz END
      WHERE id IN (${guest.listIds[0]}, ${guest.listIds[1]})`);

    const response = await get(cookie);

    expect(response.statusCode).toBe(200);
    const body = importSummarySchema.parse(response.json());
    expect(body).toEqual({
      lists: [
        { id: guest.listIds[1], name: "Guest list 1", itemCount: 0 },
        { id: guest.listIds[0], name: "Guest list 0", itemCount: 2 },
      ],
      ownProductCount: 0,
      ownCategoryCount: 0,
      ownUnitCount: 0,
      templates: [],
      ownOrderCount: 0,
    });
  });

  describe("ACC-4.1: templates, own products and saved orders", () => {
    // A guest without lists whose workspace holds what `fill` puts there, and
    // an account that signed in with its cookie.
    async function guestWithout(
      fill: (ws: string) => ReturnType<typeof sql>[],
    ) {
      const { cookie, guest } = await guestThenAccount(app, database.db, fake, {
        itemCounts: [],
      });
      await app.inject({
        method: "POST",
        url: "/api/catalog/products",
        headers: { ...sameOrigin, cookie: guest.cookie },
        payload: { id: randomUUID(), name: "Oat drink" },
      });
      const ws = (
        await database.db.execute<{ id: string }>(
          sql`SELECT id FROM workspaces WHERE user_id = ${guest.userId}`,
        )
      ).rows[0]?.id;
      await database.db.execute(
        sql`DELETE FROM products WHERE workspace_id = ${ws}`,
      );
      for (const query of fill(ws ?? "")) await database.db.execute(query);
      return get(cookie);
    }

    it("the summary lists the guest's templates, newest first, and counts its saved orders", async () => {
      const [t1, t2] = [randomUUID(), randomUUID()];
      const response = await guestWithout((ws) => [
        sql`INSERT INTO templates (workspace_id, id, name, created_at) VALUES (${ws}, ${t1}, 'Old', '2026-01-01T10:00:00Z'), (${ws}, ${t2}, 'New', '2026-01-02T10:00:00Z')`,
        sql`INSERT INTO template_items (workspace_id, id, template_id, name) VALUES (${ws}, ${randomUUID()}, ${t1}, 'a'), (${ws}, ${randomUUID()}, ${t1}, 'b')`,
        sql`INSERT INTO category_orders (workspace_id, id, name) VALUES (${ws}, ${randomUUID()}, 'Lidl')`,
      ]);

      expect(response.statusCode).toBe(200);
      expect(importSummarySchema.parse(response.json())).toMatchObject({
        lists: [],
        templates: [
          { id: t2, name: "New", itemCount: 0 },
          { id: t1, name: "Old", itemCount: 2 },
        ],
        ownOrderCount: 1,
      });
    });

    it("a guest with only own products is asked", async () => {
      const guestCookie = await signIn(app);
      await app.inject({
        method: "POST",
        url: "/api/catalog/products",
        headers: { ...sameOrigin, cookie: guestCookie },
        payload: { id: randomUUID(), name: "Oat drink" },
      });
      const account = await verifiedAccount(app, fake);
      const signedIn = await signInRequest(app, account, {
        cookie: guestCookie,
      });
      const cookie = signedIn.cookies
        .map((c) => `${c.name}=${c.value}`)
        .join("; ");

      const response = await get(cookie);

      expect(response.statusCode).toBe(200);
      expect(importSummarySchema.parse(response.json())).toMatchObject({
        lists: [],
        templates: [],
        ownProductCount: 1,
      });
    });

    it("a guest with only saved orders is not asked", async () => {
      const response = await guestWithout((ws) => [
        sql`INSERT INTO category_orders (workspace_id, id, name) VALUES (${ws}, ${randomUUID()}, 'Lidl')`,
      ]);

      expect(response.statusCode).toBe(204);
    });
  });

  describe("ACC-4.10: ownProductCount, through the real routes", () => {
    const seedId = testCatalog.products[0]?.id ?? "";
    const otherSeedId = testCatalog.products[1]?.id ?? "";

    // A guest that writes with `first` before any list, then makes a list,
    // and an account that signs in with the guest's cookie.
    async function guestWho(first: (write: Write) => Promise<void>) {
      const guestCookie = await signIn(app);
      const write: Write = (method, url, payload) =>
        app.inject({
          method,
          url,
          // No body, so no JSON content type (Fastify refuses an empty one).
          headers: {
            ...sameOrigin,
            cookie: guestCookie,
            ...(payload ? {} : { "content-type": undefined }),
          },
          payload,
        });
      await first(write);
      await write("POST", "/api/lists", { id: randomUUID(), name: "Mine" });
      const account = await verifiedAccount(app, fake);
      const signedIn = await signInRequest(app, account, {
        cookie: guestCookie,
      });
      const cookie = signedIn.cookies
        .map((c) => `${c.name}=${c.value}`)
        .join("; ");
      return {
        write,
        summary: async () =>
          importSummarySchema.parse((await get(cookie)).json()),
        addToAccount: (payload: object) =>
          app.inject({
            method: "POST",
            url: "/api/catalog/products",
            headers: { ...sameOrigin, cookie },
            payload,
          }),
        count: async () =>
          importSummarySchema.parse((await get(cookie)).json()).ownProductCount,
      };
    }
    type Write = (
      method: "POST" | "PATCH" | "DELETE",
      url: string,
      payload?: object,
    ) => Promise<{ statusCode: number }>;
    const create = (name: string, id: string = randomUUID()) => ({ id, name });

    it("a fresh copy of the seed counts 0", async () => {
      const { count } = await guestWho(async () => {});
      expect(await count()).toBe(0);
    });

    it("a first write that is a POST of a product counts 1", async () => {
      const { count } = await guestWho(async (write) => {
        await write("POST", "/api/catalog/products", create("Oat drink"));
      });
      expect(await count()).toBe(1);
    });

    it("ACC-4.11: a changed seed product counts only under a name the account lacks", async () => {
      const { write, count } = await guestWho(async (write) => {
        await write("PATCH", `/api/catalog/products/${seedId}`, { price: 100 });
      });
      expect(await count()).toBe(0);

      await write("PATCH", `/api/catalog/products/${seedId}`, {
        name: "Oat drink",
      });
      expect(await count()).toBe(1);
    });

    it("ACC-4.11: a product the account added itself, in any letter case, is not counted", async () => {
      const { count, addToAccount } = await guestWho(async (write) => {
        await write("POST", "/api/catalog/products", create("Oat drink"));
        await write("POST", "/api/catalog/products", create("Rye bread"));
      });
      expect(await count()).toBe(2);

      const added = await addToAccount(create("OAT DRINK"));
      expect(added.statusCode).toBe(201);
      expect(await count()).toBe(1);
    });

    it("an added and a changed product count 2, and a removed one is not counted", async () => {
      const { write, count } = await guestWho(async () => {});
      await write("POST", "/api/catalog/products", create("Oat drink"));
      await write("PATCH", `/api/catalog/products/${seedId}`, {
        name: "Rye bread",
      });
      expect(await count()).toBe(2);

      const removed = await write(
        "DELETE",
        `/api/catalog/products/${otherSeedId}`,
      );
      expect(removed.statusCode).toBe(204);
      expect(await count()).toBe(2);
    });

    it("a seed product removed and brought back with Undo counts 0, as the account has it", async () => {
      const { write, count } = await guestWho(async () => {});
      const seed = testCatalog.products[0];
      await write("DELETE", `/api/catalog/products/${seedId}`);
      expect(await count()).toBe(0);

      await write(
        "POST",
        "/api/catalog/products",
        create(seed?.name ?? "", seedId),
      );
      expect(await count()).toBe(0);
    });
  });

  describe("ACC-4.10: ownCategoryCount and ownUnitCount, through the real routes", () => {
    const milk = testCatalog.categories[1]?.id ?? "";

    async function guestWho(first: (write: Write) => Promise<void>) {
      const guestCookie = await signIn(app);
      const write: Write = (method, url, payload) =>
        app.inject({
          method,
          url,
          headers: { ...sameOrigin, cookie: guestCookie },
          payload,
        });
      await first(write);
      await write("POST", "/api/lists", { id: randomUUID(), name: "Mine" });
      const account = await verifiedAccount(app, fake);
      const signedIn = await signInRequest(app, account, {
        cookie: guestCookie,
      });
      const cookie = signedIn.cookies
        .map((c) => `${c.name}=${c.value}`)
        .join("; ");
      return async () => importSummarySchema.parse((await get(cookie)).json());
    }
    type Write = (
      method: "POST" | "PATCH",
      url: string,
      payload: object,
    ) => Promise<{ statusCode: number }>;

    it("a fresh copy counts 0 and 0", async () => {
      const summary = await guestWho(async () => {});
      expect(await summary()).toMatchObject({
        ownCategoryCount: 0,
        ownUnitCount: 0,
      });
    });

    it("CAT-5.7: a changed icon alone counts the category as own", async () => {
      const summary = await guestWho(async (write) => {
        const changed = await write(
          "PATCH",
          `/api/catalog/categories/${milk}`,
          { icon: "carrot" },
        );
        expect(changed.statusCode).toBe(200);
      });
      expect(await summary()).toMatchObject({
        ownCategoryCount: 1,
        ownUnitCount: 0,
      });
    });

    it("an added and a renamed category count 2, an added unit counts 1", async () => {
      const summary = await guestWho(async (write) => {
        const added = await write("POST", "/api/catalog/categories", {
          id: randomUUID(),
          name: "Fruit",
          parentId: null,
        });
        const renamed = await write(
          "PATCH",
          `/api/catalog/categories/${milk}`,
          {
            name: "Cheese",
          },
        );
        const unit = await write("POST", "/api/catalog/units", {
          id: randomUUID(),
          name: "box",
          step: 1000,
        });
        expect([added, renamed, unit].map((r) => r.statusCode)).toEqual([
          201, 200, 201,
        ]);
      });
      expect(await summary()).toMatchObject({
        ownCategoryCount: 2,
        ownUnitCount: 1,
      });
    });
  });

  it("ACC-4.12: a starting product counts neither after a change of language nor for an account that will start in another one", async () => {
    await app.close();
    app = buildApp({
      config: testConfig(),
      db: database.db,
      catalog: testSeed,
      email: fake.sender,
      breachFetch: () => Promise.resolve(new Response("")),
      redis: testRedis(),
    });
    // The account has no workspace yet.
    const { cookie, guest } = await guestThenAccount(app, database.db, fake, {
      itemCounts: [0],
    });
    await app.inject({
      method: "POST",
      url: "/api/catalog/starting-language",
      headers: { ...sameOrigin, cookie: guest.cookie },
      payload: { language: "uk" },
    });
    const counts = async () =>
      importSummarySchema.parse(
        (
          await app.inject({
            method: "GET",
            url: "/api/import",
            headers: { cookie, "accept-language": "pl" },
          })
        ).json(),
      );
    expect(await counts()).toMatchObject({
      ownProductCount: 0,
      ownCategoryCount: 0,
      ownUnitCount: 0,
    });

    await app.inject({
      method: "PATCH",
      url: `/api/catalog/products/${testSeed.products[1]?.id ?? ""}`,
      headers: { ...sameOrigin, cookie: guest.cookie },
      payload: { price: 100 },
    });
    expect(await counts()).toMatchObject({ ownProductCount: 0 });
  });

  it("ACC-4.1: GET /api/import answers 204 for a guest without lists, a guest that never wrote, and a sign-in without a guest", async () => {
    const noLists = await guestThenAccount(app, database.db, fake, {
      itemCounts: [],
    });
    expect((await get(noLists.cookie)).statusCode).toBe(204);

    // A guest that never wrote: its session exists, its workspace does not.
    const idle = await signIn(app);
    const account = await guestThenAccount(app, database.db, fake, {
      itemCounts: [],
    });
    const signedIn = await signInRequest(app, account.account, {
      cookie: idle,
    });
    const idleCookie = signedIn.cookies
      .map((c) => `${c.name}=${c.value}`)
      .join("; ");
    expect((await get(idleCookie)).statusCode).toBe(204);

    const plain = await signInRequest(app, account.account);
    const plainCookie = plain.cookies
      .map((c) => `${c.name}=${c.value}`)
      .join("; ");
    expect((await get(plainCookie)).statusCode).toBe(204);
  });

  it("ACC-4.1: GET /api/import answers 204 for a guest whose lists were all deleted", async () => {
    const { cookie, guest } = await guestThenAccount(app, database.db, fake);
    expect((await get(cookie)).statusCode).toBe(200);

    await database.db.execute(
      sql`DELETE FROM lists WHERE workspace_id IN (SELECT id FROM workspaces WHERE user_id = ${guest.userId})`,
    );

    expect((await get(cookie)).statusCode).toBe(204);
  });

  it("ACC-4.1: GET /api/import answers 204 when the recorded user is not an anonymous guest", async () => {
    const { cookie, guest } = await guestThenAccount(app, database.db, fake);

    await database.db.execute(
      sql`UPDATE users SET is_anonymous = false WHERE id = ${guest.userId}`,
    );

    expect((await get(cookie)).statusCode).toBe(204);
  });

  it("a converted guest's lists are not offered", async () => {
    const { cookie, guest } = await guestThenAccount(app, database.db, fake);
    expect((await get(cookie)).statusCode).toBe(200);

    await database.db.execute(
      sql`UPDATE users SET converted_at = now() WHERE id = ${guest.userId}`,
    );

    expect((await get(cookie)).statusCode).toBe(204);
  });

  it("GET /api/import answers 401 without a session and 404 for a guest's session", async () => {
    const none = await get();
    expect(none.statusCode).toBe(401);
    expect(none.json()).toMatchObject({
      error: { code: "unauthorized", message: someText },
    });

    const guestCookie = await signIn(app);
    const guest = await get(guestCookie);
    expect(guest.statusCode).toBe(404);
    expect(guest.json()).toMatchObject({
      error: { code: "not_found", message: someText },
    });
  });

  it("two browsers with their own guests each see their own guest's lists", async () => {
    const first = await guestThenAccount(app, database.db, fake, {
      itemCounts: [1],
    });
    const second = await guestThenAccount(app, database.db, fake, {
      itemCounts: [3, 3],
      account: first.account,
    });

    const a = importSummarySchema.parse((await get(first.cookie)).json());
    const b = importSummarySchema.parse((await get(second.cookie)).json());

    expect(a.lists.map((l) => l.id)).toEqual(first.guest.listIds);
    expect(b.lists.map((l) => l.id).sort()).toEqual(
      [...second.guest.listIds].sort(),
    );
  });

  it("ACC-5.2: an import leaves the account's currency as it was", async () => {
    const { cookie, guest } = await guestThenAccount(app, database.db, fake, {
      itemCounts: [1],
    });
    const send = (
      method: "PATCH" | "POST",
      url: string,
      who: string,
      payload: object,
    ) =>
      app.inject({
        method,
        url,
        headers: { ...sameOrigin, cookie: who },
        payload,
      });
    for (const [who, currency] of [
      [guest.cookie, "PLN"],
      [cookie, "USD"],
    ] as const) {
      const chosen = await send("PATCH", "/api/workspace", who, { currency });
      expect(chosen.statusCode).toBe(204);
    }

    const imported = await send("POST", "/api/import", cookie, {
      listIds: guest.listIds,
      templateIds: [],
    });

    expect(imported.statusCode).toBe(200);
    const catalog = await app.inject({
      method: "GET",
      url: "/api/catalog",
      headers: { cookie },
    });
    expect(catalog.json()).toMatchObject({ currency: "USD" });
  });
});
