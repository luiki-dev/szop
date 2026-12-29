// What is tested: the session hook (session.ts), on the real app with a small
// route that answers who the user is.
//
// Cases:
// - sessionHook:
//   - ACC-1.3: without a cookie there is no user and no Set-Cookie
//   - answers the user's ID after sign-in
//   - ACC-1.7: a session lasts 31 days
//   - ACC-1.7: a read with 2 days left renews the session and the cookie
//   - ACC-3.8: an expired session answers 401 session_ended
//   - NFR-4.9, ACC-3.8: a deleted session answers 401 session_ended at once and
//     clears the cookie
//   - a cookie with a foreign signature is a visitor
//   - a database that fails is 500, not session_ended
//   - ACC-2.11: a converted guest's session answers 401 guest_converted on
//     every request
// - an ended session on the real routes:
//   - ACC-3.8: the lists and get-session answer 401 session_ended and clear the
//     cookie
//   - ACC-3.8: the login, the resend, the forgotten password and the health
//     check work with its cookie
//   - without a cookie, or with a foreign one, get-session answers null
//   - a cookie of the https origin, signed with the same secret, is a visitor
//   - LNG-2.2: the answer is in the request's language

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
import {
  nextIp,
  noEmail,
  noLimiter,
  sameOrigin,
  signIn,
} from "../test/auth.ts";
import { silentLog } from "../test/log.ts";
import { testCatalog } from "../test/catalog.ts";
import { testConfig } from "../test/config.ts";
import { useTestDatabase } from "../test/database.ts";
import { createAuth } from "./auth.ts";
import { sessionHook } from "./session.ts";
import { testRedis } from "../test/redis.ts";

const day = 24 * 60 * 60 * 1000;

describe("sessionHook", () => {
  const database = useTestDatabase();
  let app: FastifyInstance;

  beforeEach(() => {
    const config = testConfig();
    // The same secret and origin as the app's own, so the cookies verify.
    const auth = createAuth({
      email: noEmail,
      limiter: noLimiter,
      log: silentLog,
      db: database.db,
      secret: config.betterAuthSecret,
      origin: config.appOrigin,
    });
    app = buildApp({
      config,
      db: database.db,
      catalog: testCatalog,
      redis: testRedis(),
    });
    // A scope of its own, as the lists routes get theirs (Task 3).
    void app.register((scope) => {
      scope.addHook("preHandler", sessionHook(auth, database.db));
      scope.get("/api/whoami", (request) => ({ user: request.user }));
    });
  });

  afterEach(async () => {
    await app.close();
  });

  function whoami(cookie?: string) {
    return app.inject({
      method: "GET",
      url: "/api/whoami",
      headers: cookie === undefined ? {} : { cookie },
    });
  }

  async function expiresAt(): Promise<number> {
    const result = await database.db.execute<{ expires_at: Date }>(
      sql`SELECT expires_at FROM sessions`,
    );
    return new Date(result.rows[0]?.expires_at ?? NaN).getTime();
  }

  it("ACC-1.3: without a cookie there is no user and no Set-Cookie", async () => {
    const response = await whoami();
    expect(response.json()).toEqual({ user: null });
    expect(response.headers["set-cookie"]).toBeUndefined();
  });

  it("answers the user's ID after sign-in", async () => {
    const cookie = await signIn(app);
    const response = await whoami(cookie);
    const ids = await database.db.execute<{ id: string; sid: string }>(
      sql`SELECT user_id AS id, id AS sid FROM sessions`,
    );
    expect(response.json()).toEqual({
      user: {
        id: ids.rows[0]?.id,
        sessionId: ids.rows[0]?.sid,
        isAnonymous: true,
      },
    });
  });

  it("ACC-1.7: a session lasts 31 days", async () => {
    await signIn(app);
    expect(
      Math.abs((await expiresAt()) - (Date.now() + 31 * day)),
    ).toBeLessThan(60_000);
  });

  it("ACC-1.7: a read with 2 days left renews the session and the cookie", async () => {
    const cookie = await signIn(app);
    await database.db.execute(
      sql`UPDATE sessions SET expires_at = now() + interval '2 days'`,
    );

    const response = await whoami(cookie);

    expect(
      Math.abs((await expiresAt()) - (Date.now() + 31 * day)),
    ).toBeLessThan(60_000);
    const header = [response.headers["set-cookie"]].flat().join("\n");
    const maxAge = Number(/Max-Age=(\d+)/i.exec(header)?.[1]);
    expect(Math.abs(maxAge - 31 * 24 * 3600)).toBeLessThan(120);
  });

  // Signed by another secret: nothing of ours.
  const foreign = `better-auth.session_token=${encodeURIComponent(`abc.${"A".repeat(43)}=`)}`;

  function expectEnded(response: Awaited<ReturnType<typeof whoami>>) {
    expect(response.statusCode).toBe(401);
    expect(response.json()).toMatchObject({
      error: { code: "session_ended" },
    });
    expect([response.headers["set-cookie"]].flat().join("\n")).toMatch(
      /better-auth\.session_token=; Max-Age=0/,
    );
  }

  it("ACC-3.8: an expired session answers 401 session_ended", async () => {
    const cookie = await signIn(app);
    await database.db.execute(
      sql`UPDATE sessions SET expires_at = now() - interval '1 minute'`,
    );
    const response = await whoami(cookie);
    expectEnded(response);
    expect(response.json()).toMatchObject({
      error: { message: "You were logged out." },
    });
  });

  it("NFR-4.9, ACC-3.8: a deleted session answers 401 session_ended at once and clears the cookie", async () => {
    const cookie = await signIn(app);
    await database.db.execute(sql`DELETE FROM sessions`);
    expectEnded(await whoami(cookie));
  });

  it("a cookie with a foreign signature is a visitor", async () => {
    const response = await whoami(foreign);
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ user: null });
  });

  it("a database that fails is 500, not session_ended", async () => {
    const cookie = await signIn(app);
    // Not a `finally`: a test that times out never reaches it.
    onTestFinished(async () => {
      await database.db.execute(
        sql`ALTER TABLE IF EXISTS gone RENAME TO sessions`,
      );
    });
    await database.db.execute(sql`ALTER TABLE sessions RENAME TO gone`);

    expect((await whoami(cookie)).statusCode).toBe(500);
  });

  describe("an ended session on the real routes", () => {
    async function ended(): Promise<string> {
      const cookie = await signIn(app);
      await database.db.execute(sql`DELETE FROM sessions`);
      return cookie;
    }

    function request(method: "GET" | "POST", url: string, cookie: string) {
      return app.inject({
        method,
        url,
        headers: { ...sameOrigin, cookie, "x-forwarded-for": nextIp() },
        ...(method === "POST" && {
          payload: {
            id: "0198a000-0000-7000-8000-000000000001",
            name: "Party",
            email: "nobody@example.com",
            password: "a long enough phrase",
          },
        }),
      });
    }

    it.each([
      ["GET", "/api/lists"],
      ["POST", "/api/lists"],
      ["GET", "/api/auth/get-session"],
    ] as const)(
      "ACC-3.8: %s %s answers 401 session_ended and clears the cookie",
      async (method, url) => {
        expectEnded(await request(method, url, await ended()));
      },
    );

    it("ACC-3.8: the login, the resend, the forgotten password and the health check work with its cookie", async () => {
      const cookie = await ended();

      const login = await request("POST", "/api/auth/sign-in/email", cookie);
      expect(login.json()).toMatchObject({
        code: "INVALID_EMAIL_OR_PASSWORD",
      });
      for (const url of ["/api/registration/resend", "/api/password/forgot"]) {
        const response = await app.inject({
          method: "POST",
          url,
          headers: { ...sameOrigin, cookie, "x-forwarded-for": nextIp() },
          payload: { email: "nobody@example.com" },
        });
        expect(response.statusCode).toBe(204);
      }
      expect((await request("GET", "/api/health", cookie)).statusCode).toBe(
        200,
      );
    });

    it.each([undefined, foreign])(
      "get-session answers null with the cookie %s",
      async (cookie) => {
        const response = await request(
          "GET",
          "/api/auth/get-session",
          cookie ?? "",
        );
        expect(response.statusCode).toBe(200);
        expect(response.json()).toBeNull();
      },
    );

    // Left by another environment on localhost, whose ports share cookies.
    it("a cookie of the https origin, signed with the same secret, is a visitor", async () => {
      const cookie = `__Host-${await ended()}`;

      const lists = await request("GET", "/api/lists", cookie);
      expect(lists.statusCode).toBe(200);
      expect(lists.json()).toMatchObject({ lists: [] });
      const session = await request("GET", "/api/auth/get-session", cookie);
      expect(session.statusCode).toBe(200);
      expect(session.json()).toBeNull();
    });

    it("LNG-2.2: the answer is in the request's language", async () => {
      const response = await app.inject({
        method: "GET",
        url: "/api/lists",
        headers: { cookie: await ended(), "accept-language": "pl" },
      });
      expect(response.json()).toMatchObject({
        error: { code: "session_ended", message: "Nastąpiło wylogowanie." },
      });
    });
  });

  it("ACC-2.11: a converted guest's session answers 401 guest_converted on every request", async () => {
    const cookie = await signIn(app);
    await database.db.execute(sql`UPDATE users SET converted_at = now()`);

    const response = await whoami(cookie);

    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual({
      error: {
        code: "guest_converted",
        message: "Your address was confirmed in another browser.",
      },
    });
    const again = await whoami(cookie);
    expect(again.statusCode).toBe(401);
    expect(again.json()).toMatchObject({ error: { code: "guest_converted" } });
  });
});
