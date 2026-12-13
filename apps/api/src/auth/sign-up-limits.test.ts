// What is tested: the limits on registrations, per IP address and per email,
// and the cap on emails, through the real app.
//
// Cases:
// - sign-up limits:
//   - LIM-4.2: the 6th registration from one address answers 429; refused
//     passwords use nothing up
//   - a body that is null or whose email is no text answers 400
//   - LIM-4.2 and LIM-4.9 per email, from new addresses:
//     - refused passwords use nothing up: the registration after three still
//       sends its email
//     - a pending address: the 4th answers as the 3rd and sends nothing; its
//       password replaces the pending one
//     - a verified address: the 4th answers as the 3rd and sends nothing
//   - LIM-4.6: over the cap the registration answers as usual, sends nothing,
//     and the log names the kind without the address
//   - LIM-4.11: with Redis down a registration answers 503, creates no account
//     and sends no email

import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../app.ts";
import type { Limits } from "../limits/limits.ts";
import { nextIp, sameOrigin } from "../test/auth.ts";
import { testCatalog } from "../test/catalog.ts";
import { testConfig } from "../test/config.ts";
import { useTestDatabase } from "../test/database.ts";
import { captureLog } from "../test/log.ts";
import { closedPort, testRedis, testRedisAt } from "../test/redis.ts";
import { fakeEmail, settle, signInRequest } from "../test/registration.ts";

// LIM-4.2, LIM-4.6, LIM-4.9 and LIM-4.11 on the registration, through the real
// Better Auth handler.
describe("sign-up limits", () => {
  const database = useTestDatabase();
  let app: FastifyInstance;
  let fake: ReturnType<typeof fakeEmail>;
  let log: ReturnType<typeof captureLog>;
  let closers: (() => void)[] = [];

  afterEach(async () => {
    await app.close();
    for (const close of closers) close();
    closers = [];
  });

  function start(limits: Partial<Limits> = {}, redis = testRedis()) {
    fake = fakeEmail();
    log = captureLog();
    app = buildApp({
      config: testConfig({ logLevel: "info", limits }),
      db: database.db,
      catalog: testCatalog,
      email: fake.sender,
      breachFetch: () => Promise.resolve(new Response("")),
      logStream: log.stream,
      redis,
    });
  }

  const person = () => ({
    name: "Ania",
    email: `${randomUUID()}@example.com`,
    password: "correct horse battery",
  });

  const signUp = (payload: object, ip = nextIp()) =>
    app.inject({
      method: "POST",
      url: "/api/auth/sign-up/email",
      headers: { ...sameOrigin, "x-forwarded-for": ip },
      payload,
    });

  const resend = (email: string) =>
    app.inject({
      method: "POST",
      url: "/api/registration/resend",
      headers: { ...sameOrigin, "x-forwarded-for": nextIp() },
      payload: { email },
    });

  const verify = (token: string) =>
    app.inject({
      method: "GET",
      url: `/api/auth/verify-email?token=${encodeURIComponent(token)}`,
    });

  // The background send waits for the email cap in Redis: give it time.
  const to = (email: string) => fake.sent.filter((m) => m.to === email).length;

  const flush = () => new Promise((resolve) => setTimeout(resolve, 100));

  const tokenOf = (text: string | undefined) =>
    decodeURIComponent(/verify\?token=([^\s&]+)/.exec(text ?? "")?.[1] ?? "");

  // The keys that differ by nature between two answers.
  function shape(response: {
    statusCode: number;
    body: string;
    headers: object;
  }) {
    const parsed = JSON.parse(response.body) as {
      user: Record<string, unknown>;
    };
    return {
      status: response.statusCode,
      keys: Object.keys(parsed).sort(),
      userKeys: Object.keys(parsed.user).sort(),
      headers: Object.keys(response.headers).sort(),
    };
  }

  async function userCount(email: string) {
    const result = await database.db.execute(
      sql`SELECT 1 FROM users WHERE email = ${email}`,
    );
    return result.rows.length;
  }

  it("LIM-4.2: the 6th registration from one address answers 429; refused passwords use nothing up", async () => {
    start();
    const ip = nextIp();
    for (let i = 0; i < 5; i++) {
      const weak = await signUp({ ...person(), password: "short" }, ip);
      expect(weak.statusCode).toBe(400);
    }

    const codes = [];
    for (let i = 0; i < 6; i++) {
      codes.push((await signUp(person(), ip)).statusCode);
    }

    expect(codes).toEqual([200, 200, 200, 200, 200, 429]);
  });

  it("a body that is null or whose email is no text answers 400", async () => {
    start();
    for (const body of ["null", '{"email":42}']) {
      for (const path of ["sign-up", "sign-in"]) {
        const response = await app.inject({
          method: "POST",
          url: `/api/auth/${path}/email`,
          headers: {
            ...sameOrigin,
            "x-forwarded-for": nextIp(),
            "content-type": "application/json",
          },
          payload: body,
        });
        expect(response.statusCode, `${path} ${body}`).toBe(400);
      }
    }
  });

  describe("LIM-4.2 and LIM-4.9 per email, from new addresses", () => {
    it("refused passwords use nothing up: the registration after three still sends its email", async () => {
      start();
      const first = person();
      for (let i = 0; i < 3; i++) {
        const weak = await signUp({ ...first, password: "short" });
        expect(weak.statusCode).toBe(400);
      }

      expect((await signUp(first)).statusCode).toBe(200);
      await vi.waitFor(() => {
        expect(to(first.email)).toBe(1);
      });
    });

    it("a pending address: the 4th answers as the 3rd and sends nothing; its password replaces the pending one", async () => {
      start();
      const first = person();
      await signUp(first);
      await signUp(first);
      const third = await signUp({ ...first, password: "third password here" });
      await vi.waitFor(() => {
        expect(to(first.email)).toBe(3);
      });
      const thirdToken = tokenOf(fake.sent.at(-1)?.text);

      const fourth = await signUp({
        ...first,
        password: "fourth password here",
      });
      await settle(app, fake);

      expect(shape(fourth)).toEqual(shape(third));
      expect(to(first.email)).toBe(3);
      // The 3rd's link belongs to an account that is gone.
      expect((await verify(thirdToken)).json()).not.toEqual({ verified: true });
      expect(await userCount(first.email)).toBe(1);
      // A resend gives a link that works, and only the 4th's password logs in.
      await resend(first.email);
      await vi.waitFor(() => {
        expect(to(first.email)).toBe(4);
      });
      const link = tokenOf(
        fake.sent.findLast((m) => m.to === first.email)?.text,
      );
      expect((await verify(link)).json()).toEqual({ verified: true });
      const login = (password: string) =>
        signInRequest(app, { email: first.email, password });
      expect((await login("third password here")).statusCode).toBe(401);
      expect((await login("fourth password here")).statusCode).toBe(200);
    });

    it("a verified address: the 4th answers as the 3rd and sends nothing", async () => {
      start();
      const first = person();
      await signUp(first);
      await vi.waitFor(() => {
        expect(to(first.email)).toBe(1);
      });
      await verify(tokenOf(fake.sent.at(-1)?.text));
      await signUp({ ...first, password: "second password here" });
      const third = await signUp({ ...first, password: "third password here" });
      await vi.waitFor(() => {
        expect(to(first.email)).toBe(3);
      });

      const fourth = await signUp({
        ...first,
        password: "fourth password here",
      });
      await settle(app, fake);

      expect(shape(fourth)).toEqual(shape(third));
      expect(to(first.email)).toBe(3);
      expect((await signInRequest(app, first)).statusCode).toBe(200);
    });
  });

  it("LIM-4.6: over the cap the registration answers as usual, sends nothing, and the log names the kind without the address", async () => {
    start({ emails: { max: 2, seconds: 3600 } });
    const people = [person(), person(), person()];

    const answers = [];
    for (const p of people) answers.push((await signUp(p)).statusCode);
    // The refused email's log line is the signal that all three were handled.
    await vi.waitFor(() => {
      expect(log.lines().some((l) => l.msg === "email not sent")).toBe(true);
    });

    expect(answers).toEqual([200, 200, 200]);
    expect(fake.sent).toHaveLength(2);
    const failed = log.lines().filter((l) => l.msg === "email not sent");
    expect(failed).toEqual([
      expect.objectContaining({
        emailKind: "verification",
        errorName: "EmailCapReached",
      }),
    ]);
    const written = JSON.stringify(log.lines());
    for (const p of people) expect(written).not.toContain(p.email);
  });

  it("LIM-4.11: with Redis down a registration answers 503, creates no account and sends no email", async () => {
    const redis = testRedisAt({ port: await closedPort() });
    closers.push(() => {
      redis.destroy();
    });
    start({}, redis);
    const p = person();

    const response = await signUp(p);
    // No signal exists for an email that is never started: a fixed wait.
    await flush();

    expect(response.statusCode).toBe(503);
    expect(response.json()).toMatchObject({
      error: { code: "service_unavailable" },
    });
    expect(await userCount(p.email)).toBe(0);
    expect(fake.sent).toHaveLength(0);
  });
});
