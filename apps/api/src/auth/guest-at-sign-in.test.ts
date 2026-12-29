// What is tested: that a sign-in remembers the browser's guest on the new
// session (guest-at-sign-in.ts), through the real app.
//
// Cases:
// - the guest remembered at sign-in:
//   - a sign-in with a live guest's cookie records the guest on the new
//     session, and the guest survives
//   - a sign-in without a guest leaves guest_user_id null
//   - a verification in the registering browser and in another browser records
//     nothing
//   - get-session before the sign-in keeps a live guest's cookie, so the
//     sign-in records the guest
//   - deleting the guest sets guest_user_id to null
// - rememberGuest when the database fails:
//   - logs both failures, the move's after a second try, and lets the sign-in
//     go on

import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { FastifyBaseLogger } from "fastify";
import type { Database } from "../db/database.ts";
import { rememberGuest } from "./guest-at-sign-in.ts";
import { buildApp } from "../app.ts";
import { sameOrigin, signIn } from "../test/auth.ts";
import { testCatalog } from "../test/catalog.ts";
import { testConfig } from "../test/config.ts";
import { useTestDatabase } from "../test/database.ts";
import {
  fakeEmail,
  registerAndGetLink,
  signInRequest,
  verifiedAccount,
} from "../test/registration.ts";
import { testRedis } from "../test/redis.ts";

describe("the guest remembered at sign-in", () => {
  const database = useTestDatabase();
  let app: FastifyInstance;
  let fake: ReturnType<typeof fakeEmail>;

  function start() {
    fake = fakeEmail();
    app = buildApp({
      config: testConfig(),
      db: database.db,
      catalog: testCatalog,
      email: fake.sender,
      breachFetch: () => Promise.resolve(new Response("")),
      redis: testRedis(),
    });
  }

  afterEach(async () => {
    await app.close();
  });

  const cookieOf = (response: { cookies: { name: string; value: string }[] }) =>
    response.cookies.map((c) => `${c.name}=${c.value}`).join("; ");

  async function guestOf(cookie: string): Promise<string | null> {
    const token = decodeURIComponent(cookie.split("=")[1] ?? "").split(".")[0];
    const { rows } = await database.db.execute<{ g: string | null }>(
      sql`SELECT guest_user_id AS g FROM sessions WHERE token = ${token}`,
    );
    return rows[0]?.g ?? null;
  }

  async function guestId(cookie: string): Promise<string> {
    const token = decodeURIComponent(cookie.split("=")[1] ?? "").split(".")[0];
    const { rows } = await database.db.execute<{ id: string }>(
      sql`SELECT user_id AS id FROM sessions WHERE token = ${token}`,
    );
    return rows[0]?.id ?? "";
  }

  it("a sign-in with a live guest's cookie records the guest on the new session, and the guest survives", async () => {
    start();
    const account = await verifiedAccount(app, fake);
    const guest = await signIn(app);

    const response = await signInRequest(app, account, { cookie: guest });

    expect(await guestOf(cookieOf(response))).toBe(await guestId(guest));
    const { rows } = await database.db.execute(
      sql`SELECT 1 FROM users WHERE id = ${await guestId(guest)}`,
    );
    expect(rows).toHaveLength(1);
  });

  it("a sign-in without a guest leaves guest_user_id null", async () => {
    start();
    const account = await verifiedAccount(app, fake);
    const response = await signInRequest(app, account);
    expect(await guestOf(cookieOf(response))).toBeNull();
  });

  it("a verification in the registering browser and in another browser records nothing", async () => {
    start();
    const guest = await signIn(app);
    const verify = async (cookie?: string) => {
      const { token } = await registerAndGetLink(
        app,
        fake,
        {
          name: "Ania",
          email: `${crypto.randomUUID()}@example.com`,
          password: "correct horse battery",
        },
        cookie ? { cookie } : {},
      );
      return app.inject({
        method: "GET",
        url: `/api/auth/verify-email?token=${encodeURIComponent(token)}`,
        headers: cookie ? { cookie } : {},
      });
    };
    await verify(guest);
    await verify();
    const { rows } = await database.db.execute(
      sql`SELECT 1 FROM sessions WHERE guest_user_id IS NOT NULL`,
    );
    expect(rows).toHaveLength(0);
  });

  it("get-session before the sign-in keeps a live guest's cookie, so the sign-in records the guest", async () => {
    start();
    const account = await verifiedAccount(app, fake);
    const guest = await signIn(app);

    const got = await app.inject({
      method: "GET",
      url: "/api/auth/get-session",
      headers: { ...sameOrigin, cookie: guest },
    });
    const clearing = got.cookies.filter(
      (c) => c.value === "" || c.maxAge === 0,
    );
    expect(clearing).toEqual([]);

    const response = await signInRequest(app, account, { cookie: guest });
    expect(await guestOf(cookieOf(response))).toBe(await guestId(guest));
  });

  it("deleting the guest sets guest_user_id to null", async () => {
    start();
    const account = await verifiedAccount(app, fake);
    const guest = await signIn(app);
    const id = await guestId(guest);
    const response = await signInRequest(app, account, { cookie: guest });
    const cookie = cookieOf(response);
    expect(await guestOf(cookie)).toBe(id);

    await database.db.execute(sql`DELETE FROM users WHERE id = ${id}`);

    expect(await guestOf(cookie)).toBeNull();
  });
});

describe("rememberGuest when the database fails", () => {
  it("logs both failures, the move's after a second try, and lets the sign-in go on", async () => {
    const error = vi.fn();
    const fail = () => {
      throw new Error("database down");
    };
    const transaction = vi.fn(() => Promise.reject(new Error("still down")));
    const db = { update: fail, transaction } as unknown as Database;
    const remember = rememberGuest(db, {
      error,
    } as unknown as FastifyBaseLogger);

    await expect(
      remember({
        anonymousUser: { user: { id: "guest" } },
        newUser: { session: { id: "session" }, user: { id: "account" } },
        ctx: { path: "/sign-in/email" },
      } as unknown as Parameters<typeof remember>[0]),
    ).resolves.toBeUndefined();

    expect(error.mock.calls).toEqual([
      ["Couldn't record the guest at sign-in"],
      [
        { name: "Error", reason: "still down" },
        "Couldn't move the guest's shared lists at sign-in",
      ],
    ]);
    expect(transaction).toHaveBeenCalledTimes(2);
  });
});
