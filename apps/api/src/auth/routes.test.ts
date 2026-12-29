// What is tested: the routes under /api/auth (routes.ts): which endpoints are
// open, the cookies, and the limit on new guests.
//
// Cases:
// - /api/auth:
//   - signs in anonymously: a cookie, an anonymous user, no workspace
//   - answers 403 to a sign-in without Sec-Fetch-Site and Origin
//   - answers 415 to a sign-in that is not JSON
//   - NFR-4.9: on an https origin the cookie is __Host-, HttpOnly, Secure,
//     SameSite=Lax, Path=/, without Domain
//   - NFR-4.9: on an http origin the cookie has no prefix and no Secure
//   - passes the JSON body, the status and the headers of Better Auth through
//   - NFR-4.12: any other path or method under /api/auth answers 404 in the
//     error format
//   - NFR-4.12: sign-up and verify-email answer; send-verification-email
//     answers 404
//   - NFR-4.12: /sign-in/email is open, and an unlisted sign-in path still
//     answers 404
//   - NFR-4.13: a body larger than 16 KiB answers 413, on an auth route and on
//     another
//   - LIM-4.1: guests per address:
//     - refuses the 11th guest of one address, not another address
//     - refuses the 11th guest behind a forged address
//     - LIM-4.10: two instances count together
//     - LIM-4.7: two addresses of one /64 share the count
//     - gives the try back when the answer is not 200
//     - holds with another spelling of the path: a trailing slash, a query
//       string, a dot segment, a backslash, an encoded letter and others
//   - a refund that fails leaves Better Auth's answer unchanged
//   - a handler that throws:
//     - gives a guest's try back: a 500 is not a 200
//     - gives the email's try back: a 500 is not a 401
//   - stores the client's address with the session, not a forged one
//   - trusts only its own origin and sets no default proxies or Secure on http
//   - NFR-4.9: on an https origin every cookie is Secure

import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import Fastify, { type FastifyInstance } from "fastify";
import { afterEach, describe, expect, it } from "vitest";
import { buildApp } from "../app.ts";
import { errorHandler } from "../errors.ts";
import { createRateLimiter } from "../limits/limiter.ts";
import { defaultLimits } from "../limits/limits.ts";
import { createAuth, type Auth } from "./auth.ts";
import { authRoutes } from "./routes.ts";
import {
  nextIp,
  noEmail,
  noLimiter,
  sameOrigin,
  signIn,
} from "../test/auth.ts";
import { testCatalog } from "../test/catalog.ts";
import { testConfig } from "../test/config.ts";
import { silentLog } from "../test/log.ts";
import { useTestDatabase } from "../test/database.ts";
import type { Config } from "../config.ts";
import { testRedis } from "../test/redis.ts";

describe("/api/auth", () => {
  const database = useTestDatabase();
  let app: FastifyInstance;

  afterEach(async () => {
    await app.close();
  });

  function start(overrides: Partial<Config> = {}): FastifyInstance {
    app = buildApp({
      config: testConfig(overrides),
      db: database.db,
      catalog: testCatalog,
      redis: testRedis(),
    });
    return app;
  }

  function signInRequest(headers: Record<string, string> = sameOrigin) {
    return start().inject({
      method: "POST",
      url: "/api/auth/sign-in/anonymous",
      headers,
      payload: {},
    });
  }

  it("signs in anonymously: a cookie, an anonymous user, no workspace", async () => {
    const response = await signInRequest();

    expect(response.statusCode).toBe(200);
    expect(response.cookies).toHaveLength(1);
    const users = await database.db.execute<{
      id: string;
      is_anonymous: boolean;
    }>(sql`SELECT id, is_anonymous FROM users`);
    expect(users.rows).toHaveLength(1);
    expect(users.rows[0]?.is_anonymous).toBe(true);
    expect(users.rows[0]?.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    const workspaces = await database.db.execute(sql`SELECT 1 FROM workspaces`);
    expect(workspaces.rows).toHaveLength(0);
  });

  it("answers 403 to a sign-in without Sec-Fetch-Site and Origin", async () => {
    const response = await signInRequest({
      "content-type": "application/json",
    });
    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({
      error: { code: "forbidden_cross_site" },
    });
  });

  it("answers 415 to a sign-in that is not JSON", async () => {
    const response = await signInRequest({
      ...sameOrigin,
      "content-type": "text/plain",
    });
    expect(response.statusCode).toBe(415);
  });

  it("NFR-4.9: on an https origin the cookie is __Host-, HttpOnly, Secure, SameSite=Lax, Path=/, without Domain", async () => {
    app = buildApp({
      config: testConfig({ appOrigin: "https://szop.test" }),
      db: database.db,
      catalog: testCatalog,
      redis: testRedis(),
    });
    const response = await app.inject({
      method: "POST",
      url: "/api/auth/sign-in/anonymous",
      headers: { ...sameOrigin, origin: "https://szop.test" },
      payload: {},
    });

    expect(response.statusCode).toBe(200);
    const header = [response.headers["set-cookie"]].flat().join("\n");
    expect(header).toMatch(/^__Host-better-auth\.session_token=/);
    expect(header).toMatch(/; HttpOnly/i);
    expect(header).toMatch(/; Secure/i);
    expect(header).toMatch(/; SameSite=Lax/i);
    expect(header).toMatch(/; Path=\//i);
    expect(header).not.toMatch(/; Domain=/i);
  });

  it("NFR-4.9: on an http origin the cookie has no prefix and no Secure", async () => {
    const response = await signInRequest();
    const header = [response.headers["set-cookie"]].flat().join("\n");
    expect(header).toMatch(/^better-auth\.session_token=/);
    expect(header).toMatch(/; HttpOnly/i);
    expect(header).not.toMatch(/; Secure/i);
    expect(header).toMatch(/; SameSite=Lax/i);
  });

  it("passes the JSON body, the status and the headers of Better Auth through", async () => {
    app = start();
    const cookie = await signIn(app);

    const session = await app.inject({
      method: "GET",
      url: "/api/auth/get-session",
      headers: { cookie },
    });
    expect(session.statusCode).toBe(200);
    expect(session.headers["content-type"]).toMatch(/application\/json/);
    expect(session.json()).toMatchObject({ user: { isAnonymous: true } });

    const out = await app.inject({
      method: "POST",
      url: "/api/auth/sign-out",
      headers: { ...sameOrigin, cookie },
      payload: {},
    });
    expect(out.statusCode).toBe(200);
  });

  it("NFR-4.12: any other path or method under /api/auth answers 404 in the error format", async () => {
    app = start();
    const cookie = await signIn(app);
    const rename = await app.inject({
      method: "POST",
      url: "/api/auth/update-user",
      headers: { ...sameOrigin, cookie },
      payload: { name: "Zed" },
    });
    expect(rename.statusCode).toBe(404);
    expect(rename.json()).toMatchObject({ error: { code: "not_found" } });
    const users = await database.db.execute<{ name: string }>(
      sql`SELECT name FROM users`,
    );
    expect(users.rows[0]?.name).not.toBe("Zed");

    // A query string on an allowed path still answers (not a 404).
    const withQuery = await app.inject({
      method: "GET",
      url: "/api/auth/get-session?disableCookieCache=true",
      headers: { cookie },
    });
    expect(withQuery.statusCode).toBe(200);

    for (const [method, url] of [
      ["GET", "/api/auth/no-such-endpoint"],
      ["GET", "/api/auth/sign-in/anonymous"],
      ["POST", "/api/auth/get-session"],
      ["GET", "/api/auth/list-sessions"],
      ["GET", "/api/auth/get-session/"],
      ["GET", "/api/auth//get-session"],
      ["HEAD", "/api/auth/list-sessions?x=get-session"],
    ] as const) {
      const response = await app.inject({
        method,
        url,
        headers: { ...sameOrigin, cookie },
        payload: method === "POST" ? {} : undefined,
      });
      expect(response.statusCode, `${method} ${url}`).toBe(404);
    }
  });

  it("NFR-4.12: sign-up and verify-email answer; send-verification-email answers 404", async () => {
    app = start();
    const verify = await app.inject({
      method: "GET",
      url: "/api/auth/verify-email?token=nope",
    });
    expect(verify.statusCode).toBe(401);
    expect(verify.json()).toHaveProperty("code", "INVALID_TOKEN");
    const send = await app.inject({
      method: "POST",
      url: "/api/auth/send-verification-email",
      headers: sameOrigin,
      payload: { email: "a@example.com" },
    });
    expect(send.statusCode).toBe(404);
    expect(send.json()).toMatchObject({ error: { code: "not_found" } });
  });

  it("NFR-4.12: /sign-in/email is open, and an unlisted sign-in path still answers 404", async () => {
    app = start();
    const open = await app.inject({
      method: "POST",
      url: "/api/auth/sign-in/email",
      headers: sameOrigin,
      payload: {
        email: "nobody@example.com",
        password: "correct horse battery",
      },
    });
    expect(open.statusCode).not.toBe(404);
    const closed = await app.inject({
      method: "POST",
      url: "/api/auth/sign-in/social",
      headers: sameOrigin,
      payload: {},
    });
    expect(closed.statusCode).toBe(404);
  });

  it("NFR-4.13: a body larger than 16 KiB answers 413, on an auth route and on another", async () => {
    app = start();
    const cookie = await signIn(app);
    const payload = { name: "x".repeat(16 * 1024) };
    for (const url of ["/api/auth/sign-in/anonymous", "/api/lists"]) {
      const response = await app.inject({
        method: "POST",
        url,
        headers: { ...sameOrigin, cookie },
        payload,
      });
      expect(response.statusCode, url).toBe(413);
    }
  });

  describe("LIM-4.1: guests per address", () => {
    const guest = (
      ip: string,
      options: { url?: string; cookie?: string } = {},
    ) =>
      app.inject({
        method: "POST",
        url: options.url ?? "/api/auth/sign-in/anonymous",
        headers: {
          ...sameOrigin,
          "x-forwarded-for": ip,
          ...(options.cookie ? { cookie: options.cookie } : {}),
        },
        payload: {},
      });

    async function tenGuests(ipOf: (i: number) => string) {
      for (let i = 0; i < 10; i++) {
        const response = await guest(ipOf(i));
        expect(response.statusCode, `guest ${String(i + 1)}`).toBe(200);
      }
    }

    it("refuses the 11th guest of one address, not another address", async () => {
      start();
      const ip = nextIp();
      await tenGuests(() => ip);

      const refused = await guest(ip);

      expect(refused.statusCode).toBe(429);
      expect(refused.json()).toEqual({
        error: {
          code: "too_many_requests",
          message: "Too many tries. Try again in 60 minutes.",
        },
      });
      expect(refused.headers["retry-after"]).toMatch(/^3[56]\d\d$/);
      expect((await guest(nextIp())).statusCode).toBe(200);
    });

    it("refuses the 11th guest behind a forged address", async () => {
      start();
      const ip = nextIp();
      await tenGuests(() => `${nextIp()}, ${ip}`);

      expect((await guest(`${nextIp()}, ${ip}`)).statusCode).toBe(429);
    });

    it("LIM-4.10: two instances count together", async () => {
      // The same Redis prefix is what makes them one service.
      const config = testConfig();
      start({ redis: config.redis });
      const second = buildApp({
        config,
        db: database.db,
        catalog: testCatalog,
        redis: testRedis(),
      });
      try {
        const ip = nextIp();
        for (const instance of [app, second, app, second, app]) {
          for (let i = 0; i < 2; i++) {
            const response = await instance.inject({
              method: "POST",
              url: "/api/auth/sign-in/anonymous",
              headers: { ...sameOrigin, "x-forwarded-for": ip },
              payload: {},
            });
            expect(response.statusCode).toBe(200);
          }
        }

        expect((await guest(ip)).statusCode).toBe(429);
        const other = await second.inject({
          method: "POST",
          url: "/api/auth/sign-in/anonymous",
          headers: { ...sameOrigin, "x-forwarded-for": ip },
          payload: {},
        });
        expect(other.statusCode).toBe(429);
      } finally {
        await second.close();
      }
    });

    it("LIM-4.7: two addresses of one /64 share the count", async () => {
      start();
      const n = nextIp().split(".").slice(2).join("");
      await tenGuests((i) => `2001:db8:${n}::${String(i + 1)}`);

      expect((await guest(`2001:db8:${n}:0:1::9`)).statusCode).toBe(429);
      expect((await guest(`2001:db8:${n}:1::1`)).statusCode).toBe(200);
    });

    it("gives the try back when the answer is not 200", async () => {
      start();
      const ip = nextIp();
      const cookie = await signIn(app);
      // A guest cannot sign in as a guest again: Better Auth answers 400.
      for (let i = 0; i < 12; i++) {
        expect((await guest(ip, { cookie })).statusCode).toBe(400);
      }

      await tenGuests(() => ip);
    });

    it.each([
      ["a trailing slash", "/api/auth/sign-in/anonymous/"],
      ["a query string", "/api/auth/sign-in/anonymous?x=1"],
      ["a dot segment", "/api/auth/sign-in/./anonymous"],
      ["a backslash", "/api/auth/sign-in\\anonymous"],
      ["a percent-encoded letter", "/api/auth/sign-in/%61nonymous"],
      ["a double slash", "/api/auth//sign-in/anonymous"],
      ["a double slash in front", "//api/auth/sign-in/anonymous"],
    ])("holds with %s", async (_, url) => {
      start();
      const ip = nextIp();
      await tenGuests(() => ip);

      // Either the routing refuses the spelling or the limit does; never a guest.
      expect([404, 429]).toContain((await guest(ip, { url })).statusCode);
    });
  });

  it("a refund that fails leaves Better Auth's answer unchanged", async () => {
    const fake = {
      options: { baseURL: "http://localhost" },
      handler: () =>
        Promise.resolve(new Response('{"code":"X"}', { status: 400 })),
    } as unknown as Auth;
    const plain = Fastify();
    plain.setErrorHandler(errorHandler);
    plain.register(authRoutes, {
      prefix: "/api",
      auth: fake,
      limiter: {
        consume: () => Promise.resolve(0),
        refund: () => Promise.reject(new Error("redis went away")),
        clear: () => Promise.resolve(),
        holdIfFull: () => Promise.resolve(),
        takeEmail: () => Promise.resolve(true),
      },
      secret: "s".repeat(32),
    });

    const response = await plain.inject({
      method: "POST",
      url: "/api/auth/sign-in/anonymous",
      payload: {},
    });
    await plain.close();

    expect(response.statusCode).toBe(400);
    expect(response.body).toBe('{"code":"X"}');
  });

  describe("a handler that throws", () => {
    // Better Auth answers its errors itself, so a throw is made with a fake.
    async function failing(
      path: string,
      body: object,
      ipOf: (i: number) => string,
    ) {
      const fake = {
        options: { baseURL: "http://localhost" },
        handler: () => Promise.reject(new Error("boom")),
      } as unknown as Auth;
      const plain = Fastify({ trustProxy: true });
      plain.setErrorHandler(errorHandler);
      plain.register(authRoutes, {
        prefix: "/api",
        auth: fake,
        limiter: createRateLimiter(testRedis(), {
          limits: defaultLimits,
          prefix: `test:${randomUUID()}:`,
        }),
        secret: "s".repeat(32),
      });
      const statuses = [];
      for (let i = 0; i < 12; i++) {
        const response = await plain.inject({
          method: "POST",
          url: `/api/auth${path}`,
          headers: { "x-forwarded-for": ipOf(i) },
          payload: body,
        });
        statuses.push(response.statusCode);
      }
      await plain.close();
      return statuses;
    }

    it("gives a guest's try back: a 500 is not a 200", async () => {
      expect(await failing("/sign-in/anonymous", {}, () => "10.9.9.9")).toEqual(
        Array<number>(12).fill(500),
      );
    });

    it("gives the email's try back: a 500 is not a 401", async () => {
      // Each try from its own address, so only the email counter can refuse.
      expect(
        await failing(
          "/sign-in/email",
          { email: "a@example.com", password: "x" },
          () => nextIp(),
        ),
      ).toEqual(Array<number>(12).fill(500));
    });
  });

  it("stores the client's address with the session, not a forged one", async () => {
    app = start();
    const ip = nextIp();

    // The client wrote the first entry; the proxy appended the second.
    const response = await app.inject({
      method: "POST",
      url: "/api/auth/sign-in/anonymous",
      headers: { ...sameOrigin, "x-forwarded-for": `6.6.6.6, ${ip}` },
      payload: {},
    });

    expect(response.statusCode).toBe(200);
    const rows = await database.db.execute<{ ip_address: string | null }>(
      sql`SELECT ip_address FROM sessions`,
    );
    expect(rows.rows.map((row) => row.ip_address)).toEqual([ip]);
  });

  it("trusts only its own origin and sets no default proxies or Secure on http", () => {
    const config = testConfig();
    const auth = createAuth({
      email: noEmail,
      limiter: noLimiter,
      log: silentLog,
      db: database.db,
      secret: config.betterAuthSecret,
      origin: config.appOrigin,
    });
    expect(auth.options.trustedOrigins).toEqual([config.appOrigin]);
    expect(auth.options.advanced.defaultCookieAttributes).toBeUndefined();
  });

  it("NFR-4.9: on an https origin every cookie is Secure", () => {
    const config = testConfig();
    const auth = createAuth({
      email: noEmail,
      limiter: noLimiter,
      log: silentLog,
      db: database.db,
      secret: config.betterAuthSecret,
      origin: "https://szop.test",
    });
    expect(auth.options.advanced.defaultCookieAttributes).toEqual({
      secure: true,
    });
  });
});
