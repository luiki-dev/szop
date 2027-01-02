// What is tested: the sample command's writing (fill.ts) against the real seed
// and database.
//
// Cases:
// - every product of the content is in the seed
// - in each language the account gets 6 lists in their states, 2 templates, 3
//   own categories, 6 own products and a second person with a shared list, all
//   in the order of the content
// - an account with no language stored is filled in English, the local one in
//   Polish
// - without an address the account is made, logs in with the printed password,
//   and the second person cannot log in
// - refused, and nothing written: a second run, an unknown address, an
//   unverified account, one list, one template, an own category, unit, product
//   or saved category order, an account that is not there, and a host that is
//   not local without an address, and a second person who can log in
// - the local host names, and an address with a remote host, are accepted
// - the local account's password counts as set only when the run made it
// - two runs at once with an address fill the account once
// - a failure halfway leaves nothing behind

import { languages, passwordLimits, type Language } from "@szop/shared";
import { desc, eq, sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { buildApp } from "../app.ts";
import { loadSeed } from "../catalog/seed.ts";
import {
  accounts,
  categories,
  categoryOrders,
  listItems,
  listMembers,
  lists,
  products,
  templates,
  units,
  users,
  workspaces,
} from "../db/schema.ts";
import { testConfig } from "../test/config.ts";
import { refuseNames, useTestDatabase } from "../test/database.ts";
import { testRedis } from "../test/redis.ts";
import { fakeEmail, signInRequest } from "../test/registration.ts";
import { friend, sample, type SampleItem } from "./content.ts";
import {
  fillSample,
  friendEmail,
  runSample,
  sampleAccount,
  SampleRefused,
} from "./fill.ts";

const seed = loadSeed();

// The value, which the test expects to be there.
function found<Value>(value: Value | null | undefined): Value {
  expect(value).toBeTruthy();
  return value as Value;
}

describe("the sample command", () => {
  const database = useTestDatabase();

  const run = (address?: string, databaseHost = "127.0.0.1") =>
    runSample(database.db, seed, { address, databaseHost });

  async function newUser(
    language: Language | null,
    more: Partial<typeof users.$inferInsert> = {},
  ) {
    const [row] = await database.db
      .insert(users)
      .values({
        name: "Ola",
        email: "ola@example.com",
        emailVerified: true,
        language,
        ...more,
      })
      .returning();
    return found(row);
  }

  async function counts() {
    const of = async (table: typeof users | typeof lists) =>
      (await database.db.select().from(table)).length;
    return {
      users: await of(users),
      workspaces: await of(workspaces as never),
      lists: await of(lists),
      templates: await of(templates as never),
      categories: await of(categories as never),
    };
  }

  it("names only products of the seed", () => {
    const all: SampleItem[] = [
      ...sample.lists.flatMap((list) => list.items),
      ...sample.templates.flatMap((template) => template.items),
      ...friend.list.items,
    ];
    const names = new Set(seed.products.map((product) => product.name));
    const unknown = all.filter(
      (item) => item.product !== undefined && !names.has(item.product),
    );
    expect(unknown).toEqual([]);
  });

  it.each(languages)("fills a %s account", async (language) => {
    const user = await newUser(language);

    await run("Ola@Example.com");

    const [workspace] = await database.db
      .select()
      .from(workspaces)
      .where(eq(workspaces.userId, user.id));
    const { id, currency } = found(workspace);
    // The order the app shows them in: the newest ID first.
    const mine = await database.db
      .select()
      .from(lists)
      .where(eq(lists.workspaceId, id))
      .orderBy(desc(lists.id));
    const items = await database.db
      .select()
      .from(listItems)
      .where(eq(listItems.workspaceId, id))
      .orderBy(listItems.id);
    const states = mine.map((list) => {
      const own = items.filter((item) => item.listId === list.id);
      const bought = own.filter((item) => item.checkedAt !== null).length;
      return {
        name: list.name,
        grouped: list.sortByCategory,
        archived: list.archivedAt !== null,
        bought:
          own.length === 0
            ? "empty"
            : bought === 0
              ? "none"
              : bought === own.length
                ? "all"
                : "half",
        note: list.note !== null,
      };
    });
    const state = (
      at: number,
      grouped: boolean,
      bought: string,
      more: { archived?: true; note?: true } = {},
    ) => ({
      name: found(sample.lists[at]).name[language],
      grouped,
      bought,
      archived: false,
      note: false,
      ...more,
    });
    expect(states).toEqual([
      state(0, true, "half"),
      state(1, false, "none"),
      state(2, true, "all"),
      state(3, true, "empty"),
      state(4, true, "all", { archived: true }),
      state(5, true, "none", { note: true }),
    ]);
    // A list's items stand in the order of the content.
    expect(
      items
        .filter((item) => item.listId === found(mine[1]).id)
        .map((item) => item.name),
    ).toEqual(
      ["Spaghetti", "Chopped tomatoes", "Olive oil", "Chicken breast"].map(
        (name) => {
          const product = found(seed.products.find((p) => p.name === name));
          return found(seed.names?.get(product.id))[language];
        },
      ),
    );
    expect(mine.map((list) => list.currency)).toEqual(Array(6).fill(currency));
    // Starting products come under the account's language, with their
    // category and unit; links and prices are there.
    const apples = found(seed.products.find((p) => p.name === "Apples"));
    expect(items).toContainEqual(
      expect.objectContaining({
        name: found(seed.names?.get(apples.id))[language],
        categoryId: apples.categoryId,
        unitId: apples.unitId,
        quantity: 1500,
        price: 499,
      }),
    );
    expect(items.some((item) => item.note?.includes("https://"))).toBe(true);

    const ownCategories = await database.db
      .select()
      .from(categories)
      .where(
        sql`${categories.workspaceId} = ${id} AND ${categories.createdAt} <> (SELECT created_at FROM workspaces WHERE id = ${id})`,
      );
    expect(ownCategories.map((c) => c.name).toSorted()).toEqual(
      Object.values(sample.categories)
        .map((c) => c.name[language])
        .toSorted(),
    );
    expect(ownCategories.filter((c) => c.icon !== null)).toHaveLength(1);
    expect(
      ownCategories.filter((c) =>
        ownCategories.some((parent) => parent.id === c.parentId),
      ),
    ).toHaveLength(1);
    // They stand after the starting ones of their level.
    const top = seed.categories.filter((c) => c.parentId === null).length;
    expect(
      ownCategories.map((c) => c.position).toSorted((a, b) => a - b),
    ).toEqual([0, top, top + 1]);

    const catalog = await database.db
      .select()
      .from(products)
      .where(eq(products.workspaceId, id));
    expect(catalog).toHaveLength(seed.products.length + 6);
    const pack = found(seed.units.find((unit) => unit.name === "pack"));
    expect(
      catalog.find((p) => p.name === sample.products.balloons.name[language]),
    ).toMatchObject({ unitId: pack.id });
    expect(
      await database.db
        .select()
        .from(templates)
        .where(eq(templates.workspaceId, id)),
    ).toHaveLength(2);

    // One of mine shared with the second person, one of theirs with me.
    const [other] = await database.db
      .select()
      .from(users)
      .where(eq(users.email, friendEmail));
    expect(other).toMatchObject({ emailVerified: true });
    const members = await database.db.select().from(listMembers);
    expect(members).toHaveLength(2);
    expect(members).toContainEqual(
      expect.objectContaining({
        userId: found(other).id,
        workspaceId: id,
        listId: found(mine[0]).id,
      }),
    );
    const [toMe] = members.filter((m) => m.userId === user.id);
    const [theirs] = await database.db
      .select()
      .from(lists)
      .where(eq(lists.id, found(toMe).listId));
    expect(theirs).toMatchObject({
      name: friend.list.name[language],
      workspaceId: found(toMe).workspaceId,
    });
    expect(found(theirs).workspaceId).not.toBe(id);
    const theirItems = await database.db
      .select()
      .from(listItems)
      .where(eq(listItems.listId, found(theirs).id));
    expect(theirItems.some((i) => i.categoryId && i.unitId)).toBe(true);
  });

  it.each([
    ["en", "an address", "ola@example.com", "ola@example.com"],
    ["pl", "the local account", sampleAccount.email, undefined],
  ] as const)(
    "writes in %s for %s with no language stored",
    async (language, _name, email, address) => {
      await newUser(null, { email });

      await run(address);

      const names = await database.db.select({ name: lists.name }).from(lists);
      expect(names.map((list) => list.name)).toContain(
        found(sample.lists[0]).name[language],
      );
    },
  );

  it("gives an account without a workspace its chosen currency", async () => {
    await newUser("pl", { currency: "UAH" });

    await run("ola@example.com");

    const rows = await database.db
      .select({ currency: lists.currency })
      .from(lists)
      .innerJoin(workspaces, eq(workspaces.id, lists.workspaceId))
      .innerJoin(users, eq(users.id, workspaces.userId))
      .where(eq(users.email, "ola@example.com"));
    expect(rows.map((row) => row.currency)).toEqual(Array(6).fill("UAH"));
  });

  it("makes the local account, which logs in; the second person cannot", async () => {
    await run();
    const app = buildApp({
      config: testConfig(),
      db: database.db,
      catalog: seed,
      email: fakeEmail().sender,
      breachFetch: () => Promise.resolve(new Response("")),
      redis: testRedis(),
    });
    const signIn = (email: string) =>
      signInRequest(app, { email, password: sampleAccount.password });

    expect((await signIn(sampleAccount.email)).statusCode).toBe(200);
    expect((await signIn(friendEmail)).statusCode).toBe(401);
    const passwords = await database.db.select().from(accounts);
    expect(passwords).toHaveLength(1);
    const [account] = await database.db
      .select()
      .from(users)
      .where(eq(users.email, sampleAccount.email));
    expect(account).toMatchObject({
      name: "Sample",
      language: "pl",
      currency: "PLN",
    });
    // As long as registration asks for.
    expect(sampleAccount.password.length).toBeGreaterThanOrEqual(
      passwordLimits.min,
    );
    await app.close();
  });

  it("refuses a second run, and writes nothing", async () => {
    await run();
    const before = await counts();

    await expect(run()).rejects.toThrow(SampleRefused);
    await expect(run(sampleAccount.email)).rejects.toThrow(SampleRefused);

    expect(await counts()).toEqual(before);
  });

  it("fills a second account with the same second person", async () => {
    await run();
    await newUser("en");

    await run("ola@example.com");

    expect(await database.db.select().from(listMembers)).toHaveLength(4);
    expect(
      await database.db
        .select()
        .from(users)
        .where(eq(users.email, friendEmail)),
    ).toHaveLength(1);
  });

  // A verified account with a workspace that holds nothing.
  async function withWorkspace() {
    const user = await newUser("en");
    const [workspace] = await database.db
      .insert(workspaces)
      .values({ userId: user.id })
      .returning();
    return found(workspace).id;
  }

  // A row the user made: later than the workspace.
  const own = (workspaceId: string) => ({
    workspaceId,
    id: crypto.randomUUID(),
    name: "Mine",
    createdAt: sql`clock_timestamp()`,
  });

  it.each<[string, () => Promise<unknown>, string, string]>([
    [
      "an unknown address",
      () => Promise.resolve(),
      "nobody@example.com",
      "No account has that address.",
    ],
    [
      "an unverified account",
      () => newUser("en", { emailVerified: false }),
      "ola@example.com",
      "The account is not verified.",
    ],
    ...(
      [
        [
          "a list",
          async (id: string) => {
            await database.db
              .insert(lists)
              .values({ ...own(id), currency: "PLN" });
          },
        ],
        [
          "a template",
          async (id: string) => {
            await database.db
              .insert(templates)
              .values({ ...own(id), currency: "PLN" });
          },
        ],
        [
          "an own category",
          async (id: string) => {
            await database.db
              .insert(categories)
              .values({ ...own(id), position: 0 });
          },
        ],
        [
          "an own unit",
          async (id: string) => {
            await database.db.insert(units).values(own(id));
          },
        ],
        [
          "an own product",
          async (id: string) => {
            await database.db.insert(products).values(own(id));
          },
        ],
        [
          "a saved category order",
          async (id: string) => {
            await database.db.insert(categoryOrders).values(own(id));
          },
        ],
      ] as const
    ).map(([name, add]): [string, () => Promise<unknown>, string, string] => [
      name,
      async () => add(await withWorkspace()),
      "ola@example.com",
      name === "a list" || name === "a template"
        ? "The account already has a list or a template."
        : "The account's catalog was changed.",
    ]),
  ])("refuses %s, and writes nothing", async (_name, prepare, address, why) => {
    await prepare();
    const before = await counts();

    await expect(run(address)).rejects.toThrow(new SampleRefused(why));

    expect(await counts()).toEqual(before);
  });

  it("refuses a second person who can log in, and writes nothing", async () => {
    const other = await newUser("en", { email: friendEmail });
    await database.db.insert(accounts).values({
      userId: other.id,
      accountId: other.id,
      providerId: "credential",
      password: "hash",
    });
    const before = await counts();

    await expect(run()).rejects.toThrow(
      new SampleRefused("The second person's address has an account."),
    );

    expect(await counts()).toEqual(before);
  });

  it("refuses a database that is not local without an address", async () => {
    await expect(run(undefined, "db.example.com")).rejects.toThrow(
      new SampleRefused(
        "Without --user the command runs only on a local database.",
      ),
    );

    expect((await counts()).users).toBe(0);
  });

  it("refuses an account that is not there", async () => {
    await expect(
      fillSample(database.db, seed, {
        userId: crypto.randomUUID(),
        language: "en",
      }),
    ).rejects.toThrow(SampleRefused);
  });

  it.each(["localhost", "::1", "postgres-tls"])(
    "makes the local account on %s",
    async (host) => {
      await run(undefined, host);

      expect((await counts()).lists).toBe(7);
    },
  );

  it("fills the account of an address on a remote database", async () => {
    await newUser("en");

    expect(await run("ola@example.com", "db.example.com")).toBe(false);

    expect((await counts()).lists).toBe(7);
  });

  it("says that the password is set on an account it made", async () => {
    expect(await run()).toBe(true);
  });

  it("says that the password is not set on an account that was there", async () => {
    await newUser("pl", { email: sampleAccount.email });

    expect(await run()).toBe(false);
    expect(await database.db.select().from(accounts)).toEqual([]);
  });

  it("two runs at once with an address fill the account once", async () => {
    // With a workspace there, only the lock on the account's row holds the
    // second run back.
    await withWorkspace();

    const results = await Promise.allSettled([
      run("ola@example.com"),
      run("ola@example.com"),
    ]);

    expect(results.map((result) => result.status).toSorted()).toEqual([
      "fulfilled",
      "rejected",
    ]);
    const refused = results.find((result) => result.status === "rejected");
    expect(refused?.reason).toBeInstanceOf(SampleRefused);
    expect((await counts()).lists).toBe(7);
  });

  it("leaves nothing behind when it fails halfway", async () => {
    await refuseNames(database.db, "templates");

    await expect(run()).rejects.toThrow();

    expect(await counts()).toEqual({
      users: 0,
      workspaces: 0,
      lists: 0,
      templates: 0,
      categories: 0,
    });
  });
});
