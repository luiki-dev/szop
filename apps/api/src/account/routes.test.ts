// What is tested: the account and workspace routes (routes.ts): choosing the
// currency of a workspace, changing an account's name and password, and
// deleting an account or a guest. The emails are recorded, the breach service
// is a fake, and so is the password hasher, which counts the checks.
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
// - the account's name, password and deletion:
//   - 401 without a session and 404 [Not Found] to a guest, for the three
//     account routes
//     each refusal answered once and nothing logged as a failure
//   - PATCH /api/account:
//     - ACC-5.1: get-session answers the new name
//     - ACC-5.1: refuses an empty name and one of 51 characters
//   - POST /api/account/password:
//     - ACC-3.6: the login takes the new password and refuses the old one
//     - ACC-3.6: a wrong current password is refused and changes nothing
//     - ACC-3.7: refuses a new password of 14 characters and a breached one
//     - ACC-3.8: ends the account's other session, not the current one with its
//       import question, and not another account's
//     - ACC-3.13: sends one email, to the account
//     - LIM-4.6: the email counts against the cap; without it the change stands
//     - ACC-3.9: a reset link sent before the change no longer works
//     - a reset during the breach check wins, and one that is writing too
//     - of two changes at once one wins and the other answers 401
//     - ACC-6.2: an account deleted by another request a moment ago answers 401
//     - ACC-3.8: a session ended by another request a moment ago answers 401
//   - POST /api/account/delete:
//     - ACC-6.1: a wrong and a missing password delete nothing
//     - ACC-6.2: no row of any table refers to the account, another one's stay
//     - ACC-6.2: the login then answers as for an unknown address
//     - clears the cookie, also one renewed by the same request
//   - DELETE /api/guest:
//     - ACC-7.3: deletes the guest and its lists, and clears the cookie
//     - ACC-7.3: an account gets 404 and keeps everything
//     - ACC-7.3: without a session answers 204 and creates no user
//   - the limit of wrong passwords:
//     - LIM-4.12: the login, the change and the deletion share one count
//     - LIM-4.12: a right password clears it, also when the change is refused
//     - LIM-4.12: the tenth wrong one starts the 15 minutes again
//     - LIM-4.12: of 20 wrong ones at once ten are checked
//     - a password off the limits of length takes no try
//     - an error of the check that is not a wrong password gives the try back
//     - LIM-4.11: with Redis down both routes answer 503 and change nothing
//     - LIM-4.11: a count that cannot be cleared is logged, and the change goes
//       through

import { createHash, randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../app.ts";
import { contacts, listLinks, listMembers, lists } from "../db/schema.ts";
import type { Limits } from "../limits/limits.ts";
import { sameOrigin, signIn } from "../test/auth.ts";
import { testCatalog } from "../test/catalog.ts";
import { testConfig } from "../test/config.ts";
import { useTestDatabase } from "../test/database.ts";
import { guestThenAccount } from "../test/guest-then-account.ts";
import { captureLog } from "../test/log.ts";
import { closedPort, testRedis, testRedisAt } from "../test/redis.ts";
import {
  fakeEmail,
  settle,
  signInRequest,
  verifiedAccount,
} from "../test/registration.ts";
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

describe("the account's name, password and deletion", () => {
  const database = useTestDatabase();
  let app: FastifyInstance;
  let fake: ReturnType<typeof fakeEmail>;
  let log: ReturnType<typeof captureLog>;
  // The passwords that were compared with a hash.
  let checks: number;
  // What the breach service answers; a case replaces it after the setup.
  let breach: () => Promise<string>;
  let prefix: string;
  // What another request does between the session's check and an account route.
  let meanwhile: (() => Promise<unknown>) | undefined;

  function start(redis = testRedis(), limits: Partial<Limits> = {}) {
    fake = fakeEmail();
    log = captureLog();
    checks = 0;
    breach = () => Promise.resolve("");
    const config = testConfig({ logLevel: "info", limits });
    prefix = config.redis.keyPrefix;
    app = buildApp({
      config,
      db: database.db,
      catalog: testCatalog,
      email: fake.sender,
      breachFetch: async () => new Response(await breach()),
      logStream: log.stream,
      // Only the instance's own hasher makes a hash that this one accepts.
      password: {
        hash: (password) => Promise.resolve(`test:${password}`),
        verify: ({ hash, password }) => {
          checks++;
          return Promise.resolve(hash === `test:${password}`);
        },
      },
      redis,
    });
    meanwhile = undefined;
    app.addHook("onRoute", (route) => {
      if (!route.url.startsWith("/api/account/")) return;
      route.preHandler = async () => {
        await meanwhile?.();
      };
    });
  }

  beforeEach(() => {
    start();
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await app.close();
  });

  const newPassword = "a new horse battery";
  const wrong = "wrong horse battery";

  type Method = "GET" | "POST" | "PATCH" | "DELETE";
  const send = (
    method: Method,
    url: string,
    cookie?: string,
    payload?: object,
  ) => {
    const { "content-type": json, ...headers } = sameOrigin;
    return app.inject({
      method,
      url,
      headers: {
        ...headers,
        ...(payload && { "content-type": json }),
        ...(cookie && { cookie }),
      },
      payload,
    });
  };
  const change = (
    cookie: string,
    currentPassword: string,
    password = newPassword,
  ) =>
    send("POST", "/api/account/password", cookie, {
      currentPassword,
      newPassword: password,
    });
  const remove = (cookie: string, password: string) =>
    send("POST", "/api/account/delete", cookie, { password });

  type Answer = Awaited<ReturnType<typeof send>>;
  const cookieOf = (response: Answer) =>
    response.cookies.map((c) => `${c.name}=${c.value}`).join("; ");
  const answerOf = (response: Answer) => [
    response.statusCode,
    response.body === ""
      ? ""
      : response.json<{ error: { code: string } }>().error.code,
  ];
  // The requests' warnings and errors: a refusal that ran on would leave one.
  const failures = () =>
    log.lines().filter((line) => line.reqId && Number(line.level) >= 40);
  const done = [204, ""];
  const wrongPassword = [400, "wrong_password"];
  const tooMany = [429, "too_many_requests"];

  interface Account {
    email: string;
    password: string;
    cookie: string;
  }
  const signInAs = async (account: { email: string; password: string }) =>
    cookieOf(await signInRequest(app, account));
  async function signedIn(): Promise<Account> {
    const account = await verifiedAccount(app, fake);
    return { ...account, cookie: await signInAs(account) };
  }
  const loginStatus = async (email: string, password: string) =>
    (await signInRequest(app, { email, password })).statusCode;
  // Whether the cookie still is an account's session.
  const isLoggedIn = async (cookie: string) =>
    (await send("GET", "/api/import", cookie)).statusCode < 300;

  const emailsTo = (email: string, subject: string) =>
    fake.sent.filter((sent) => sent.to === email && sent.subject === subject);
  const changedEmails = (email: string) =>
    emailsTo(email, "Your Szop password was changed");

  // Asks for a reset link and takes the token out of the email.
  async function resetToken(email: string): Promise<string> {
    const subject = "Reset your Szop password";
    await send("POST", "/api/password/forgot", undefined, { email });
    await vi.waitFor(() => {
      expect(emailsTo(email, subject)).toHaveLength(1);
    });
    const text = emailsTo(email, subject)[0]?.text ?? "";
    return decodeURIComponent(/token=(\S+)/.exec(text)?.[1] ?? "");
  }
  const reset = (token: string, password: string) =>
    send("POST", "/api/password/reset", undefined, { token, password });

  // How many rows of each table hold one of the texts, in any column. The
  // tables are read from the database, so a later one is here too.
  async function rowsWith(texts: string[]): Promise<Record<string, number>> {
    const tables = await database.db.execute<{ name: string }>(
      sql`SELECT tablename AS name FROM pg_tables WHERE schemaname = 'public'`,
    );
    const found: Record<string, number> = {};
    for (const { name } of tables.rows) {
      const { rows } = await database.db.execute<{ n: number }>(
        sql`SELECT count(*)::int AS n FROM ${sql.identifier(name)} t
          WHERE t::text LIKE ANY (${sql.param(texts.map((text) => `%${text}%`))}::text[])`,
      );
      found[name] = rows[0]?.n ?? 0;
    }
    return found;
  }

  // Gives the user a row in every table that can hold one, and returns the
  // texts that lead to them.
  async function fill(cookie: string): Promise<string[]> {
    const listId = randomUUID();
    const steps: [string, object][] = [
      ["/api/lists", { id: listId, name: "Groceries" }],
      [`/api/lists/${listId}/items`, { id: randomUUID(), name: "Bread" }],
      [
        "/api/templates",
        { id: randomUUID(), name: "Weekly", sourceListId: listId },
      ],
      ["/api/catalog/orders", { id: randomUUID(), name: "Corner shop" }],
    ];
    for (const [url, payload] of steps) {
      expect((await send("POST", url, cookie, payload)).statusCode).toBe(201);
    }
    const { user } = (await send("GET", "/api/auth/get-session", cookie)).json<{
      user: { id: string; email: string };
    }>();
    const { rows } = await database.db.execute<{ id: string }>(
      sql`SELECT id FROM workspaces WHERE user_id = ${user.id}`,
    );
    const own = { workspaceId: rows[0]?.id ?? "", listId };
    // The user on a stranger's list, and the stranger on the user's.
    const [stranger] = await twoWorkspaces(app, database.db, testCatalog);
    const theirs = {
      workspaceId: stranger.context.workspaceId,
      listId: randomUUID(),
    };
    const { db } = database;
    await db
      .insert(lists)
      .values({ ...theirs, id: theirs.listId, name: "Theirs" });
    await db.insert(listMembers).values([
      { ...theirs, userId: user.id, role: "editor" },
      { ...own, userId: stranger.context.user.id, role: "editor" },
    ]);
    await db
      .insert(listLinks)
      .values({ ...own, role: "shopper", expiresAt: new Date() });
    await db.insert(contacts).values({
      ...own,
      id: randomUUID(),
      email: "friend@example.com",
    });
    return [user.id, user.email, own.workspaceId];
  }

  // The one session cookie of the answer, cleared.
  function expectClearedCookie(response: Answer) {
    const session = response.cookies.filter((c) =>
      c.name.endsWith("session_token"),
    );
    expect(session).toMatchObject([
      { value: "", maxAge: 0, path: "/", httpOnly: true, sameSite: "Lax" },
    ]);
  }
  // Old enough that Better Auth renews the session at the next request.
  const age = () =>
    database.db.execute(
      sql`UPDATE sessions SET expires_at = now() + interval '2 days'`,
    );

  const routes: [Method, string, object][] = [
    ["PATCH", "/api/account", { displayName: "Ola" }],
    [
      "POST",
      "/api/account/password",
      { currentPassword: "correct horse battery", newPassword },
    ],
    ["POST", "/api/account/delete", { password: "correct horse battery" }],
  ];

  it.each(routes)(
    "%s %s answers 401 without a session and 404 to a guest",
    async (method, url, payload) => {
      const guest = await signIn(app);

      expect(answerOf(await send(method, url, undefined, payload))).toEqual([
        401,
        "unauthorized",
      ]);
      expect(answerOf(await send(method, url, guest, payload))).toEqual([
        404,
        "not_found",
      ]);
      const { rows } = await database.db.execute(
        sql`SELECT name FROM users WHERE is_anonymous`,
      );
      expect(rows).toEqual([{ name: "Anonymous" }]);
      expect(failures()).toEqual([]);
    },
  );

  describe("PATCH /api/account", () => {
    const nameOf = async (cookie: string) =>
      (await send("GET", "/api/auth/get-session", cookie)).json<{
        user: { name: string };
      }>().user.name;

    it("ACC-5.1: get-session answers the new name, and another account keeps its own", async () => {
      const { cookie } = await signedIn();
      const other = await signedIn();

      const response = await send("PATCH", "/api/account", cookie, {
        displayName: "  Ola  ",
      });

      expect(answerOf(response)).toEqual(done);
      expect(await nameOf(cookie)).toBe("Ola");
      expect(await nameOf(other.cookie)).toBe("Ania");
    });

    it.each([
      ["an empty name", " "],
      ["a name of 51 characters", "x".repeat(51)],
    ])("ACC-5.1: refuses %s with 400", async (_, displayName) => {
      const { cookie } = await signedIn();

      const response = await send("PATCH", "/api/account", cookie, {
        displayName,
      });

      expect(answerOf(response)).toEqual([400, "invalid_input"]);
      expect(await nameOf(cookie)).toBe("Ania");
    });
  });

  describe("POST /api/account/password", () => {
    // Neither the password nor the sessions changed, and nobody was told.
    async function expectUnchanged(account: Account) {
      expect(await loginStatus(account.email, account.password)).toBe(200);
      expect(await isLoggedIn(account.cookie)).toBe(true);
      await settle(app, fake);
      expect(changedEmails(account.email)).toEqual([]);
    }

    it("ACC-3.6: the login takes the new password and refuses the old one", async () => {
      const { email, password, cookie } = await signedIn();
      const other = await signedIn();

      expect(answerOf(await change(cookie, password))).toEqual(done);

      expect(await loginStatus(email, newPassword)).toBe(200);
      expect(await loginStatus(email, password)).toBe(401);
      expect(await loginStatus(other.email, other.password)).toBe(200);
    });

    it("ACC-3.6: a wrong current password answers 400 wrong_password and changes nothing", async () => {
      const account = await signedIn();
      const second = await signInAs(account);

      const response = await change(account.cookie, wrong);

      expect(response.json()).toEqual({
        error: { code: "wrong_password", message: "Wrong password." },
      });
      expect(await isLoggedIn(second)).toBe(true);
      await expectUnchanged(account);
      expect(failures()).toEqual([]);
    });

    it("ACC-3.7: refuses a new password of 14 characters and a breached one, and changes nothing", async () => {
      const account = await signedIn();
      const hash = createHash("sha1").update(newPassword).digest("hex");
      breach = () => Promise.resolve(`${hash.toUpperCase().slice(5)}:9`);

      expect(
        answerOf(
          await change(account.cookie, account.password, "x".repeat(14)),
        ),
      ).toEqual([400, "invalid_input"]);
      expect((await change(account.cookie, account.password)).json()).toEqual({
        error: {
          code: "password_breached",
          message: "This password appears in known data leaks. Choose another.",
        },
      });

      await expectUnchanged(account);
    });

    it("ACC-3.8: ends the account's other session, not the current one with its import question, and not another account's", async () => {
      const { cookie, guest, account } = await guestThenAccount(
        app,
        database.db,
        fake,
      );
      const second = await signInAs(account);
      const other = await signedIn();
      expect(await isLoggedIn(second)).toBe(true);

      expect(answerOf(await change(cookie, account.password))).toEqual(done);

      expect(await isLoggedIn(second)).toBe(false);
      expect(await isLoggedIn(other.cookie)).toBe(true);
      const question = await send("GET", "/api/import", cookie);
      expect(question.statusCode).toBe(200);
      expect(
        question
          .json<{ lists: { id: string }[] }>()
          .lists.map((list) => list.id)
          .sort(),
      ).toEqual([...guest.listIds].sort());
    });

    it("ACC-3.13: sends one email, to the account, with the link to a new reset", async () => {
      const { email, password, cookie } = await signedIn();

      await change(cookie, password);

      await vi.waitFor(() => {
        expect(changedEmails(email)).toHaveLength(1);
      });
      await settle(app, fake);
      expect(changedEmails(email)).toHaveLength(1);
      expect(changedEmails(email)[0]?.text).toContain(
        "http://localhost/forgot-password",
      );
    });

    it("LIM-4.6: over the cap the password changes without the email, and the log names the kind without the address", async () => {
      await app.close();
      // One for the registration.
      start(testRedis(), { emails: { max: 1, seconds: 3600 } });
      const { email, password, cookie } = await signedIn();

      expect(answerOf(await change(cookie, password))).toEqual(done);

      await vi.waitFor(() => {
        expect(
          log.lines().filter((line) => line.msg === "email not sent"),
        ).toMatchObject([
          { emailKind: "password-changed", errorName: "EmailCapReached" },
        ]);
      });
      expect(changedEmails(email)).toEqual([]);
      const written = JSON.stringify(log.lines());
      for (const secret of [email, password, newPassword]) {
        expect(written).not.toContain(secret);
      }
      expect(await loginStatus(email, newPassword)).toBe(200);
    });

    it("ACC-3.9: a reset link sent before the change answers 400 invalid_token, and another account's works", async () => {
      const { email, password, cookie } = await signedIn();
      const other = await signedIn();
      const token = await resetToken(email);
      const others = await resetToken(other.email);

      await change(cookie, password);

      expect(answerOf(await reset(token, "yet another horse"))).toEqual([
        400,
        "invalid_token",
      ]);
      expect(await loginStatus(email, newPassword)).toBe(200);
      expect(answerOf(await reset(others, "yet another horse"))).toEqual(done);
    });

    it("ACC-3.8: a reset during the breach check wins: the change answers 401 and changes nothing", async () => {
      const { email, password, cookie } = await signedIn();
      const token = await resetToken(email);
      breach = async () => {
        // The reset asks the breach service too.
        breach = () => Promise.resolve("");
        expect(answerOf(await reset(token, "yet another horse"))).toEqual(done);
        return "";
      };

      expect((await change(cookie, password)).json()).toEqual({
        error: { code: "unauthorized", message: "Sign-in required" },
      });

      expect(await loginStatus(email, "yet another horse")).toBe(200);
      expect(await loginStatus(email, newPassword)).toBe(401);
      await settle(app, fake);
      // The reset's own.
      expect(changedEmails(email)).toHaveLength(1);
    });

    it("ACC-3.8: a reset that is writing at that moment wins too", async () => {
      const { email, password, cookie } = await signedIn();
      let pending: Promise<Answer> | undefined;

      // The two writes of Better Auth's reset, not yet committed.
      await database.db.transaction(async (tx) => {
        const own = sql`user_id = (SELECT id FROM users WHERE email = ${email})`;
        await tx.execute(sql`DELETE FROM sessions WHERE ${own}`);
        await tx.execute(
          sql`UPDATE accounts SET password = 'test:yet another horse' WHERE ${own}`,
        );
        pending = change(cookie, password);
        await waitForALockWait();
      });

      expect((await pending)?.statusCode).toBe(401);
      expect(await loginStatus(email, "yet another horse")).toBe(200);
      expect(await loginStatus(email, newPassword)).toBe(401);
    });

    // Until a session of this test's database waits for a lock.
    async function waitForALockWait() {
      await vi.waitFor(async () => {
        const { rows } = await database.db.execute(
          sql`SELECT 1 FROM pg_stat_activity
            WHERE wait_event_type = 'Lock' AND datname = current_database()`,
        );
        expect(rows).toHaveLength(1);
      });
    }

    it("ACC-3.8: of two changes at once one wins and the other answers 401", async () => {
      const account = await signedIn();
      const second = await signInAs(account);
      // Both have shown the right password before either writes.
      let asked = 0;
      let release: (answer: string) => void = () => undefined;
      const both = new Promise<string>((resolve) => {
        release = resolve;
      });
      breach = () => {
        if (++asked === 2) release("");
        return both;
      };
      const passwords = ["the first new horse", "the second new horse"];

      const responses = await Promise.all([
        change(account.cookie, account.password, passwords[0]),
        change(second, account.password, passwords[1]),
      ]);

      const statuses = responses.map((response) => response.statusCode);
      expect([...statuses].sort()).toEqual([204, 401]);
      const winner = statuses.indexOf(204);
      expect(await loginStatus(account.email, passwords[winner] ?? "")).toBe(
        200,
      );
      expect(await isLoggedIn([account.cookie, second][winner] ?? "")).toBe(
        true,
      );
    });
  });

  describe("what another request did a moment ago", () => {
    it.each([
      [
        "ACC-6.2: an account deleted",
        sql`DELETE FROM users`,
        "Sign-in required",
      ],
      // Better Auth words this one.
      [
        "ACC-3.8: a session ended",
        sql`DELETE FROM sessions`,
        expect.any(String) as string,
      ],
    ])("%s answers 401", async (_, statement, message) => {
      const { cookie, password } = await signedIn();
      meanwhile = () => database.db.execute(statement);

      const response = await remove(cookie, password);

      expect(response.statusCode).toBe(401);
      expect(response.json()).toEqual({
        error: { code: "unauthorized", message },
      });
    });
  });

  describe("POST /api/account/delete", () => {
    it("ACC-6.1: a wrong and a missing password delete nothing", async () => {
      const account = await signedIn();
      const texts = await fill(account.cookie);
      const before = await rowsWith(texts);

      expect(answerOf(await remove(account.cookie, wrong))).toEqual(
        wrongPassword,
      );
      expect(
        answerOf(await send("POST", "/api/account/delete", account.cookie, {})),
      ).toEqual([400, "invalid_input"]);

      expect(await rowsWith(texts)).toEqual(before);
      await settle(app, fake);
      expect(failures()).toEqual([]);
    });

    it("ACC-6.2: no row of any table refers to the account, and another one's stay", async () => {
      const account = await signedIn();
      const texts = await fill(account.cookie);
      await signInAs(account);
      await resetToken(account.email);
      const other = await signedIn();
      const others = await fill(other.cookie);
      await resetToken(other.email);
      const othersBefore = await rowsWith(others);
      // A table without a row would prove nothing: add one to `fill`.
      for (const before of [await rowsWith(texts), othersBefore]) {
        expect(Object.entries(before).filter(([, n]) => n === 0)).toEqual([]);
      }

      expect(answerOf(await remove(account.cookie, account.password))).toEqual(
        done,
      );

      const left = Object.entries(await rowsWith(texts));
      expect(left.filter(([, n]) => n > 0)).toEqual([]);
      expect(await rowsWith(others)).toEqual(othersBefore);
      expect(await isLoggedIn(other.cookie)).toBe(true);
    });

    it("ACC-6.2: the login then answers as for an unknown address", async () => {
      const account = await signedIn();
      await remove(account.cookie, account.password);

      const { password } = account;
      const deleted = await signInRequest(app, account);
      const unknown = await signInRequest(app, {
        email: `${randomUUID()}@example.com`,
        password,
      });

      expect(deleted.statusCode).toBe(401);
      expect([deleted.statusCode, deleted.body]).toEqual([
        unknown.statusCode,
        unknown.body,
      ]);
    });

    it("ACC-6.2: clears the cookie", async () => {
      const { cookie, password } = await signedIn();

      expectClearedCookie(await remove(cookie, password));
    });

    it("ACC-6.2: clears a cookie that the same request renewed", async () => {
      const { cookie, password } = await signedIn();
      await age();
      const renewed = await send("GET", "/api/import", cookie);
      expect(renewed.cookies).toHaveLength(1);
      await age();

      expectClearedCookie(await remove(cookie, password));
    });
  });

  describe("DELETE /api/guest", () => {
    it("ACC-7.3: deletes the guest and its lists, and clears the cookie", async () => {
      const cookie = await signIn(app);
      const texts = await fill(cookie);
      const other = await signIn(app);
      const others = await fill(other);
      const othersBefore = await rowsWith(others);

      const response = await send("DELETE", "/api/guest", cookie);

      expect(answerOf(response)).toEqual(done);
      expectClearedCookie(response);
      const left = Object.entries(await rowsWith(texts));
      expect(left.filter(([, n]) => n > 0)).toEqual([]);
      expect(await rowsWith(others)).toEqual(othersBefore);
    });

    it("ACC-7.3: an account gets 404 and keeps everything", async () => {
      const { cookie } = await signedIn();
      const texts = await fill(cookie);
      const before = await rowsWith(texts);

      const response = await send("DELETE", "/api/guest", cookie);

      expect(response.json()).toEqual({
        error: { code: "not_found", message: "Not found" },
      });
      expect(await rowsWith(texts)).toEqual(before);
      expect(await isLoggedIn(cookie)).toBe(true);
    });

    it("ACC-7.3: without a session answers 204 and creates no user", async () => {
      const response = await send("DELETE", "/api/guest");

      expect(answerOf(response)).toEqual(done);
      expect(response.cookies).toEqual([]);
      const { rows } = await database.db.execute(sql`SELECT 1 FROM users`);
      expect(rows).toEqual([]);
    });
  });

  describe("the limit of wrong passwords", () => {
    it("LIM-4.12: the login, the change and the deletion share one count, and then refuse a right password too", async () => {
      const { email, password, cookie } = await signedIn();
      const typed = email.toUpperCase();
      for (let i = 0; i < 4; i++) {
        expect(await loginStatus(typed, wrong)).toBe(401);
      }
      for (let i = 0; i < 3; i++) {
        expect(answerOf(await change(cookie, wrong))).toEqual(wrongPassword);
        expect(answerOf(await remove(cookie, wrong))).toEqual(wrongPassword);
      }

      for (const tried of [wrong, password]) {
        expect(await loginStatus(email, tried)).toBe(429);
        expect(answerOf(await change(cookie, tried))).toEqual(tooMany);
        expect(answerOf(await remove(cookie, tried))).toEqual(tooMany);
      }
      expect(await isLoggedIn(cookie)).toBe(true);
    });

    it("LIM-4.12: a right password clears the count, also when the new one is refused as breached", async () => {
      const { password, cookie } = await signedIn();
      const hash = createHash("sha1").update(newPassword).digest("hex");
      breach = () => Promise.resolve(`${hash.toUpperCase().slice(5)}:9`);
      const nineWrong = async () => {
        for (let i = 0; i < 9; i++) {
          expect(answerOf(await change(cookie, wrong))).toEqual(wrongPassword);
        }
      };
      await nineWrong();

      expect(answerOf(await change(cookie, password))).toEqual([
        400,
        "password_breached",
      ]);

      await nineWrong();
      expect(answerOf(await remove(cookie, wrong))).toEqual(wrongPassword);
      expect(answerOf(await remove(cookie, wrong))).toEqual(tooMany);
    });

    it("LIM-4.12: the tenth wrong one starts the 15 minutes again", async () => {
      const { cookie, password } = await signedIn();
      const redis = testRedis();
      for (let i = 0; i < 9; i++) await change(cookie, wrong);
      // As if almost all of the window had passed.
      const keys = await redis.keys(
        `${prefix}limit:passwordFailuresPerEmail:*`,
      );
      expect(keys).toHaveLength(1);
      await redis.pExpire(String(keys[0]), 5000);

      await change(cookie, wrong);

      const refused = await change(cookie, password);
      expect(Number(refused.headers["retry-after"])).toBeGreaterThan(890);
    });

    it("LIM-4.12: of 20 wrong ones at once ten are checked", async () => {
      const { cookie } = await signedIn();
      checks = 0;

      const responses = await Promise.all(
        Array.from({ length: 20 }, (_, i) =>
          i % 2 === 0 ? change(cookie, wrong) : remove(cookie, wrong),
        ),
      );

      expect(checks).toBe(10);
      const statuses = responses.map((response) => response.statusCode).sort();
      expect(statuses).toEqual([
        ...Array<number>(10).fill(400),
        ...Array<number>(10).fill(429),
      ]);
    });

    it.each([
      ["an empty one", ""],
      ["one of 129 characters", "x".repeat(129)],
    ])(
      "answers 400 invalid_input to %s, which takes no try",
      async (_, checked) => {
        const { cookie } = await signedIn();
        for (let i = 0; i < 6; i++) {
          for (const response of [
            await change(cookie, checked),
            await remove(cookie, checked),
          ]) {
            expect(answerOf(response)).toEqual([400, "invalid_input"]);
          }
        }

        expect(answerOf(await change(cookie, wrong))).toEqual(wrongPassword);
      },
    );

    it("an error of the check that is not a wrong password stays an error and gives the try back", async () => {
      const { cookie } = await signedIn();
      // 65 characters, but over 128 as Better Auth counts them.
      const tooLong = "\u{1F600}".repeat(65);
      for (let i = 0; i < 11; i++) {
        expect(answerOf(await remove(cookie, tooLong))).toEqual([
          400,
          "bad_request",
        ]);
      }

      expect(answerOf(await remove(cookie, wrong))).toEqual(wrongPassword);
    });

    it("LIM-4.11: with Redis down both routes answer 503 and change nothing", async () => {
      const account = await signedIn();
      const texts = await fill(account.cookie);
      const before = await rowsWith(texts);
      await app.close();
      const down = testRedisAt({ port: await closedPort() });
      start(down);

      const { cookie, password } = account;
      for (const response of [
        await change(cookie, password),
        await remove(cookie, password),
      ]) {
        expect(answerOf(response)).toEqual([503, "service_unavailable"]);
      }

      expect(checks).toBe(0);
      expect(fake.sent).toEqual([]);
      expect(await rowsWith(texts)).toEqual(before);
      // Each with what failed.
      expect(
        log.lines().filter((line) => line.msg === "Limit unavailable"),
      ).toEqual([
        expect.objectContaining({ err: expect.anything() as unknown }),
        expect.objectContaining({ err: expect.anything() as unknown }),
      ]);
      down.destroy();
      await app.close();
      start();
      expect(await loginStatus(account.email, password)).toBe(200);
    });

    it("LIM-4.11: a count that cannot be cleared is logged, and the change goes through", async () => {
      const { email, password, cookie } = await signedIn();
      vi.spyOn(testRedis(), "del").mockRejectedValue(new Error("down"));

      expect(answerOf(await change(cookie, password))).toEqual(done);

      expect(
        log.lines().filter((line) => line.msg === "Limit update failed"),
      ).toMatchObject([{ err: { message: "down" } }]);
      vi.restoreAllMocks();
      expect(await loginStatus(email, newPassword)).toBe(200);
    });
  });
});
