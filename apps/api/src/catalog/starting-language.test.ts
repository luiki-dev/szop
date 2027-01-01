// What is tested: the language of the starting catalog (starting-language.ts,
// and the copy a new workspace gets), through the routes, on a small catalog
// with names in three languages.
//
// Cases:
// - LNG-4.1: a new user's catalog is in the language of the request that
//   creates it, and a visitor's in the language of theirs
// - LNG-4.2: tells which language the starting names are in and how many would
//   change; nothing when they are in the asked one, without a workspace and
//   without a session
// - LNG-4.2: names the language most of the starting names are in, English when
//   as many are in it as in another
// - LNG-4.3: changes every starting name and leaves the renamed and the added
//   ones; then there is nothing left to change
// - LNG-4.3: changes a starting name also back to English
// - CAT-5.7: a change of language still renames a category with its own icon,
//   and keeps it
// - LNG-4.3: two starting names that trade places both change, and so do their
//   items, once each
// - LNG-4.4: items on lists, archived lists and templates follow their product,
//   in any letter case, and keep the label of a deleted unit
// - LNG-4.4: a list with both names keeps two items
// - LNG-4.5: a name whose new form the user uses stays, is not counted, and may
//   stop another
// - LNG-4.5: a category is stopped only by one under the same parent
// - leaves another user's data alone
// - a failure in the middle changes nothing
// - ACC-4.10: the changed names are not the user's own changes: `updated_at`
//   keeps its value
// - answers 401 [Unauthorized] without a session, 200 and no change without a
//   workspace, and 400 [Bad Request] for a language Szop does not have

import type { Catalog, Language } from "@szop/shared";
import { randomUUID } from "node:crypto";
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
import { sameOrigin, signIn } from "../test/auth.ts";
import { testSeed } from "../test/catalog.ts";
import { testConfig } from "../test/config.ts";
import { useTestDatabase } from "../test/database.ts";
import { testRedis } from "../test/redis.ts";
import { twoWorkspaces, type Guest } from "../test/workspaces.ts";
import type { Seed } from "./seed.ts";

const url = "/api/catalog/starting-language";
const [dairyId = "", milkId = ""] = testSeed.categories.map((c) => c.id);
const [oatId = "", saltId = ""] = testSeed.products.map((p) => p.id);
const litreId = testSeed.units[0]?.id ?? "";

describe("the starting catalog's language", () => {
  const database = useTestDatabase();
  let app: FastifyInstance;
  let user: Guest;
  let other: Guest;

  const start = (catalog: Seed) =>
    buildApp({
      config: testConfig(),
      db: database.db,
      catalog,
      redis: testRedis(),
    });

  beforeEach(async () => {
    app = start(testSeed);
    [user, other] = await twoWorkspaces(app, database.db, testSeed);
  });

  afterEach(async () => {
    await app.close();
  });

  const ask = (language: string, who = user) =>
    who.inject({ method: "GET", url: `${url}?language=${language}` });
  const change = (language: Language, who = user) =>
    who.inject({ method: "POST", url, payload: { language } });
  const patch = (path: string, payload: object) =>
    user.inject({ method: "PATCH", url: `/api/catalog/${path}`, payload });
  const catalogOf = async (who = user) => {
    const { categories, products, units } = (
      await who.inject({ method: "GET", url: "/api/catalog" })
    ).json<Catalog>();
    return [...categories, ...products, ...units];
  };
  const nameOf = async (id: string) =>
    (await catalogOf()).find((row) => row.id === id)?.name;
  const names = async (who = user) =>
    (await catalogOf(who)).map((row) => row.name).sort();
  const newList = async (...items: string[]) => {
    const id = randomUUID();
    await user.inject({
      method: "POST",
      url: "/api/lists",
      payload: { id, name: "Weekly" },
    });
    for (const name of items) {
      await user.inject({
        method: "POST",
        url: `/api/lists/${id}/items`,
        payload: { id: randomUUID(), name },
      });
    }
    return id;
  };
  const itemsOf = async (table: "list_items" | "template_items", id: string) =>
    (
      await database.db.execute<{ name: string; unit_label: string | null }>(
        sql`SELECT name, unit_label FROM ${sql.identifier(table)}
          WHERE ${id} IN (${sql.identifier(table === "list_items" ? "list_id" : "template_id")})
          ORDER BY name`,
      )
    ).rows;

  const english = ["Dairy & eggs", "Milk", "Oat milk", "Salt", "l"];
  const polish = ["Mleko", "Mleko owsiane", "Nabiał i jajka", "Sól", "l"];

  it("LNG-4.1: a new user's catalog is in the language of the request that creates it, and a visitor's in the language of theirs", async () => {
    const get = async (cookie?: string) => {
      const response = await app.inject({
        method: "GET",
        url: "/api/catalog",
        headers: { "accept-language": "pl", ...(cookie && { cookie }) },
      });
      const { categories, products, units } = response.json<Catalog>();
      return [...categories, ...products, ...units].map((r) => r.name).sort();
    };
    expect(await get()).toEqual(polish);

    const cookie = await signIn(app);
    await app.inject({
      method: "POST",
      url: "/api/lists",
      headers: { ...sameOrigin, cookie, "accept-language": "uk" },
      payload: { id: randomUUID(), name: "Weekly" },
    });
    expect(await get(cookie)).toEqual(
      ["Вівсяне молоко", "Молоко", "Молочне та яйця", "Сіль", "л"].sort(),
    );
  });

  it("LNG-4.2: tells which language the starting names are in and how many would change; nothing when there is nothing to change", async () => {
    // "l" is the same in Polish.
    expect((await ask("pl")).json()).toEqual({ from: "en", count: 4 });
    expect((await ask("uk")).json()).toEqual({ from: "en", count: 5 });

    const noWorkspace = await signIn(app);
    const answers = [
      await ask("en"),
      ...(await Promise.all(
        [undefined, noWorkspace].map((cookie) =>
          app.inject({
            method: "GET",
            url: `${url}?language=pl`,
            headers: cookie ? { cookie } : {},
          }),
        ),
      )),
    ];
    expect(answers.map((r) => [r.statusCode, r.body])).toEqual([
      [204, ""],
      [204, ""],
      [204, ""],
    ]);
  });

  it("LNG-4.2: names the language most of the starting names are in, English when as many are in it as in another", async () => {
    await change("pl");
    await patch(`products/${saltId}`, { name: "Salt" });
    expect((await ask("uk")).json()).toEqual({ from: "pl", count: 5 });
    await patch(`categories/${milkId}`, { name: "Milk" });
    expect((await ask("uk")).json()).toEqual({ from: "en", count: 5 });
  });

  it("LNG-4.3: changes every starting name and leaves the renamed and the added ones; then there is nothing left to change", async () => {
    await patch(`products/${saltId}`, { name: "Sea salt" });
    await user.inject({
      method: "POST",
      url: "/api/catalog/products",
      payload: { id: randomUUID(), name: "My tea" },
    });

    expect((await ask("pl")).json()).toEqual({ from: "en", count: 3 });
    const response = await change("pl");

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ changed: 3 });
    expect(await names()).toEqual(
      [
        "Nabiał i jajka",
        "Mleko",
        "Mleko owsiane",
        "Sea salt",
        "My tea",
        "l",
      ].sort(),
    );
    expect((await ask("pl")).statusCode).toBe(204);
    expect((await change("pl")).json()).toEqual({ changed: 0 });
  });

  it("CAT-5.7: a change of language still renames a category with its own icon, and keeps it", async () => {
    const id = testSeed.categories[0]?.id ?? "";
    await patch(`categories/${id}`, { icon: "carrot" });

    await change("pl");

    const category = (await catalogOf()).find((row) => row.id === id);
    expect(category).toMatchObject({ name: "Nabiał i jajka", icon: "carrot" });
  });

  it("LNG-4.3: changes a starting name also back to English", async () => {
    await change("uk");
    expect(await nameOf(litreId)).toBe("л");
    expect((await change("en")).json()).toEqual({ changed: 5 });
    expect(await names()).toEqual(english);
  });

  it("LNG-4.3: two starting names that trade places both change, and so do their items, once each", async () => {
    const trading = new Map(testSeed.names);
    trading.set(oatId, { en: "Oat milk", pl: "Salt", uk: "a" });
    trading.set(saltId, { en: "Salt", pl: "Oat milk", uk: "b" });
    const swapped = start({ ...testSeed, names: trading });
    onTestFinished(() => swapped.close());
    const listId = await newList("Oat milk", "Oat milk", "Salt");

    const response = await swapped.inject({
      method: "POST",
      url,
      headers: { ...sameOrigin, cookie: user.cookie },
      payload: { language: "pl" },
    });

    expect(response.json()).toEqual({ changed: 4 });
    expect(await nameOf(oatId)).toBe("Salt");
    expect(await nameOf(saltId)).toBe("Oat milk");
    expect((await itemsOf("list_items", listId)).map((i) => i.name)).toEqual([
      "Oat milk",
      "Salt",
      "Salt",
    ]);
  });

  it("LNG-4.4: items on lists, archived lists and templates follow their product, in any letter case, and keep the label of a deleted unit", async () => {
    const open = await newList("salt", "Salted nuts");
    const archived = await newList("Oat milk");
    const templateId = randomUUID();
    await user.inject({
      method: "POST",
      url: "/api/templates",
      payload: { id: templateId, name: "Party", fromListId: open },
    });
    const { workspaceId } = user.context;
    await database.db.execute(
      sql`UPDATE lists SET archived_at = now() WHERE id = ${archived}`,
    );
    await database.db.execute(
      sql`DELETE FROM template_items WHERE template_id = ${templateId}`,
    );
    await database.db.execute(
      sql`INSERT INTO template_items (workspace_id, id, template_id, name, unit_label)
        VALUES (${workspaceId}, ${randomUUID()}, ${templateId}, 'SALT', 'Salt')`,
    );

    await change("pl");

    expect((await itemsOf("list_items", open)).map((i) => i.name)).toEqual([
      "Salted nuts",
      "Sól",
    ]);
    expect((await itemsOf("list_items", archived))[0]?.name).toBe(
      "Mleko owsiane",
    );
    expect(await itemsOf("template_items", templateId)).toEqual([
      { name: "Sól", unit_label: "Salt" },
    ]);
  });

  it("LNG-4.4: a list with both names keeps two items", async () => {
    const listId = await newList("Salt", "Sól");
    await change("pl");
    expect((await itemsOf("list_items", listId)).map((i) => i.name)).toEqual([
      "Sól",
      "Sól",
    ]);
  });

  it("LNG-4.5: a name whose new form the user uses stays, is not counted, and may stop another", async () => {
    // In Polish "Oat milk" would become "Salt", which stays, since the user has
    // a "sól" of their own.
    const chained = new Map(testSeed.names);
    chained.set(oatId, { en: "Oat milk", pl: "Salt", uk: "a" });
    const small = start({ ...testSeed, names: chained });
    onTestFinished(() => small.close());
    await user.inject({
      method: "POST",
      url: "/api/catalog/products",
      payload: { id: randomUUID(), name: "sól" },
    });
    const listId = await newList("Salt");

    const response = await small.inject({
      method: "POST",
      url,
      headers: { ...sameOrigin, cookie: user.cookie },
      payload: { language: "pl" },
    });

    expect(response.json()).toEqual({ changed: 2 });
    expect(await nameOf(oatId)).toBe("Oat milk");
    expect(await nameOf(saltId)).toBe("Salt");
    expect((await itemsOf("list_items", listId))[0]?.name).toBe("Salt");
    const left = await small.inject({
      method: "GET",
      url: `${url}?language=pl`,
      headers: { cookie: user.cookie },
    });
    expect(left.statusCode).toBe(204);
  });

  it("LNG-4.5: a category is stopped only by one under the same parent", async () => {
    const add = (name: string, parentId: string | null) =>
      user.inject({
        method: "POST",
        url: "/api/catalog/categories",
        payload: { id: randomUUID(), name, parentId },
      });
    await add("Mleko", null);
    expect((await ask("pl")).json()).toMatchObject({ count: 4 });
    await add("mleko", dairyId);
    expect((await ask("pl")).json()).toMatchObject({ count: 3 });
    await change("pl");
    expect(await nameOf(milkId)).toBe("Milk");
    expect(await nameOf(dairyId)).toBe("Nabiał i jajka");
  });

  it("leaves another user's data alone", async () => {
    await change("pl");
    expect(await names()).toEqual(polish);
    expect(await names(other)).toEqual(english);
  });

  it("a failure in the middle changes nothing", async () => {
    const listId = await newList("Salt");
    onTestFinished(async () => {
      await database.db.execute(sql`DROP FUNCTION refuse_items CASCADE`);
    });
    await database.db.execute(
      sql.raw(`
        CREATE FUNCTION refuse_items() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN RAISE EXCEPTION 'refused'; END $$;
        CREATE TRIGGER refuse_items BEFORE UPDATE ON list_items
          FOR EACH ROW EXECUTE FUNCTION refuse_items();
      `),
    );

    expect((await change("pl")).statusCode).toBe(500);

    expect(await names()).toEqual(english);
    expect((await itemsOf("list_items", listId))[0]?.name).toBe("Salt");
  });

  it("ACC-4.10: the changed names are not the user's own changes: `updated_at` keeps its value", async () => {
    await change("uk");
    for (const table of ["units", "categories", "products"]) {
      const { rows } = await database.db.execute(
        sql`SELECT 1 FROM ${sql.identifier(table)}
          WHERE workspace_id = ${user.context.workspaceId} AND updated_at <> created_at`,
      );
      expect(rows).toEqual([]);
    }
  });

  it("answers 401 without a session, no change without a workspace, and 400 for a language Szop does not have", async () => {
    const post = (cookie: string | undefined, language: string) =>
      app.inject({
        method: "POST",
        url,
        headers: { ...sameOrigin, ...(cookie && { cookie }) },
        payload: { language },
      });
    const signedOut = await post(undefined, "pl");
    expect(signedOut.statusCode).toBe(401);
    expect(signedOut.json()).toEqual({
      error: { code: "unauthorized", message: "Sign-in required" },
    });
    expect((await post(await signIn(app), "pl")).json()).toEqual({
      changed: 0,
    });
    expect((await post(user.cookie, "de")).statusCode).toBe(400);
    expect((await ask("de")).statusCode).toBe(400);
  });
});
