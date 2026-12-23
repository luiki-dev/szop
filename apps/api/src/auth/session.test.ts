// What is tested: the session hook (session.ts), on the real app with a small
// route that answers who the user is.
//
// Cases:
// - sessionHook:
//   - ACC-1.3: without a cookie there is no user and no Set-Cookie
//   - answers the user's ID after sign-in
//   - ACC-1.7: a session lasts 30 days
//   - ACC-1.7: a read with 2 days left renews the session and the cookie
//   - an expired session is no user
//   - NFR-4.9: a deleted session is no user at once
//   - ACC-2.11: a converted guest's session answers 401 guest_converted on
//     every request

import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../app.ts";
import { noEmail, noLimiter, signIn } from "../test/auth.ts";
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

  it("ACC-1.7: a session lasts 30 days", async () => {
    await signIn(app);
    expect(
      Math.abs((await expiresAt()) - (Date.now() + 30 * day)),
    ).toBeLessThan(60_000);
  });

  it("ACC-1.7: a read with 2 days left renews the session and the cookie", async () => {
    const cookie = await signIn(app);
    await database.db.execute(
      sql`UPDATE sessions SET expires_at = now() + interval '2 days'`,
    );

    const response = await whoami(cookie);

    expect(
      Math.abs((await expiresAt()) - (Date.now() + 30 * day)),
    ).toBeLessThan(60_000);
    const header = [response.headers["set-cookie"]].flat().join("\n");
    const maxAge = Number(/Max-Age=(\d+)/i.exec(header)?.[1]);
    expect(Math.abs(maxAge - 30 * 24 * 3600)).toBeLessThan(120);
  });

  it("an expired session is no user", async () => {
    const cookie = await signIn(app);
    await database.db.execute(
      sql`UPDATE sessions SET expires_at = now() - interval '1 minute'`,
    );
    expect((await whoami(cookie)).json()).toEqual({ user: null });
  });

  it("NFR-4.9: a deleted session is no user at once", async () => {
    const cookie = await signIn(app);
    await database.db.execute(sql`DELETE FROM sessions`);
    expect((await whoami(cookie)).json()).toEqual({ user: null });
  });

  it("ACC-2.11: a converted guest's session answers 401 guest_converted on every request", async () => {
    const cookie = await signIn(app);
    await database.db.execute(sql`UPDATE users SET converted_at = now()`);

    const response = await whoami(cookie);

    expect(response.statusCode).toBe(401);
    expect(response.json()).toMatchObject({
      error: { code: "guest_converted" },
    });
    const again = await whoami(cookie);
    expect(again.statusCode).toBe(401);
    expect(again.json()).toMatchObject({ error: { code: "guest_converted" } });
  });
});
