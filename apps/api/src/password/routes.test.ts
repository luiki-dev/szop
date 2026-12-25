// What is tested: the reset of a forgotten password by email (routes.ts,
// reset-links.ts and the reset's part of auth.ts), and its limits.
//
// Cases:
// - POST /api/password/forgot:
//   - ACC-3.4: the same status, body and headers for a known, an unknown, an
//     unconfirmed and a guest's address; only the two accounts get an email
//   - ACC-3.4: the answer does not wait for the email to leave
//   - ACC-3.4: the answer does not wait for Better Auth
//   - ACC-3.4: when Better Auth fails it answers 204 and logs one line without
//     the address
//   - answers 400 to an invalid address
//   - LIM-4.4: the 6th request from one address answers 429, another address
//     204
//   - LIM-4.9: the 4th request for one email answers 204 without an email,
//     resends counted in
//   - LIM-4.9: a try refused for the address takes none from the email
//   - LIM-4.11: with Redis down it answers 503 and sends no email
// - POST /api/password/reset/check:
//   - ACC-3.9: a link that works answers 204 and still sets a password after
//     it; a used, an hour old and an unknown one answer 400 invalid_token
//   - answers 400 invalid_input to a token with a control character
// - POST /api/password/reset:
//   - ACC-3.3: the emailed link sets a new password; the login takes it and
//     refuses the old one
//   - ACC-3.9: a used link and one an hour old answer 400 invalid_token
//   - ACC-3.9: of two requests at once with one link, one answers 204 and the
//     other 400 invalid_token
//   - ACC-3.9: using one of two links ends the other; another account's link
//     still works
//   - what the database holds of a link answers 400 invalid_token; the link
//     itself works
//   - a link of a deleted account answers 400 invalid_token
//   - an error that is not about the link answers 500
//   - Better Auth's refusal with another code keeps its own answer
//   - ACC-3.7: a breached password answers 400 password_breached, and the same
//     link still works
//   - answers 400 invalid_input to a short password and to a token with a
//     control character
//   - ACC-3.8: ends every session of the account, and none of another account
//   - ACC-3.13: sends one email to the account, with the link to ask again
//   - ACC-3.14: an unconfirmed account's login after a reset still asks to
//     confirm the address
//   - LIM-4.12: after ten wrong passwords and a reset the login works at once
//   - a count that cannot be cleared is logged; the reset answers 204, the
//     email is sent and the other links end
//   - links that cannot be deleted are logged; the reset answers 204, the email
//     is sent and the login works at once
//   - an email that cannot be sent is logged; the reset answers 204, the other
//     links end and the login works at once
// - NFR-4.12: Better Auth's own reset endpoints answer 404
// - no email address and no token reaches the log

import { createHash, randomUUID } from "node:crypto";
import { APIError } from "better-auth/api";
import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import Fastify from "fastify";
import {
  serializerCompiler,
  validatorCompiler,
} from "fastify-type-provider-zod";
import { afterEach, describe, expect, it, vi, onTestFinished } from "vitest";
import { buildApp } from "../app.ts";
import type { Auth } from "../auth/auth.ts";
import type { EmailSender } from "../email/sender.ts";
import { errorHandler } from "../errors.ts";
import { createRateLimiter } from "../limits/limiter.ts";
import { defaultLimits } from "../limits/limits.ts";
import { nextIp, sameOrigin, signIn } from "../test/auth.ts";
import { testCatalog } from "../test/catalog.ts";
import { testConfig } from "../test/config.ts";
import { useTestDatabase } from "../test/database.ts";
import { captureLog } from "../test/log.ts";
import { closedPort, testRedis, testRedisAt } from "../test/redis.ts";
import {
  fakeEmail,
  registerAndGetLink,
  settle,
  signInRequest,
  verifiedAccount,
} from "../test/registration.ts";
import { deleteResetLinks } from "./reset-links.ts";
import { passwordRoutes } from "./routes.ts";

// The real functions, which a case can make fail.
vi.mock("./reset-links.ts", { spy: true });

const newPassword = "a new horse battery";

describe("the reset of a forgotten password", () => {
  const database = useTestDatabase();
  let app: FastifyInstance;
  let fake: ReturnType<typeof fakeEmail>;
  let log: ReturnType<typeof captureLog>;
  let closers: (() => void)[] = [];

  afterEach(async () => {
    vi.restoreAllMocks();
    await app.close();
    for (const close of closers) close();
    closers = [];
  });

  function start(
    options: {
      send?: (deliver: EmailSender["send"]) => EmailSender["send"];
      breachFetch?: typeof fetch;
      redis?: ReturnType<typeof testRedis>;
    } = {},
  ) {
    fake = fakeEmail();
    log = captureLog();
    const deliver = fake.sender.send.bind(fake.sender);
    app = buildApp({
      config: testConfig({ logLevel: "info" }),
      db: database.db,
      catalog: testCatalog,
      email: { send: options.send?.(deliver) ?? deliver },
      breachFetch:
        options.breachFetch ?? (() => Promise.resolve(new Response(""))),
      redis: options.redis ?? testRedis(),
      logStream: log.stream,
    });
  }

  const post = (url: string, payload: object, ip = nextIp()) =>
    app.inject({
      method: "POST",
      url,
      headers: { ...sameOrigin, "x-forwarded-for": ip },
      payload,
    });
  const forgot = (email: string, ip?: string) =>
    post("/api/password/forgot", { email }, ip);
  const reset = (token: string, password = newPassword, ip?: string) =>
    post("/api/password/reset", { token, password }, ip);

  const check = (token: string) => post("/api/password/reset/check", { token });

  const emailsTo = (email: string, subject: string) =>
    fake.sent.filter((sent) => sent.to === email && sent.subject === subject);
  const resetEmails = (email: string) =>
    emailsTo(email, "Reset your Szop password");
  const changedEmails = (email: string) =>
    emailsTo(email, "Your Szop password was changed");

  // Asks for a link and takes the token out of the email.
  async function resetToken(email: string): Promise<string> {
    const before = resetEmails(email).length;
    await forgot(email);
    await vi.waitFor(() => {
      expect(resetEmails(email)).toHaveLength(before + 1);
    });
    const text = resetEmails(email)[before]?.text ?? "";
    const token = /http:\/\/localhost\/reset-password\?token=(\S+)/.exec(
      text,
    )?.[1];
    if (!token) throw new Error("No reset link was sent");
    return decodeURIComponent(token);
  }

  // What the database holds of the links that still work.
  async function storedLinks(): Promise<string[]> {
    const { rows } = await database.db.execute<{ identifier: string }>(
      sql`SELECT identifier FROM verifications`,
    );
    return rows.map((row) => row.identifier);
  }

  const invalidToken = {
    error: { code: "invalid_token", message: "This link no longer works." },
  };

  describe("POST /api/password/forgot", () => {
    it("ACC-3.4: the same status, body and headers for a known, an unknown, an unconfirmed and a guest's address; only the two accounts get an email", async () => {
      start();
      const known = (await verifiedAccount(app, fake)).email;
      const unconfirmed = `${randomUUID()}@example.com`;
      await registerAndGetLink(app, fake, {
        name: "Ania",
        email: unconfirmed,
        password: "correct horse battery",
      });
      await signIn(app);
      const guests = await database.db.execute<{ email: string }>(
        sql`SELECT email FROM users WHERE is_anonymous`,
      );
      const guest = guests.rows[0]?.email ?? "";
      expect(guest).toContain("@");
      const before = fake.sent.length;

      const answers = [];
      for (const email of [
        known,
        `${randomUUID()}@example.com`,
        unconfirmed,
        guest,
      ]) {
        const { statusCode, body, headers } = await forgot(email);
        answers.push({ statusCode, body, headers: { ...headers, date: "" } });
      }
      await vi.waitFor(() => {
        expect(fake.sent).toHaveLength(before + 2);
      });
      await settle(app, fake);

      expect(answers[0]).toMatchObject({ statusCode: 204, body: "" });
      for (const answer of answers) expect(answer).toEqual(answers[0]);
      // The third is the one settle() waits for.
      expect(fake.sent).toHaveLength(before + 3);
      expect(resetEmails(known)).toHaveLength(1);
      expect(resetEmails(unconfirmed)).toHaveLength(1);
    });

    it("ACC-3.4: the answer does not wait for the email to leave", async () => {
      const started = vi.fn();
      start({
        send: (deliver) => (email) => {
          if (email.subject !== "Reset your Szop password")
            return deliver(email);
          started();
          return new Promise(() => undefined);
        },
      });
      const { email } = await verifiedAccount(app, fake);

      const response = await forgot(email);

      expect(response.statusCode).toBe(204);
      await vi.waitFor(() => {
        expect(started).toHaveBeenCalledOnce();
      });
    });

    it("ACC-3.4: the answer does not wait for Better Auth", async () => {
      // A fake Better Auth, whose call never finishes.
      const requestPasswordReset = vi.fn(() => new Promise(() => undefined));
      app = Fastify();
      app.setValidatorCompiler(validatorCompiler);
      app.setSerializerCompiler(serializerCompiler);
      app.register(passwordRoutes, {
        prefix: "/api",
        auth: { api: { requestPasswordReset } } as unknown as Auth,
        limiter: createRateLimiter(testRedis(), {
          limits: defaultLimits,
          prefix: `test:${randomUUID()}:`,
        }),
        secret: "s".repeat(32),
      });

      const response = await forgot(`${randomUUID()}@example.com`);

      expect(response.statusCode).toBe(204);
      expect(requestPasswordReset).toHaveBeenCalledOnce();
    });

    it("ACC-3.4: when Better Auth fails it answers 204 and logs one line without the address", async () => {
      start();
      const email = `${randomUUID()}@example.com`;
      const failures = () =>
        log.lines().filter((line) => line.msg === "Reset link not sent");
      // The failed query has the address among its parameters.
      // Not a `finally`: a test that times out never reaches it.
      onTestFinished(async () => {
        await database.db.execute(
          sql`ALTER TABLE IF EXISTS users_gone RENAME TO users`,
        );
      });
      await database.db.execute(sql`ALTER TABLE users RENAME TO users_gone`);

      const response = await forgot(email);
      await vi.waitFor(() => {
        expect(failures()).toHaveLength(1);
      });
      await database.db.execute(sql`ALTER TABLE users_gone RENAME TO users`);

      expect(response.statusCode).toBe(204);
      expect(JSON.stringify(failures())).toContain("Failed query");
      expect(JSON.stringify(log.lines())).not.toContain(email);
    });

    it("answers 400 to an invalid address", async () => {
      start();

      const response = await forgot("not-an-address");

      expect(response.statusCode).toBe(400);
      expect(response.json()).toMatchObject({
        error: { code: "invalid_input" },
      });
    });

    it("LIM-4.4: the 6th request from one address answers 429, another address 204", async () => {
      start();
      const ip = nextIp();

      const codes = [];
      for (let i = 0; i < 6; i++) {
        codes.push(
          (await forgot(`${randomUUID()}@example.com`, ip)).statusCode,
        );
      }
      const other = await forgot(`${randomUUID()}@example.com`);

      expect(codes).toEqual([204, 204, 204, 204, 204, 429]);
      expect(other.statusCode).toBe(204);
    });

    it("LIM-4.9: the 4th request for one email answers 204 without an email, resends counted in", async () => {
      start();
      const { email } = await verifiedAccount(app, fake);

      await post("/api/registration/resend", { email });
      const codes = [];
      for (let i = 0; i < 3; i++) codes.push((await forgot(email)).statusCode);
      await vi.waitFor(() => {
        expect(resetEmails(email)).toHaveLength(2);
      });
      await settle(app, fake);

      expect(codes).toEqual([204, 204, 204]);
      expect(resetEmails(email)).toHaveLength(2);
    });

    it("LIM-4.9: a try refused for the address takes none from the email", async () => {
      start();
      const { email } = await verifiedAccount(app, fake);
      const ip = nextIp();
      for (let i = 0; i < 5; i++) {
        await forgot(`${randomUUID()}@example.com`, ip);
      }
      for (let i = 0; i < 3; i++) {
        expect((await forgot(email, ip)).statusCode).toBe(429);
      }

      await forgot(email);

      await vi.waitFor(() => {
        expect(resetEmails(email)).toHaveLength(1);
      });
    });

    it("LIM-4.11: with Redis down it answers 503 and sends no email", async () => {
      start();
      const { email } = await verifiedAccount(app, fake);
      await resetToken(email);
      expect(await storedLinks()).toHaveLength(1);
      await app.close();
      const redis = testRedisAt({ port: await closedPort() });
      closers.push(() => {
        redis.destroy();
      });
      start({ redis });

      const response = await forgot(email);

      // No signal exists for a link that is never made: a fixed wait.
      await new Promise((resolve) => setTimeout(resolve, 100));

      expect(response.statusCode).toBe(503);
      expect(
        log.lines().find((line) => line.msg === "Limit unavailable"),
      ).toHaveProperty("err");
      expect(await storedLinks()).toHaveLength(1);
      expect(fake.sent).toHaveLength(0);
    });
  });

  describe("POST /api/password/reset/check", () => {
    it("ACC-3.9: a link that works answers 204 and still sets a password after it; a used, an hour old and an unknown one answer 400 invalid_token", async () => {
      start();
      const { email } = await verifiedAccount(app, fake);
      const token = await resetToken(email);

      for (const response of [await check(token), await check(token)]) {
        expect(response.statusCode).toBe(204);
        expect(response.body).toBe("");
      }
      expect((await reset(token)).statusCode).toBe(204);

      const old = await resetToken(email);
      const aged = await database.db.execute(
        sql`UPDATE verifications SET expires_at = expires_at - interval '1 hour' WHERE value = (SELECT id::text FROM users WHERE email = ${email})`,
      );
      expect(aged.rowCount).toBe(1);
      for (const dead of [token, old, "unknown"]) {
        const response = await check(dead);
        expect(response.statusCode).toBe(400);
        expect(response.json()).toMatchObject(invalidToken);
      }
    });

    it("answers 400 invalid_input to a token with a control character", async () => {
      start();
      const response = await check("a\u0000b");
      expect(response.statusCode).toBe(400);
      expect(response.json()).toMatchObject({
        error: { code: "invalid_input" },
      });
    });
  });

  describe("POST /api/password/reset", () => {
    it("ACC-3.3: the emailed link sets a new password; the login takes it and refuses the old one", async () => {
      start();
      const account = await verifiedAccount(app, fake);

      const response = await reset(await resetToken(account.email));

      expect(response.statusCode).toBe(204);
      expect(response.body).toBe("");
      const old = await signInRequest(app, account);
      expect(old.statusCode).toBe(401);
      const fresh = await signInRequest(app, {
        ...account,
        password: newPassword,
      });
      expect(fresh.statusCode).toBe(200);
    });

    it("ACC-3.9: a used link and one an hour old answer 400 invalid_token", async () => {
      start();
      const { email } = await verifiedAccount(app, fake);
      const used = await resetToken(email);
      await reset(used);
      const old = await resetToken(email);
      const aged = await database.db.execute(
        sql`UPDATE verifications SET expires_at = expires_at - interval '1 hour' WHERE value = (SELECT id::text FROM users WHERE email = ${email})`,
      );
      expect(aged.rowCount).toBe(1);

      for (const token of [used, old]) {
        const response = await reset(token, "yet another horse");
        expect(response.statusCode).toBe(400);
        expect(response.json()).toMatchObject(invalidToken);
      }
      const login = await signInRequest(app, { email, password: newPassword });
      expect(login.statusCode).toBe(200);
    });

    it("ACC-3.9: of two requests at once with one link, one answers 204 and the other 400 invalid_token", async () => {
      start();
      const { email } = await verifiedAccount(app, fake);
      const token = await resetToken(email);

      const responses = await Promise.all([reset(token), reset(token)]);

      const refused = responses.filter((r) => r.statusCode !== 204);
      expect(refused).toHaveLength(1);
      expect(refused[0]?.statusCode).toBe(400);
      expect(refused[0]?.json()).toMatchObject(invalidToken);
    });

    it("ACC-3.9: using one of two links ends the other; another account's link still works", async () => {
      start();
      const { email } = await verifiedAccount(app, fake);
      const other = await verifiedAccount(app, fake);
      const first = await resetToken(email);
      const second = await resetToken(email);
      const others = await resetToken(other.email);

      expect((await reset(second)).statusCode).toBe(204);

      const response = await reset(first);
      expect(response.statusCode).toBe(400);
      expect(response.json()).toMatchObject(invalidToken);
      expect((await reset(others)).statusCode).toBe(204);
    });

    it("what the database holds of a link answers 400 invalid_token; the link itself works", async () => {
      start();
      const { email } = await verifiedAccount(app, fake);
      const token = await resetToken(email);
      const links = await storedLinks();
      expect(links).toHaveLength(1);
      const stored = links[0] ?? "";

      // As it stands, and without the prefix that Better Auth puts before a
      // token it stores in clear text.
      for (const read of [stored, stored.replace("reset-password:", "")]) {
        const response = await reset(read);
        expect(response.statusCode).toBe(400);
        expect(response.json()).toMatchObject(invalidToken);
      }
      expect((await reset(token)).statusCode).toBe(204);
    });

    it("a link of a deleted account answers 400 invalid_token", async () => {
      start();
      const { email } = await verifiedAccount(app, fake);
      const token = await resetToken(email);
      await database.db.execute(sql`DELETE FROM users WHERE email = ${email}`);

      const response = await reset(token);

      expect(response.statusCode).toBe(400);
      expect(response.json()).toMatchObject(invalidToken);
    });

    it("an error that is not about the link answers 500", async () => {
      start();
      const { email } = await verifiedAccount(app, fake);
      const token = await resetToken(email);
      // Not a `finally`: a test that times out never reaches it.
      onTestFinished(async () => {
        await database.db.execute(
          sql`ALTER TABLE IF EXISTS verifications_gone RENAME TO verifications`,
        );
      });
      await database.db.execute(
        sql`ALTER TABLE verifications RENAME TO verifications_gone`,
      );

      expect((await reset(token)).statusCode).toBe(500);
    });

    it("Better Auth's refusal with another code keeps its own answer", async () => {
      // The route alone, over a fake Better Auth.
      const resetPassword = vi.fn(() =>
        Promise.reject(
          APIError.from("FORBIDDEN", { code: "OTHER", message: "Other" }),
        ),
      );
      app = Fastify();
      app.setValidatorCompiler(validatorCompiler);
      app.setSerializerCompiler(serializerCompiler);
      app.setErrorHandler(errorHandler);
      app.register(passwordRoutes, {
        prefix: "/api",
        auth: { api: { resetPassword } } as unknown as Auth,
        limiter: createRateLimiter(testRedis(), {
          limits: defaultLimits,
          prefix: `test:${randomUUID()}:`,
        }),
        secret: "s".repeat(32),
        breachFetch: () => Promise.resolve(new Response("")),
      });

      const response = await reset("any-token");

      expect(response.statusCode).toBe(403);
      expect(response.json()).toMatchObject({ error: { code: "forbidden" } });
    });

    it("ACC-3.7: a breached password answers 400 password_breached, and the same link still works", async () => {
      const breachFetch = vi.fn<typeof fetch>(() =>
        Promise.resolve(new Response("")),
      );
      start({ breachFetch });
      const { email } = await verifiedAccount(app, fake);
      const token = await resetToken(email);
      const hash = createHash("sha1").update(newPassword).digest("hex");
      breachFetch.mockResolvedValueOnce(
        new Response(`${hash.toUpperCase().slice(5)}:9`),
      );

      const refused = await reset(token);

      expect(refused.statusCode).toBe(400);
      expect(refused.json()).toMatchObject({
        error: {
          code: "password_breached",
          message: "This password appears in known data leaks. Choose another.",
        },
      });
      expect((await reset(token)).statusCode).toBe(204);
    });

    it("answers 400 invalid_input to a short password and to a token with a control character", async () => {
      start();

      // PostgreSQL refuses the NUL character in a text.
      for (const response of [
        await reset("x", "short"),
        await reset("a\u0000b"),
      ]) {
        expect(response.statusCode).toBe(400);
        expect(response.json()).toMatchObject({
          error: { code: "invalid_input" },
        });
      }
    });

    it("ACC-3.8: ends every session of the account, and none of another account", async () => {
      start();
      const account = await verifiedAccount(app, fake);
      const other = await verifiedAccount(app, fake);
      const cookies: string[] = [];
      for (const who of [account, account, other]) {
        const { cookies: set } = await signInRequest(app, who);
        cookies.push(set.map((c) => `${c.name}=${c.value}`).join("; "));
      }
      const sessions = async () => {
        const users = [];
        for (const cookie of cookies) {
          const response = await app.inject({
            method: "GET",
            url: "/api/auth/get-session",
            headers: { cookie },
          });
          // An ended session answers 401 session_ended, with no user.
          users.push(response.json<{ user?: { email: string } }>().user?.email);
        }
        return users;
      };
      expect(await sessions()).toEqual([
        account.email,
        account.email,
        other.email,
      ]);

      await reset(await resetToken(account.email));

      expect(await sessions()).toEqual([undefined, undefined, other.email]);
    });

    it("ACC-3.13: sends one email to the account, with the link to ask again", async () => {
      start();
      const { email } = await verifiedAccount(app, fake);

      await reset(await resetToken(email));
      await vi.waitFor(() => {
        expect(changedEmails(email)).toHaveLength(1);
      });
      await settle(app, fake);

      expect(changedEmails(email)).toHaveLength(1);
      expect(changedEmails(email)[0]?.text).toContain(
        "http://localhost/forgot-password\n",
      );
    });

    it("ACC-3.14: an unconfirmed account's login after a reset still asks to confirm the address", async () => {
      start();
      const email = `${randomUUID()}@example.com`;
      await registerAndGetLink(app, fake, {
        name: "Ania",
        email,
        password: "correct horse battery",
      });

      expect((await reset(await resetToken(email))).statusCode).toBe(204);

      const login = await signInRequest(app, { email, password: newPassword });
      expect(login.statusCode).toBe(403);
      expect(login.json()).toMatchObject({ code: "EMAIL_NOT_VERIFIED" });
    });

    // Ten wrong passwords from one address: the account's limit and the
    // address's are both full.
    async function block(email: string, ip: string): Promise<void> {
      for (let i = 0; i < 10; i++) {
        await signInRequest(
          app,
          { email, password: "wrong horse battery" },
          { ip },
        );
      }
      const blocked = await signInRequest(
        app,
        { email, password: "correct horse battery" },
        { ip },
      );
      expect(blocked.statusCode).toBe(429);
    }

    it("LIM-4.12: after ten wrong passwords and a reset the login works at once", async () => {
      start();
      const { email } = await verifiedAccount(app, fake);
      const ip = nextIp();
      await block(email, ip);

      await reset(await resetToken(email), newPassword, ip);

      const login = await signInRequest(
        app,
        { email, password: newPassword },
        { ip },
      );
      expect(login.statusCode).toBe(200);
    });

    it("a count that cannot be cleared is logged; the reset answers 204, the email is sent and the other links end", async () => {
      start();
      const { email } = await verifiedAccount(app, fake);
      const other = await resetToken(email);
      const token = await resetToken(email);
      vi.spyOn(testRedis(), "del").mockRejectedValue(new Error("down"));

      expect((await reset(token)).statusCode).toBe(204);

      // The account's count and the address's.
      expect(
        log.lines().filter((line) => line.msg === "Limit update failed"),
      ).toMatchObject([
        { err: { message: "down" } },
        { err: { message: "down" } },
      ]);
      await vi.waitFor(() => {
        expect(changedEmails(email)).toHaveLength(1);
      });
      expect((await reset(other)).json()).toMatchObject(invalidToken);
    });

    it("links that cannot be deleted are logged; the reset answers 204, the email is sent and the login works at once", async () => {
      start();
      const { email } = await verifiedAccount(app, fake);
      const ip = nextIp();
      await block(email, ip);
      const token = await resetToken(email);
      vi.mocked(deleteResetLinks).mockRejectedValueOnce(new Error("down"));

      expect((await reset(token, newPassword, ip)).statusCode).toBe(204);

      expect(
        log.lines().filter((line) => line.msg === "Reset links not deleted"),
      ).toHaveLength(1);
      await vi.waitFor(() => {
        expect(changedEmails(email)).toHaveLength(1);
      });
      const login = await signInRequest(
        app,
        { email, password: newPassword },
        { ip },
      );
      expect(login.statusCode).toBe(200);
    });

    it("an email that cannot be sent is logged; the reset answers 204, the other links end and the login works at once", async () => {
      start({
        send: (deliver) => (email) =>
          email.subject === "Your Szop password was changed"
            ? Promise.reject(new Error("down"))
            : deliver(email),
      });
      const { email } = await verifiedAccount(app, fake);
      const ip = nextIp();
      await block(email, ip);
      const other = await resetToken(email);
      const token = await resetToken(email);

      expect((await reset(token, newPassword, ip)).statusCode).toBe(204);

      await vi.waitFor(() => {
        expect(
          log.lines().filter((line) => line.emailKind === "password-changed"),
        ).toHaveLength(1);
      });
      expect((await reset(other)).json()).toMatchObject(invalidToken);
      const login = await signInRequest(
        app,
        { email, password: newPassword },
        { ip },
      );
      expect(login.statusCode).toBe(200);
    });
  });

  it("NFR-4.12: Better Auth's own reset endpoints answer 404", async () => {
    start();
    const { email } = await verifiedAccount(app, fake);
    const token = await resetToken(email);

    const answers = [
      await post("/api/auth/request-password-reset", { email }),
      await post("/api/auth/reset-password", { token, newPassword }),
      await app.inject({ method: "GET", url: "/api/auth/reset-password/x" }),
    ];

    for (const answer of answers) {
      expect(answer.statusCode).toBe(404);
      expect(answer.json()).toMatchObject({ error: { code: "not_found" } });
    }
  });

  it("no email address and no token reaches the log", async () => {
    start();
    const { email } = await verifiedAccount(app, fake);
    const unknown = `${randomUUID()}@example.com`;
    const other = await resetToken(email);
    const token = await resetToken(email);
    vi.spyOn(testRedis(), "del").mockRejectedValue(new Error("down"));
    vi.mocked(deleteResetLinks).mockRejectedValueOnce(new Error("down"));

    await forgot(unknown);
    await check(token);
    await reset(token);
    await reset(token);
    await reset(other);
    await vi.waitFor(() => {
      expect(changedEmails(email).length).toBeGreaterThan(0);
    });

    const lines = JSON.stringify(log.lines());
    expect(lines).toContain("/api/password/reset");
    expect(lines).toContain("Reset links not deleted");
    for (const secret of [email, unknown, token, other, newPassword]) {
      expect(lines).not.toContain(secret);
    }
  });
});
