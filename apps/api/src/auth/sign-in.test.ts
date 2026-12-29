// What is tested: logging in and out through the real app, the limits on
// logins, and what happens when Redis is down.
//
// Cases:
// - sign-in and sign-out:
//   - ACC-3.1: a verified account signs in, and after sign-out the next request
//     is a new guest
//   - ACC-3.2: an unknown address, a guest's and a wrong password answer the
//     same, each with one password hash
//   - ACC-3.2: a guest's own session (an anonymous user) has no password to
//     sign in with
//   - ACC-3.11: an unverified account with the right password answers 403
//     EMAIL_NOT_VERIFIED and sends no email
//   - ACC-3.12: signing in with a guest's cookie leaves the guest and its
//     workspace untouched
//   - ACC-2.8: the account's lists read from two sign-ins are the same
//   - Review Focus 1: Better Auth 1.7.25's anonymous plugin: a sign-in with a
//     cookie whose session row is gone answers 200 but clears the session
//     cookie
//   - Review Focus 1: a get-session first clears a dead cookie, so the sign-in
//     after it answers 200 with the account's cookie
//   - an address in upper case signs in
//   - a converted guest's cookie signs in, and the new cookie reads lists
//   - logs no address and no password, for a failed and a successful sign-in
//   - LIM-4.3: login limits:
//     - per address: 10 logins, right or wrong, then 429, also with the right
//       password
//     - per email: 10 wrong passwords from new addresses, then 429 for the
//       right one too
//     - the lock is the same for an address with no account
//     - LIM-4.12: a right password after 9 wrong ones starts the count again
//     - LIM-4.12: after 10 wrong ones a right one is refused and clears nothing
//     - LIM-4.12: the 10th wrong one starts the 15 minutes again
//     - LIM-4.12: a 403 gives only its own try back
//     - an email that is an array or an object takes nothing from the email
//       counter
//     - a 400 and a 403 are given back to the email counter
//     - the address in another letter case shares the count
//     - 20 parallel wrong logins from 20 addresses hash 10 times
//     - holds with another spelling of the path: a trailing slash, a query
//       string, a dot segment, an encoded letter, a double slash
//   - LIM-4.11: Redis down:
//     - a count that cannot be cleared or held is logged, and the answer stays
//     - answers 503 on both sign-in endpoints; get-session and sign-out work

import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../app.ts";
import { nextIp, sameOrigin, signIn } from "../test/auth.ts";
import { testCatalog } from "../test/catalog.ts";
import { testConfig } from "../test/config.ts";
import { useTestDatabase } from "../test/database.ts";
import { captureLog } from "../test/log.ts";
import {
  fakeEmail,
  registerAndGetLink,
  settle,
  signInRequest,
  verifiedAccount,
} from "../test/registration.ts";
import { closedPort, testRedis, testRedisAt } from "../test/redis.ts";

describe("sign-in and sign-out", () => {
  const database = useTestDatabase();
  let app: FastifyInstance;
  let fake: ReturnType<typeof fakeEmail>;
  let log: ReturnType<typeof captureLog>;
  let work = 0;

  let prefix: string;

  afterEach(async () => {
    vi.restoreAllMocks();
    await app.close();
  });

  function start(redis = testRedis()) {
    fake = fakeEmail();
    log = captureLog();
    work = 0;
    const config = testConfig({ logLevel: "info" });
    prefix = config.redis.keyPrefix;
    app = buildApp({
      config,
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
      redis,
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
    expect((await session(cookie)).json()).toMatchObject({
      error: { code: "session_ended" },
    });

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
    // Each probe's own email arrives behind any email still on its way.
    let expected = sent;
    const probe = async () => {
      await settle(app, fake);
      return ++expected;
    };

    const right = await signInRequest(app, unverified);
    const afterRight = await probe();

    expect(right.statusCode).toBe(403);
    expect(right.json()).toMatchObject({ code: "EMAIL_NOT_VERIFIED" });
    expect(right.headers["set-cookie"]).toBeUndefined();
    expect(fake.sent).toHaveLength(afterRight);

    const wrong = await signInRequest(app, {
      ...unverified,
      password: "wrong horse battery",
    });
    expect(wrong.statusCode).toBe(401);
    expect(wrong.json()).toMatchObject({ code: "INVALID_EMAIL_OR_PASSWORD" });
    expect(fake.sent).toHaveLength(await probe());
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
    expect(cleared.json()).toMatchObject({
      error: { code: "session_ended" },
    });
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

  describe("LIM-4.3: login limits", () => {
    const wrong = "wrong horse battery";

    const accountOf = async () => {
      start();
      return verifiedAccount(app, fake);
    };

    // Each try from a new address, so only the email's counter can refuse.
    const tries = async (email: string, password: string, count: number) => {
      const statuses = [];
      for (let i = 0; i < count; i++) {
        statuses.push(
          (await signInRequest(app, { email, password })).statusCode,
        );
      }
      return statuses;
    };

    it("per address: 10 logins, right or wrong, then 429, also with the right password", async () => {
      const account = await accountOf();
      const ip = nextIp();
      for (let i = 0; i < 10; i++) {
        const password = i % 2 ? account.password : wrong;
        const response = await signInRequest(
          app,
          { email: account.email, password },
          { ip },
        );
        expect(response.statusCode).toBe(i % 2 ? 200 : 401);
      }

      const refused = await signInRequest(app, account, { ip });

      expect(refused.statusCode).toBe(429);
      expect(refused.json()).toEqual({
        error: {
          code: "too_many_requests",
          message: "Too many tries. Try again in 15 minutes.",
        },
      });
      expect((await signInRequest(app, account)).statusCode).toBe(200);
    });

    it("per email: 10 wrong passwords from new addresses, then 429 for the right one too", async () => {
      const account = await accountOf();

      expect(await tries(account.email, wrong, 10)).toEqual(
        Array<number>(10).fill(401),
      );

      expect((await signInRequest(app, account)).statusCode).toBe(429);
    });

    it("the lock is the same for an address with no account", async () => {
      const account = await accountOf();
      const unknown = {
        email: `${randomUUID()}@example.com`,
        password: account.password,
      };
      const start = Date.now();
      await tries(account.email, wrong, 10);
      await tries(unknown.email, wrong, 10);

      const known = await signInRequest(app, account);
      const none = await signInRequest(app, unknown);

      expect(none.statusCode).toBe(known.statusCode);
      expect(none.body).toBe(known.body);
      const keep = (headers: Record<string, unknown>) =>
        Object.entries(headers).filter(
          ([name]) => name !== "date" && name !== "retry-after",
        );
      expect(keep(none.headers)).toEqual(keep(known.headers));
      // The windows of 15 minutes began at different tries, so each wait is
      // shorter by no more than the time since the first try.
      const passed = Math.ceil((Date.now() - start) / 1000);
      for (const r of [known, none]) {
        const wait = Number(r.headers["retry-after"]);
        expect(wait).toBeGreaterThanOrEqual(900 - passed);
        expect(wait).toBeLessThanOrEqual(900);
      }
    });

    it("LIM-4.12: a right password after 9 wrong ones starts the count again", async () => {
      const account = await accountOf();
      await tries(account.email, wrong, 9);

      expect((await signInRequest(app, account)).statusCode).toBe(200);

      expect(await tries(account.email, wrong, 11)).toEqual([
        ...Array<number>(10).fill(401),
        429,
      ]);
    });

    it("LIM-4.12: after 10 wrong ones a right one is refused and clears nothing", async () => {
      const account = await accountOf();
      await tries(account.email, wrong, 10);

      expect((await signInRequest(app, account)).statusCode).toBe(429);
      expect(await tries(account.email, wrong, 1)).toEqual([429]);
    });

    it("LIM-4.12: the 10th wrong one starts the 15 minutes again", async () => {
      const account = await accountOf();
      await tries(account.email, wrong, 9);
      // As if almost all of the window had passed.
      const keys = await testRedis().keys(
        `${prefix}limit:passwordFailuresPerEmail:*`,
      );
      expect(keys).toHaveLength(1);
      await testRedis().pExpire(String(keys[0]), 5000);

      await tries(account.email, wrong, 1);

      const refused = await signInRequest(app, account);
      expect(Number(refused.headers["retry-after"])).toBeGreaterThan(890);
    });

    it("LIM-4.12: a 403 gives only its own try back", async () => {
      start();
      const unverified = {
        email: `${randomUUID()}@example.com`,
        password: "correct horse battery",
      };
      await registerAndGetLink(app, fake, { name: "U", ...unverified });
      await tries(unverified.email, wrong, 9);

      expect(await tries(unverified.email, unverified.password, 1)).toEqual([
        403,
      ]);

      expect(await tries(unverified.email, wrong, 2)).toEqual([401, 429]);
    });

    it.each([
      ["an array", ["a@example.com"]],
      ["an object", { address: "a@example.com" }],
    ])(
      "an email that is %s takes nothing from the email counter",
      async (_, email) => {
        start();
        for (let i = 0; i < 12; i++) {
          // The helper's body type is the account's; this one is not.
          const response = await signInRequest(app, {
            email,
            password: wrong,
          } as never);
          expect(response.statusCode).toBe(400);
        }
      },
    );

    it("a 400 and a 403 are given back to the email counter", async () => {
      start();
      const unverified = {
        email: `${randomUUID()}@example.com`,
        password: "correct horse battery",
      };
      await registerAndGetLink(app, fake, { name: "U", ...unverified });

      // Not an address: Better Auth answers 400, from a new address each time.
      expect(await tries("not an address", wrong, 12)).toEqual(
        Array<number>(12).fill(400),
      );
      expect(await tries(unverified.email, unverified.password, 12)).toEqual(
        Array<number>(12).fill(403),
      );
    });

    it("the address in another letter case shares the count", async () => {
      const account = await accountOf();
      await tries(account.email, wrong, 5);
      await tries(account.email.toUpperCase(), wrong, 5);

      expect((await signInRequest(app, account)).statusCode).toBe(429);
    });

    it("20 parallel wrong logins from 20 addresses hash 10 times", async () => {
      const account = await accountOf();
      const before = work;

      const responses = await Promise.all(
        Array.from({ length: 20 }, () =>
          signInRequest(app, { email: account.email, password: wrong }),
        ),
      );

      expect(work - before).toBe(10);
      expect(responses.filter((r) => r.statusCode === 401)).toHaveLength(10);
      expect(responses.filter((r) => r.statusCode === 429)).toHaveLength(10);
    });

    it.each([
      ["a trailing slash", "/api/auth/sign-in/email/"],
      ["a query string", "/api/auth/sign-in/email?x=1"],
      ["a dot segment", "/api/auth/sign-in/./email"],
      ["a percent-encoded letter", "/api/auth/sign-in/%65mail"],
      ["a double slash", "/api/auth//sign-in/email"],
    ])("holds with %s", async (_, url) => {
      const account = await accountOf();
      await tries(account.email, wrong, 10);

      const response = await app.inject({
        method: "POST",
        url,
        headers: { ...sameOrigin, "x-forwarded-for": nextIp() },
        payload: account,
      });

      expect([404, 429]).toContain(response.statusCode);
    });
  });

  describe("LIM-4.11: Redis down", () => {
    const failed = () =>
      log.lines().filter((line) => line.msg === "Limit update failed");

    it("a count that cannot be cleared is logged, and the login answers 200", async () => {
      start();
      const account = await verifiedAccount(app, fake);
      const del = vi
        .spyOn(testRedis(), "del")
        .mockRejectedValue(new Error("down"));

      expect((await signInRequest(app, account)).statusCode).toBe(200);

      expect(del).toHaveBeenCalledOnce();
      await vi.waitFor(() => {
        expect(failed()).toHaveLength(1);
      });
    });

    it("a count that cannot be held is logged, and the login answers 401", async () => {
      start();
      const account = await verifiedAccount(app, fake);
      const redis = testRedis();
      const run = redis.eval.bind(redis);
      // The script that only sets an expiry is holdIfFull's.
      vi.spyOn(redis, "eval").mockImplementation((script, options) =>
        String(script).includes("PEXPIRE") && !/INCR|ZADD/.test(String(script))
          ? Promise.reject(new Error("down"))
          : run(script, options),
      );

      const response = await signInRequest(app, {
        ...account,
        password: "wrong horse battery",
      });

      expect(response.statusCode).toBe(401);
      await vi.waitFor(() => {
        expect(failed()).toHaveLength(1);
      });
    });

    it("answers 503 on both sign-in endpoints; get-session and sign-out work", async () => {
      start();
      const cookie = await signIn(app);
      await app.close();
      const redis = testRedisAt({ port: await closedPort() });
      start(redis);

      for (const [url, payload] of [
        ["/api/auth/sign-in/anonymous", {}],
        [
          "/api/auth/sign-in/email",
          { email: "a@example.com", password: "wrong horse battery" },
        ],
      ] as const) {
        const response = await app.inject({
          method: "POST",
          url,
          headers: { ...sameOrigin, "x-forwarded-for": nextIp() },
          payload,
        });
        expect(response.statusCode, url).toBe(503);
        expect(response.json()).toEqual({
          error: {
            code: "service_unavailable",
            message:
              "This isn't working right now. Try again in a few minutes.",
          },
        });
      }
      expect((await session(cookie)).statusCode).toBe(200);
      const out = await app.inject({
        method: "POST",
        url: "/api/auth/sign-out",
        headers: { ...sameOrigin, cookie },
        payload: {},
      });
      expect(out.statusCode).toBe(200);
      redis.destroy();
    });
  });
});
