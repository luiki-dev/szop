// What is tested: the account and workspace routes (routes.ts): choosing the
// currency of a workspace.
//
// Cases:
// - PATCH /api/workspace:
//   - ACC-5.2: the catalog answers the chosen currency, and another user's
//     workspace is untouched
//   - ACC-5.2: refuses a currency off the list, and another field, with 400
//     [Bad Request] and changes nothing
//   - ACC-5.3: a product's and an item's price keep their number
//   - ACC-5.5: a guest without a workspace gets one with the currency
//   - answers 401 [Unauthorized] without a session and creates no workspace

import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../app.ts";
import { sameOrigin, signIn } from "../test/auth.ts";
import { testCatalog } from "../test/catalog.ts";
import { testConfig } from "../test/config.ts";
import { useTestDatabase } from "../test/database.ts";
import { testRedis } from "../test/redis.ts";
import { twoWorkspaces } from "../test/workspaces.ts";

describe("PATCH /api/workspace", () => {
  const database = useTestDatabase();
  let app: FastifyInstance;

  beforeEach(() => {
    app = buildApp({
      config: testConfig(),
      db: database.db,
      catalog: testCatalog,
      redis: testRedis(),
    });
  });

  afterEach(async () => {
    await app.close();
  });

  const patch = (cookie: string | undefined, payload: object) =>
    app.inject({
      method: "PATCH",
      url: "/api/workspace",
      headers: { ...sameOrigin, ...(cookie && { cookie }) },
      payload,
    });

  const currencyOf = async (cookie: string) =>
    (
      await app.inject({
        method: "GET",
        url: "/api/catalog",
        headers: { cookie },
      })
    ).json<{ currency: string }>().currency;

  const workspaceCount = async () =>
    Number(
      (
        await database.db.execute<{ n: string }>(
          sql`SELECT count(*) AS n FROM workspaces`,
        )
      ).rows[0]?.n,
    );

  it("ACC-5.2: the catalog answers the chosen currency, and another user's workspace is untouched", async () => {
    const [a, b] = await twoWorkspaces(app, database.db, testCatalog);

    const response = await patch(a.cookie, { currency: "PLN" });

    expect(response.statusCode).toBe(204);
    expect(await currencyOf(a.cookie)).toBe("PLN");
    expect(await currencyOf(b.cookie)).toBe("EUR");
  });

  it.each([{ currency: "JPY" }, { currency: "PLN", name: "x" }])(
    "ACC-5.2: refuses %j with 400 and changes nothing",
    async (payload) => {
      const cookie = await signIn(app);

      const response = await patch(cookie, payload);

      expect(response.statusCode).toBe(400);
      expect(await workspaceCount()).toBe(0);
    },
  );

  it("ACC-5.3: a product's and an item's price keep their number", async () => {
    const [a] = await twoWorkspaces(app, database.db, testCatalog);
    const listId = randomUUID();
    const productId = randomUUID();
    await a.inject({
      method: "POST",
      url: "/api/catalog/products",
      payload: { id: productId, name: "Oat drink", price: 199 },
    });
    await a.inject({
      method: "POST",
      url: "/api/lists",
      payload: { id: listId, name: "Groceries" },
    });
    await a.inject({
      method: "POST",
      url: `/api/lists/${listId}/items`,
      payload: { id: randomUUID(), name: "Bread", price: 250 },
    });

    await patch(a.cookie, { currency: "PLN" });

    const catalog = (
      await a.inject({ method: "GET", url: "/api/catalog" })
    ).json<{ products: { id: string; price: number | null }[] }>();
    expect(catalog.products.find((p) => p.id === productId)?.price).toBe(199);
    const list = (
      await a.inject({ method: "GET", url: `/api/lists/${listId}` })
    ).json<{ items: { price: number | null }[] }>();
    expect(list.items.map((i) => i.price)).toEqual([250]);
  });

  it("ACC-5.5: a guest without a workspace gets one with the currency", async () => {
    const cookie = await signIn(app);
    expect(await workspaceCount()).toBe(0);

    const response = await patch(cookie, { currency: "PLN" });

    expect(response.statusCode).toBe(204);
    expect(await workspaceCount()).toBe(1);
    expect(await currencyOf(cookie)).toBe("PLN");
  });

  it("answers 401 without a session and creates no workspace", async () => {
    const response = await patch(undefined, { currency: "PLN" });

    expect(response.statusCode).toBe(401);
    expect(await workspaceCount()).toBe(0);
  });
});
