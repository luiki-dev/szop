import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { afterEach, describe, expect, it } from "vitest";
import { buildApp } from "../app.ts";
import { sameOrigin, signIn } from "../test/auth.ts";
import { testCatalog } from "../test/catalog.ts";
import { testConfig } from "../test/config.ts";
import { useTestDatabase } from "../test/database.ts";
import { captureLog } from "../test/log.ts";
import {
  fakeEmail,
  registerAndGetLink,
  signInRequest,
  verifiedAccount,
} from "../test/registration.ts";
import { testRedis } from "../test/redis.ts";

describe("sign-in and sign-out", () => {
  const database = useTestDatabase();
  let app: FastifyInstance;
  let fake: ReturnType<typeof fakeEmail>;
  let log: ReturnType<typeof captureLog>;
  let work = 0;

  afterEach(async () => {
    await app.close();
  });

  function start() {
    fake = fakeEmail();
    log = captureLog();
    work = 0;
    app = buildApp({
      config: testConfig({ logLevel: "info" }),
      db: database.db,
      catalog: testCatalog,
      email: fake.sender,
      breachFetch: () => Promise.resolve(new Response("")),
      logStream: log.stream,
      // Counts every hash and every check: one per sign-in (ACC-3.2).
      password: {
        hash: (password) => {
          work++;
          return hashPassword(password);
        },
        verify: (input) => {
          work++;
          return verifyPassword(input);
        },
      },
      redis: testRedis(),
    });
  }

  const cookieOf = (response: { cookies: { name: string; value: string }[] }) =>
    response.cookies.map((c) => `${c.name}=${c.value}`).join("; ");

  const session = (cookie: string) =>
    app.inject({
      method: "GET",
      url: "/api/auth/get-session",
      headers: { cookie },
    });

  const lists = (cookie: string) =>
    app.inject({ method: "GET", url: "/api/lists", headers: { cookie } });

  const createList = (cookie: string, name: string) =>
    app.inject({
      method: "POST",
      url: "/api/lists",
      headers: { ...sameOrigin, cookie },
      payload: { id: randomUUID(), name },
    });

  const count = async (query: ReturnType<typeof sql>) =>
    (await database.db.execute(query)).rows.length;

  it("ACC-3.1: a verified account signs in, and after sign-out the next request is a new guest", async () => {
    start();
    const account = await verifiedAccount(app, fake);

    const response = await signInRequest(app, account);

    expect(response.statusCode).toBe(200);
    expect(response.headers["set-cookie"]).toBeDefined();
    const cookie = cookieOf(response);
    expect(
      (await session(cookie)).json<{ user: { email: string } }>().user,
    ).toMatchObject({ email: account.email, isAnonymous: false });

    const out = await app.inject({
      method: "POST",
      url: "/api/auth/sign-out",
      headers: { ...sameOrigin, cookie },
      payload: {},
    });
    expect(out.statusCode).toBe(200);
    expect([out.headers["set-cookie"]].flat().join("\n")).toMatch(/Max-Age=0/i);
    expect((await session(cookie)).json()).toBeNull();

    const next = await app.inject({
      method: "POST",
      url: "/api/auth/sign-in/anonymous",
      headers: { ...sameOrigin, "x-forwarded-for": "198.51.100.7" },
      payload: {},
    });
    expect(next.statusCode).toBe(200);
    const guest = next.json<{ user: { id: string } }>().user.id;
    expect(
      await count(sql`SELECT 1 FROM workspaces WHERE user_id = ${guest}`),
    ).toBe(0);
  });

  it("ACC-3.2: an unknown address, a guest's and a wrong password answer the same, each with one password hash", async () => {
    start();
    const account = await verifiedAccount(app, fake);
    const guestEmail = `${randomUUID()}@example.com`;
    // A guest's address: an unverified sign-up leaves no account to sign in to.
    await registerAndGetLink(app, fake, {
      name: "G",
      email: guestEmail,
      password: "correct horse battery",
    });
    const attempts = [
      { email: `${randomUUID()}@example.com`, password: "wrong horse battery" },
      { email: guestEmail, password: "wrong horse battery" },
      { email: account.email, password: "wrong horse battery" },
    ];

    const answers = [];
    for (const attempt of attempts) {
      const before = work;
      const response = await signInRequest(app, attempt);
      expect(work - before).toBe(1);
      answers.push(response);
    }

    for (const response of answers) {
      expect(response.statusCode).toBe(401);
      expect(response.json()).toEqual(answers[0]?.json());
    }
    expect(answers[0]?.json()).toMatchObject({
      code: "INVALID_EMAIL_OR_PASSWORD",
    });
  });

  it("ACC-3.2: a guest's own session (an anonymous user) has no password to sign in with", async () => {
    start();
    const cookie = await signIn(app);
    const { user } = (await session(cookie)).json<{
      user: { email: string };
    }>();

    const before = work;
    const response = await signInRequest(app, {
      email: user.email,
      password: "correct horse battery",
    });

    expect(response.statusCode).toBe(401);
    expect(response.json()).toMatchObject({
      code: "INVALID_EMAIL_OR_PASSWORD",
    });
    expect(work - before).toBe(1);
  });

  it("ACC-3.11: an unverified account with the right password answers 403 EMAIL_NOT_VERIFIED and sends no email", async () => {
    start();
    const unverified = {
      email: `${randomUUID()}@example.com`,
      password: "correct horse battery",
    };
    await registerAndGetLink(app, fake, { name: "U", ...unverified });
    const sent = fake.sent.length;

    const right = await signInRequest(app, unverified);
    await new Promise((resolve) => setImmediate(resolve));

    expect(right.statusCode).toBe(403);
    expect(right.json()).toMatchObject({ code: "EMAIL_NOT_VERIFIED" });
    expect(right.headers["set-cookie"]).toBeUndefined();
    expect(fake.sent).toHaveLength(sent);

    const wrong = await signInRequest(app, {
      ...unverified,
      password: "wrong horse battery",
    });
    expect(wrong.statusCode).toBe(401);
    expect(wrong.json()).toMatchObject({ code: "INVALID_EMAIL_OR_PASSWORD" });
    expect(fake.sent).toHaveLength(sent);
  });

  it("ACC-3.12: signing in with a guest's cookie leaves the guest and its workspace untouched", async () => {
    start();
    const account = await verifiedAccount(app, fake);
    const guestCookie = await signIn(app);
    expect((await createList(guestCookie, "Guest list")).statusCode).toBe(201);
    const snapshot = async () =>
      (
        await database.db.execute(
          sql`SELECT u.*, w.id AS workspace, (SELECT count(*) FROM lists) AS lists
              FROM users u JOIN workspaces w ON w.user_id = u.id
              WHERE u.is_anonymous`,
        )
      ).rows;
    const before = await snapshot();
    expect(before).toHaveLength(1);

    const response = await signInRequest(app, account, { cookie: guestCookie });

    expect(response.statusCode).toBe(200);
    expect(await snapshot()).toEqual(before);
    const seen = await lists(cookieOf(response));
    expect(seen.json<{ lists: unknown[] }>().lists).toHaveLength(0);
  });

  it("ACC-2.8: the account's lists read from two sign-ins are the same", async () => {
    start();
    const account = await verifiedAccount(app, fake);
    const first = cookieOf(await signInRequest(app, account));
    const created = await createList(first, "Mine");
    expect(created.statusCode).toBe(201);

    const second = cookieOf(await signInRequest(app, account));

    const names = (cookie: string) =>
      lists(cookie).then((r) =>
        r.json<{ lists: { name: string }[] }>().lists.map((l) => l.name),
      );
    expect(await names(second)).toContain("Mine");
    expect(await names(second)).toEqual(await names(first));
  });

  it("Review Focus 1: Better Auth 1.7.25's anonymous plugin: a sign-in with a cookie whose session row is gone answers 200 but clears the session cookie", async () => {
    start();
    const account = await verifiedAccount(app, fake);
    const stale = await signIn(app);
    await database.db.execute(sql`DELETE FROM sessions`);

    const response = await signInRequest(app, account, { cookie: stale });

    // The upgrade that fixes this fails here: drop get-session-first then.
    expect(response.statusCode).toBe(200);
    const header = [response.headers["set-cookie"]].flat().join("\n");
    expect(header).toMatch(/better-auth\.session_token=; Max-Age=0/);
    expect(
      response.cookies.some((c) => c.name.endsWith("session_token") && c.value),
    ).toBe(false);
  });

  it("Review Focus 1: a get-session first clears a dead cookie, so the sign-in after it answers 200 with the account's cookie", async () => {
    start();
    const account = await verifiedAccount(app, fake);
    const stale = await signIn(app);
    await database.db.execute(sql`DELETE FROM sessions`);

    const cleared = await session(stale);
    expect(cleared.json()).toBeNull();
    const response = await signInRequest(app, account);

    expect(response.statusCode).toBe(200);
    expect(
      (await session(cookieOf(response))).json<{ user: { email: string } }>()
        .user.email,
    ).toBe(account.email);
  });

  it("an address in upper case signs in", async () => {
    start();
    const account = await verifiedAccount(app, fake);

    const response = await signInRequest(app, {
      ...account,
      email: account.email.toUpperCase(),
    });

    expect(response.statusCode).toBe(200);
  });

  it("a converted guest's cookie signs in, and the new cookie reads lists", async () => {
    start();
    const account = await verifiedAccount(app, fake);
    const guest = await signIn(app);
    await database.db.execute(
      sql`UPDATE users SET converted_at = now() WHERE is_anonymous`,
    );

    const response = await signInRequest(app, account, { cookie: guest });

    expect(response.statusCode).toBe(200);
    expect((await lists(cookieOf(response))).statusCode).toBe(200);
  });

  it("logs no address and no password, for a failed and a successful sign-in", async () => {
    start();
    const account = await verifiedAccount(app, fake);
    const wrong = `wrong-${randomUUID()}`;

    await signInRequest(app, { ...account, password: wrong });
    await signInRequest(app, account);

    const text = JSON.stringify(log.lines());
    expect(text).not.toContain(account.email);
    expect(text).not.toContain(account.password);
    expect(text).not.toContain(wrong);
  });
});
