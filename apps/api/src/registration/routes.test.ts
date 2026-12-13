// What is tested: the route that sends the verification link again (routes.ts),
// and its limits.
//
// Cases:
// - POST /api/registration/resend:
//   - ACC-3.5: the same answer for an unknown, an unverified and a verified
//     address; only the unverified gets an email
//   - answers 400 to an invalid address
//   - LIM-4.4: the 6th resend from one address answers 429, another address 204
//   - LIM-4.4: the 4th resend for one address answers 204 and does not call
//     Better Auth, however the address stands
//   - LIM-4.11: with Redis down a resend answers 503 and sends no email
//   - a resent link verifies

import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import Fastify from "fastify";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../app.ts";
import { testCatalog } from "../test/catalog.ts";
import { testConfig } from "../test/config.ts";
import { useTestDatabase } from "../test/database.ts";
import { nextIp, sameOrigin } from "../test/auth.ts";
import { createRateLimiter } from "../limits/limiter.ts";
import { defaultLimits } from "../limits/limits.ts";
import { errorHandler } from "../errors.ts";
import { registrationRoutes } from "./routes.ts";
import type { Auth } from "../auth/auth.ts";
import {
  serializerCompiler,
  validatorCompiler,
} from "fastify-type-provider-zod";
import { fakeEmail, registerAndGetLink, settle } from "../test/registration.ts";
import { closedPort, testRedis, testRedisAt } from "../test/redis.ts";

describe("POST /api/registration/resend", () => {
  const database = useTestDatabase();
  let app: FastifyInstance;
  let fake: ReturnType<typeof fakeEmail>;

  let redisClosers: (() => void)[] = [];

  afterEach(async () => {
    await app.close();
    for (const close of redisClosers) close();
    redisClosers = [];
  });

  function start(redis = testRedis()) {
    fake = fakeEmail();
    app = buildApp({
      config: testConfig(),
      db: database.db,
      catalog: testCatalog,
      email: fake.sender,
      breachFetch: () => Promise.resolve(new Response("")),
      redis,
    });
  }

  const body = () => ({
    name: "Ania",
    email: `${randomUUID()}@example.com`,
    password: "correct horse battery",
  });

  const resend = (email: string, ip = "198.51.100.1") =>
    app.inject({
      method: "POST",
      url: "/api/registration/resend",
      headers: { ...sameOrigin, "x-forwarded-for": ip },
      payload: { email },
    });

  // No signal exists for an email that is never started: a fixed wait.
  const flush = () => new Promise((resolve) => setTimeout(resolve, 100));

  it("ACC-3.5: the same answer for an unknown, an unverified and a verified address; only the unverified gets an email", async () => {
    start();
    const unverified = body();
    const verifiedBody = body();
    await registerAndGetLink(app, fake, unverified);
    const { token } = await registerAndGetLink(app, fake, verifiedBody);
    await app.inject({
      method: "GET",
      url: `/api/auth/verify-email?token=${encodeURIComponent(token)}`,
    });
    const before = fake.sent.length;

    const answers = [
      await resend(`${randomUUID()}@example.com`),
      await resend(unverified.email),
      await resend(verifiedBody.email),
    ];
    await vi.waitFor(() => {
      expect(fake.sent).toHaveLength(before + 1);
    });
    await settle(app, fake);

    expect(answers.map((r) => r.statusCode)).toEqual([204, 204, 204]);
    expect(answers.map((r) => r.body)).toEqual(["", "", ""]);
    expect(fake.sent).toHaveLength(before + 2);
    expect(fake.sent[before]?.to).toBe(unverified.email);
  });

  it("answers 400 to an invalid address", async () => {
    start();

    const response = await resend("not-an-address");

    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ error: { code: "invalid_input" } });
  });

  it("LIM-4.4: the 6th resend from one address answers 429, another address 204", async () => {
    start();

    const codes = [];
    for (let i = 0; i < 6; i++) {
      codes.push((await resend(`${randomUUID()}@example.com`)).statusCode);
    }
    const other = await resend(`${randomUUID()}@example.com`, nextIp());

    expect(codes).toEqual([204, 204, 204, 204, 204, 429]);
    expect(other.statusCode).toBe(204);
  });

  it("LIM-4.4: the 4th resend for one address answers 204 and does not call Better Auth, however the address stands", async () => {
    // A fake Better Auth, so "not called" is seen and not inferred from "no
    // email": an unknown or a verified address sends none either way.
    const sendVerificationEmail = vi.fn(() => Promise.resolve());
    const plain = Fastify();
    plain.setValidatorCompiler(validatorCompiler);
    plain.setSerializerCompiler(serializerCompiler);
    plain.setErrorHandler(errorHandler);
    plain.register(registrationRoutes, {
      prefix: "/api",
      auth: { api: { sendVerificationEmail } } as unknown as Auth,
      limiter: createRateLimiter(testRedis(), {
        limits: defaultLimits,
        prefix: `test:${randomUUID()}:`,
      }),
      secret: "s".repeat(32),
    });
    const email = `${randomUUID()}@example.com`;
    const send = () =>
      plain.inject({
        method: "POST",
        url: "/api/registration/resend",
        headers: { "x-forwarded-for": nextIp() },
        payload: { email },
      });

    for (let i = 0; i < 3; i++) await send();
    expect(sendVerificationEmail).toHaveBeenCalledTimes(3);
    const fourth = await send();
    await plain.close();

    expect(fourth.statusCode).toBe(204);
    expect(fourth.body).toBe("");
    expect(sendVerificationEmail).toHaveBeenCalledTimes(3);
  });

  it("LIM-4.11: with Redis down a resend answers 503 and sends no email", async () => {
    const redis = testRedisAt({ port: await closedPort() });
    redisClosers.push(() => {
      redis.destroy();
    });
    start(redis);
    const account = body();
    const before = fake.sent.length;

    const response = await resend(account.email);
    await flush();

    expect(response.statusCode).toBe(503);
    expect(fake.sent).toHaveLength(before);
  });

  it("a resent link verifies", async () => {
    start();
    const account = body();
    await registerAndGetLink(app, fake, account);
    const before = fake.sent.length;

    await resend(account.email);
    await flush();
    const token = /verify\?token=([^\s&]+)/.exec(
      fake.sent[before]?.text ?? "",
    )?.[1];
    const response = await app.inject({
      method: "GET",
      url: `/api/auth/verify-email?token=${token ?? ""}`,
    });

    expect(response.json()).toEqual({ verified: true });
  });
});
