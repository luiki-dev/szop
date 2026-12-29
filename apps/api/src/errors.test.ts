// What is tested: the one JSON shape of every error (errors.ts), and what goes
// to the log instead of the answer.
//
// Cases:
// - the error shape:
//   - NFR-4.11: answers an unexpected error with a generic 500 and logs the
//     details
//   - NFR-4.11: answers an error with a 5xx status other than 500 as the same
//     generic 500
//   - LNG-2.2: answers the generic 500 in the request's language
//   - keeps the status and message of a client error, with a code from the
//     status
//   - LIM-1.1: answers a QuotaExceeded as 409 quota_exceeded with its own
//     message
//   - passes a route's own 4xx code through with its status and message
//   - keeps a 400 and a 499, and answers a status below 400 as a 500
//   - logs an unexpected error as "request failed"
//   - answers a query that fails its schema with 400 invalid_input
//   - answers GET /api/nope and /missing.js with 404 [Not found]

import { apiErrorSchema } from "@szop/shared";
import type { FastifyInstance } from "fastify";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { buildApp } from "./app.ts";
import { testCatalog } from "./test/catalog.ts";
import { testConfig } from "./test/config.ts";
import { useTestDatabase } from "./test/database.ts";
import { QuotaExceeded } from "./limits/quotas.ts";
import { ClientError } from "./errors.ts";
import { captureLog } from "./test/log.ts";
import { testRedis } from "./test/redis.ts";

describe("the error shape", () => {
  const database = useTestDatabase();
  let app: FastifyInstance;

  afterEach(async () => {
    await app.close();
  });

  function start(): ReturnType<typeof captureLog> {
    const log = captureLog();
    app = buildApp({
      catalog: testCatalog,
      config: testConfig({ logLevel: "info" }),
      db: database.db,
      logStream: log.stream,
      redis: testRedis(),
    });
    app.get("/api/test-boom", () => {
      throw new Error("secret detail");
    });
    app.get("/api/test-unavailable", () => {
      throw Object.assign(new Error("secret outage detail"), {
        statusCode: 503,
      });
    });
    for (const statusCode of [400, 499, 399]) {
      app.get(`/api/test-status-${String(statusCode)}`, () => {
        throw Object.assign(new Error("Plain"), { statusCode });
      });
    }
    app.get("/api/test-quota", () => {
      throw new QuotaExceeded("Too many of them");
    });
    app.get("/api/test-own-code", () => {
      throw new ClientError(409, "list_archived", "Archived");
    });
    app.get("/api/test-conflict", () => {
      throw Object.assign(new Error("Name taken"), { statusCode: 409 });
    });
    app.get(
      "/api/test-query",
      { schema: { querystring: z.object({ n: z.coerce.number().int() }) } },
      () => ({ ok: true }),
    );
    return log;
  }

  it("NFR-4.11: answers an unexpected error with a generic 500 and logs the details", async () => {
    const log = start();

    const response = await app.inject({ method: "GET", url: "/api/test-boom" });

    expect(response.statusCode).toBe(500);
    expect(apiErrorSchema.parse(response.json())).toEqual({
      error: {
        code: "internal_error",
        message: "This isn't working right now. Try again in a few minutes.",
      },
    });
    expect(response.body).not.toContain("secret detail");
    const logged = log.lines().find((line) => line.level === 50);
    expect(logged).toMatchObject({ err: { message: "secret detail" } });
  });

  it("NFR-4.11: answers an error with a 5xx status other than 500 as the same generic 500", async () => {
    const log = start();

    const response = await app.inject({
      method: "GET",
      url: "/api/test-unavailable",
    });

    expect(response.statusCode).toBe(500);
    expect(apiErrorSchema.parse(response.json())).toEqual({
      error: {
        code: "internal_error",
        message: "This isn't working right now. Try again in a few minutes.",
      },
    });
    expect(response.body).not.toContain("secret outage detail");
    const logged = log.lines().find((line) => line.level === 50);
    expect(logged).toMatchObject({ err: { message: "secret outage detail" } });
  });

  it("LNG-2.2: answers the generic 500 in the request's language", async () => {
    start();

    const response = await app.inject({
      method: "GET",
      url: "/api/test-boom",
      headers: { "accept-language": "pl" },
    });

    expect(apiErrorSchema.parse(response.json()).error.message).toBe(
      "To teraz nie działa. Spróbuj ponownie za kilka minut.",
    );
  });

  it("keeps the status and message of a client error, with a code from the status", async () => {
    start();

    const response = await app.inject({
      method: "GET",
      url: "/api/test-conflict",
    });

    expect(response.statusCode).toBe(409);
    expect(apiErrorSchema.parse(response.json())).toEqual({
      error: { code: "conflict", message: "Name taken" },
    });
  });

  it("LIM-1.1: answers a QuotaExceeded as 409 quota_exceeded with its own message", async () => {
    start();

    const response = await app.inject({
      method: "GET",
      url: "/api/test-quota",
    });

    expect(response.statusCode).toBe(409);
    expect(apiErrorSchema.parse(response.json())).toEqual({
      error: { code: "quota_exceeded", message: "Too many of them" },
    });
  });

  it("passes a route's own 4xx code through with its status and message", async () => {
    start();

    const response = await app.inject({
      method: "GET",
      url: "/api/test-own-code",
    });

    expect(response.statusCode).toBe(409);
    expect(response.json()).toEqual({
      error: { code: "list_archived", message: "Archived" },
    });
  });

  it("keeps a 400 and a 499, and answers a status below 400 as a 500", async () => {
    const log = start();

    const bad = await app.inject({
      method: "GET",
      url: "/api/test-status-400",
    });
    const unknown = await app.inject({
      method: "GET",
      url: "/api/test-status-499",
    });
    const low = await app.inject({
      method: "GET",
      url: "/api/test-status-399",
    });

    expect(bad.statusCode).toBe(400);
    expect(bad.json()).toEqual({
      error: { code: "bad_request", message: "Plain" },
    });
    expect(unknown.statusCode).toBe(499);
    expect(unknown.json()).toEqual({
      error: { code: "error", message: "Plain" },
    });
    expect(low.statusCode).toBe(500);
    expect(log.lines().filter((line) => line.level === 50)).toHaveLength(1);
  });

  it('logs an unexpected error as "request failed"', async () => {
    const log = start();

    await app.inject({ method: "GET", url: "/api/test-boom" });

    expect(log.lines().find((line) => line.level === 50)).toMatchObject({
      msg: "request failed",
    });
  });

  it("answers a query that fails its schema with 400 invalid_input", async () => {
    start();

    const response = await app.inject({
      method: "GET",
      url: "/api/test-query?n=x",
    });

    expect(response.statusCode).toBe(400);
    expect(apiErrorSchema.parse(response.json()).error.code).toBe(
      "invalid_input",
    );
  });

  it.each(["/api/nope", "/missing.js"])(
    "answers GET %s with 404",
    async (url) => {
      start();

      const response = await app.inject({ method: "GET", url });

      expect(response.statusCode).toBe(404);
      expect(apiErrorSchema.parse(response.json()).error.code).toBe(
        "not_found",
      );
    },
  );
});
