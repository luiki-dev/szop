// What is tested: registering an account through the real app (sign-up.ts):
// what is refused, what is stored and which email is sent.
//
// Cases:
// - sign-up:
//   - ACC-2.1 ACC-2.2: a sign-up answers 200 with no session and one
//     verification email
//   - ACC-2.2: 14 and 129 code units are refused, 15 and 128 and " 😀 …"
//     accepted
//   - ACC-2.3: a breached password answers 400 password_breached and deletes
//     nothing
//   - ACC-2.4: the service failing accepts the password
//   - ACC-2.12: an empty, a 51-character and a control-character name answer
//     400
//   - refuses a keepGuestData that is not a boolean, and an address on the
//     anonymous plugin's domain
//   - sets registered_by_guest from a guest's session, and keep_guest_data from
//     the body
//   - leaves registered_by_guest null with no session
//   - ACC-2.5 ACC-2.6: a new, an unverified and a verified address answer the
//     same keys and values
//   - ACC-2.9: a second sign-up for an unverified address replaces it
//   - ACC-2.9: a sign-up with no session leaves another visitor's unverified
//     account
//   - ACC-2.9: a guest's sign-up leaves another guest's unverified account
//   - ACC-2.9: a refused sign-up leaves the unverified account and the guests
//   - ACC-2.9: two sign-ups at once end in one account and two equal answers
//   - logs no address
//   - a refused body answers the schema's message, or "Invalid request." for a
//     field that only the server sets
//   - ACC-2.11: a converted guest's browser is not the registering guest
//   - the hook after a sign-up changes no success and no other refusal
//   - two sign-ups at once with an image answer alike
//   - a guest that cannot be created is an error, not a made-up account
//   - ACC-2.13: an unknown currency answers 400 [Bad request] and the pending
//     account of that address stays

import { createHash, randomUUID } from "node:crypto";
import { APIError } from "better-auth/api";
import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { afterEach, describe, expect, it, vi, onTestFinished } from "vitest";
import { buildApp } from "../app.ts";
import type { Email, EmailSender } from "../email/sender.ts";
import { nextIp, sameOrigin, signIn } from "../test/auth.ts";
import { testCatalog } from "../test/catalog.ts";
import { testConfig } from "../test/config.ts";
import { useTestDatabase } from "../test/database.ts";
import { captureLog } from "../test/log.ts";
import { testRedis } from "../test/redis.ts";
import { signUpAfter } from "./sign-up.ts";

describe("sign-up", () => {
  const database = useTestDatabase();
  let app: FastifyInstance;
  let sent: Email[];
  let log: ReturnType<typeof captureLog>;

  afterEach(async () => {
    await app.close();
  });

  const notFound = () => Promise.resolve(new Response(""));

  function start(breachFetch: typeof fetch = notFound) {
    // Its own array: a send still waiting for the cap when its test ends
    // must not land in the next test's.
    const mine: Email[] = [];
    sent = mine;
    log = captureLog();
    const email: EmailSender = {
      send(message) {
        mine.push(message);
        return Promise.resolve();
      },
    };
    app = buildApp({
      config: testConfig({ logLevel: "info" }),
      db: database.db,
      catalog: testCatalog,
      email,
      breachFetch,
      logStream: log.stream,
      redis: testRedis(),
    });
  }

  const address = () => `${randomUUID()}@example.com`;
  const body = (extra: object = {}) => ({
    name: "Ania",
    email: address(),
    password: "correct horse battery",
    ...extra,
  });

  function signUp(
    payload: object,
    options: { cookie?: string; ip?: string } = {},
  ) {
    return app.inject({
      method: "POST",
      url: "/api/auth/sign-up/email",
      headers: {
        ...sameOrigin,
        "x-forwarded-for": options.ip ?? nextIp(),
        ...(options.cookie ? { cookie: options.cookie } : {}),
      },
      payload,
    });
  }

  async function users(email: string) {
    const result = await database.db.execute<{
      id: string;
      name: string;
      email: string;
      email_verified: boolean;
      registered_by_guest: string | null;
      keep_guest_data: boolean;
    }>(
      sql`SELECT id, name, email, email_verified, registered_by_guest, keep_guest_data FROM users WHERE lower(email) = lower(${email})`,
    );
    return result.rows;
  }

  // The keys that differ by nature between two answers.
  function comparable(response: { body: string }) {
    const parsed = JSON.parse(response.body) as {
      user: Record<string, unknown>;
    };
    const user = Object.fromEntries(
      Object.entries(parsed.user).filter(
        ([key]) => !["id", "createdAt", "updatedAt"].includes(key),
      ),
    );
    return { ...parsed, user };
  }

  it("ACC-2.1 ACC-2.2: a sign-up answers 200 with no session and one verification email", async () => {
    start();
    const payload = body({ name: "  Ania  " });

    const response = await signUp(payload);

    expect(response.statusCode).toBe(200);
    expect(response.headers["set-cookie"]).toBeUndefined();
    // The send waits for the email cap in Redis.
    await vi.waitFor(() => {
      expect(sent).toHaveLength(1);
    });
    expect(sent[0]?.to).toBe(payload.email);
    expect(sent[0]?.text).toContain("http://localhost/verify?token=");
    const [user] = await users(payload.email);
    expect(user?.email_verified).toBe(false);
    expect(user?.name).toBe("Ania");
  });

  it('ACC-2.2: 14 and 129 code units are refused, 15 and 128 and "  😀  …" accepted', async () => {
    start();
    const refused = [14, 129].map((n) => "a".repeat(n));
    for (const password of refused) {
      expect((await signUp(body({ password }))).statusCode).toBe(400);
    }
    const accepted = [
      "a".repeat(15),
      "a".repeat(128),
      "  😀  " + "a".repeat(10),
    ];
    for (const password of accepted) {
      expect((await signUp(body({ password }))).statusCode).toBe(200);
    }
  });

  it("ACC-2.3: a breached password answers 400 password_breached and deletes nothing", async () => {
    start(() => Promise.resolve(new Response("")));
    const pending = body();
    await signUp(pending);
    await app.close();
    start((url) => {
      const suffix = createHash("sha1")
        .update(pending.password)
        .digest("hex")
        .toUpperCase()
        .slice(5);
      expect(url as string).toContain("/range/");
      return Promise.resolve(new Response(`${suffix}:9`));
    });
    const [before] = await users(pending.email);
    const response = await signUp(pending);
    expect(response.statusCode).toBe(400);
    expect(JSON.parse(response.body)).toMatchObject({
      code: "password_breached",
      message: "This password appears in known data leaks. Choose another.",
    });
    const [after] = await users(pending.email);
    expect(after?.id).toBe(before?.id);
  });

  it("ACC-2.4: the service failing accepts the password", async () => {
    start(() => Promise.reject(new Error("down")));
    expect((await signUp(body())).statusCode).toBe(200);
    expect(
      log
        .lines()
        .filter(
          (l) => l.msg === "Breach check failed; the password was accepted",
        ),
    ).toHaveLength(1);
  });

  it("ACC-2.12: an empty, a 51-character and a control-character name answer 400", async () => {
    start();
    for (const name of ["", "a".repeat(51), "An\u0007ia"]) {
      const response = await signUp(body({ name }));
      expect(response.statusCode).toBe(400);
      expect(JSON.parse(response.body)).toHaveProperty("message");
    }
  });

  it("refuses a keepGuestData that is not a boolean, and an address on the anonymous plugin's domain", async () => {
    start();
    const notBoolean = body({ keepGuestData: "yes" });
    const placeholder = body({ email: "temp@anonymous.placeholder.invalid" });

    expect((await signUp(notBoolean)).statusCode).toBe(400);
    expect((await signUp(placeholder)).statusCode).toBe(400);
    expect(await users(notBoolean.email)).toHaveLength(0);
    expect(await users(placeholder.email)).toHaveLength(0);
  });

  it("sets registered_by_guest from a guest's session, and keep_guest_data from the body", async () => {
    start();
    const cookie = await signIn(app);
    const [guest] = (
      await database.db.execute<{ id: string }>(
        sql`SELECT id FROM users WHERE is_anonymous`,
      )
    ).rows;
    const payload = body({ keepGuestData: true });

    await signUp(payload, { cookie });

    const [user] = await users(payload.email);
    expect(user?.registered_by_guest).toBe(guest?.id);
    expect(user?.keep_guest_data).toBe(true);
  });

  it("leaves registered_by_guest null with no session", async () => {
    start();
    const payload = body();

    await signUp(payload);

    const [user] = await users(payload.email);
    expect(user?.registered_by_guest).toBeNull();
    expect(user?.keep_guest_data).toBe(false);
  });

  it("ACC-2.5 ACC-2.6: a new, an unverified and a verified address answer the same keys and values", async () => {
    start();
    const cookie = await signIn(app);
    const payload = body({ keepGuestData: true });

    const fresh = await signUp(payload, { cookie });
    const unverified = await signUp(payload, { cookie });
    await database.db.execute(
      sql`UPDATE users SET email_verified = true WHERE email = ${payload.email}`,
    );
    // Both earlier emails must be in `sent` before it is cleared.
    await vi.waitFor(() => {
      expect(sent).toHaveLength(2);
    });
    sent.length = 0;
    const verified = await signUp(payload, { cookie });

    expect(fresh.statusCode).toBe(200);
    expect(unverified.statusCode).toBe(200);
    expect(verified.statusCode).toBe(200);
    expect(comparable(unverified)).toEqual(comparable(fresh));
    expect(comparable(verified)).toEqual(comparable(fresh));
    // The ID's version would tell a new address from an existing one.
    for (const response of [fresh, unverified, verified]) {
      expect(
        (JSON.parse(response.body) as { user: { id: string } }).user.id,
      ).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7/);
    }
    await vi.waitFor(() => {
      expect(sent).toHaveLength(1);
    });
    expect(sent[0]?.subject).toBe("You already have a Szop account");
  });

  it("ACC-2.9: a second sign-up for an unverified address replaces it", async () => {
    start();
    const payload = body({ name: "First" });
    await signUp(payload);
    const [first] = await users(payload.email);

    await signUp({ ...payload, name: "Second" });
    await signUp({
      ...payload,
      email: payload.email.toUpperCase(),
      name: "Third",
    });

    const rows = await users(payload.email);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.name).toBe("Third");
    expect(rows[0]?.id).not.toBe(first?.id);
    const orphans = await database.db.execute(
      sql`SELECT 1 FROM accounts WHERE user_id = ${first?.id}
          UNION ALL SELECT 1 FROM sessions WHERE user_id = ${first?.id}`,
    );
    expect(orphans.rows).toHaveLength(0);
  });

  it("ACC-2.9: a sign-up with no session leaves another visitor's unverified account", async () => {
    start();
    const first = body();
    const second = body();

    await signUp(first);
    await signUp(second);

    for (const { email } of [first, second]) {
      const rows = await users(email);
      expect(rows).toHaveLength(1);
      expect(rows[0]?.registered_by_guest).toBeNull();
    }
  });

  it("ACC-2.9: a guest's sign-up leaves another guest's unverified account", async () => {
    start();
    const first = body();
    const second = body();

    await signUp(first, { cookie: await signIn(app) });
    await signUp(second, { cookie: await signIn(app) });

    const [one] = await users(first.email);
    const [two] = await users(second.email);
    expect(one?.registered_by_guest).toBeTruthy();
    expect(two?.registered_by_guest).toBeTruthy();
    expect(one?.registered_by_guest).not.toBe(two?.registered_by_guest);
  });

  it("ACC-2.9: a refused sign-up leaves the unverified account and the guests", async () => {
    start();
    const cookie = await signIn(app);
    const payload = body();
    await signUp(payload, { cookie });

    const short = await signUp({ ...payload, password: "a" }, { cookie });
    const placeholder = await signUp(
      { ...payload, email: "x@anonymous.placeholder.invalid" },
      { cookie },
    );

    // Better Auth refuses these only after the hook has run.
    const extras = [
      { image: 1 },
      { convertedAt: "x" },
      { registeredByGuest: "x" },
      { rememberMe: "no" },
      { callbackURL: 1 },
    ];
    for (const extra of extras) {
      const refused = await signUp({ ...payload, ...extra }, { cookie });
      expect(refused.statusCode).toBe(400);
    }
    expect(short.statusCode).toBe(400);
    expect(placeholder.statusCode).toBe(400);
    expect(await users(payload.email)).toHaveLength(1);
    const guests = await database.db.execute(
      sql`SELECT 1 FROM users WHERE is_anonymous`,
    );
    expect(guests.rows).toHaveLength(1);
  });

  it("ACC-2.9: two sign-ups at once end in one account and two equal answers", async () => {
    start();
    const payload = body();

    const [a, b] = await Promise.all([signUp(payload), signUp(payload)]);

    expect(a.statusCode).toBe(200);
    expect(b.statusCode).toBe(200);
    expect(comparable(a)).toEqual(comparable(b));
    expect(await users(payload.email)).toHaveLength(1);
  });

  it("logs no address", async () => {
    start();
    const verified = body();
    await signUp(verified);
    await database.db.execute(
      sql`UPDATE users SET email_verified = true WHERE email = ${verified.email}`,
    );
    await signUp(verified);
    const raced = body();
    await Promise.all([signUp(raced), signUp(raced)]);

    const text = JSON.stringify(log.lines());
    expect(text).not.toContain(verified.email);
    expect(text).not.toContain(raced.email);
  });

  it('a refused body answers the schema\'s message, or "Invalid request." for a field that only the server sets', async () => {
    start();

    const unnamed = await signUp(body({ name: "" }));
    const serverSet = await signUp(body({ convertedAt: "x" }));

    expect(unnamed.json()).toEqual({
      code: "INVALID_BODY",
      message: "Enter your name.",
    });
    expect(serverSet.json()).toEqual({
      code: "INVALID_BODY",
      message: "Invalid request.",
    });
  });

  it("ACC-2.11: a converted guest's browser is not the registering guest", async () => {
    start();
    const cookie = await signIn(app);
    await database.db.execute(sql`UPDATE users SET converted_at = now()`);
    const payload = body();

    await signUp(payload, { cookie });

    const [user] = await users(payload.email);
    expect(user?.registered_by_guest).toBeNull();
  });

  // Called directly: the app under test skips Better Auth's origin check, the
  // refusal that reaches this hook in production.
  it.each([
    ["a success", { token: null }],
    [
      "another refusal",
      APIError.from("FORBIDDEN", { code: "X", message: "X" }),
    ],
  ])("the hook after a sign-up leaves %s as it is", async (_, returned) => {
    const answer = await signUpAfter({
      path: "/sign-up/email",
      body: { name: "Ania", email: "a@b.co" },
      context: { returned, options: {} },
    } as never);

    expect(answer).toBeUndefined();
  });

  it("two sign-ups at once with an image answer alike", async () => {
    start();
    const payload = body({ image: "picture" });

    const [a, b] = await Promise.all([signUp(payload), signUp(payload)]);

    expect(comparable(a)).toEqual(comparable(b));
    expect(comparable(a).user.image).toBe("picture");
  });

  it("a guest that cannot be created is an error, not a made-up account", async () => {
    start();
    // The insert answers no row, the one way to Better Auth's own code here.
    // Not a `finally`: a test that times out never reaches it.
    onTestFinished(async () => {
      await database.db.execute(sql`DROP FUNCTION IF EXISTS no_row CASCADE`);
    });
    await database.db.execute(
      sql`CREATE FUNCTION no_row() RETURNS trigger LANGUAGE plpgsql AS 'BEGIN RETURN NULL; END'`,
    );
    await database.db.execute(
      sql`CREATE TRIGGER no_row BEFORE INSERT ON users FOR EACH ROW EXECUTE FUNCTION no_row()`,
    );
    const response = await app.inject({
      method: "POST",
      url: "/api/auth/sign-in/anonymous",
      headers: { ...sameOrigin, "x-forwarded-for": nextIp() },
      payload: {},
    });

    expect(response.statusCode).toBe(500);
    expect(response.json()).toMatchObject({
      code: "FAILED_TO_CREATE_USER",
    });
  });

  it("ACC-2.13: an unknown currency answers 400 [Bad request] and the pending account of that address stays", async () => {
    start();
    const payload = body({ currency: "CZK" });
    await signUp(payload);
    const [before] = await users(payload.email);

    const response = await signUp({ ...payload, currency: "XXX" });

    expect(response.statusCode).toBe(400);
    const [after] = await users(payload.email);
    expect(after?.id).toBe(before?.id);
  });
});
