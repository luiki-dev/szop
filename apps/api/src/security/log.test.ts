// What is tested: that no secret reaches the log (log.ts): the functions alone
// and the app's real log.
//
// Cases:
// - NFR-4.5: redactUrl:
//   - hides every value in a query string, whatever its form, and leaves the
//     path
// - NFR-4.5: the request log:
//   - logs a page's URL with its token hidden
//   - keeps the token out of the error line
// - SEC-04: errorSerializer:
//   - drops the parameters of a failed query
//   - drops them from a query error deep in the chain, keeping the outer
//     message
//   - the stack of a failed query:
//     - keeps the original frames under the head line, and the causes after
//       them
//     - has only the head line and the causes with no stack, or a stack with no
//       frames
//   - keeps the non-params part of a field that repeats the message, as Better
//     Auth's APIError does with its body
//   - serializes an error that is its own cause
//   - drops the parameters from a query error that is its own cause
//   - does not throw when the serialized error cannot be stringified, and still
//     hides the parameters
//   - passes a string and undefined through as pino does
//   - serializes a plain error as pino does
// - SEC-04: the error log:
//   - SEC-04: a failing session query leaves no token in the log

import { DrizzleQueryError } from "drizzle-orm/errors";
import type { FastifyInstance } from "fastify";
import pino from "pino";
import { afterEach, describe, expect, it } from "vitest";
import { buildApp } from "../app.ts";
import { testCatalog } from "../test/catalog.ts";
import { testConfig } from "../test/config.ts";
import { createDatabase } from "../db/database.ts";
import { signIn } from "../test/auth.ts";
import {
  testDatabaseName,
  testDatabaseSettings,
  useTestDatabase,
} from "../test/database.ts";
import { captureLog } from "../test/log.ts";
import { errorSerializer, redactUrl } from "./log.ts";
import { testRedis } from "../test/redis.ts";

describe("NFR-4.5: redactUrl", () => {
  it.each([
    ["/api/health", "/api/health"],
    ["/reset-password?token=abc", "/reset-password?token=[redacted]"],
    [
      "/verify?token=abc&next=/lists",
      "/verify?token=[redacted]&next=[redacted]",
    ],
    ["/a?tag=x&tag=y", "/a?tag=[redacted]&tag=[redacted]"],
    ["/a?a=", "/a?a=[redacted]"],
    ["/a?abc123", "/a?[redacted]"],
    ["/a?q=%2Fsecret%20x", "/a?q=[redacted]"],
    ["/a?x=1=2", "/a?x=[redacted]"],
    ["/a?a=1&&b=2", "/a?a=[redacted]&&b=[redacted]"],
    ["/a?", "/a?"],
  ])("logs %j as %j", (url, expected) => {
    expect(redactUrl(url)).toBe(expected);
  });
});

describe("NFR-4.5: the request log", () => {
  const database = useTestDatabase();
  let app: FastifyInstance;

  afterEach(async () => {
    await app.close();
  });

  it("logs a page's URL with its token hidden", async () => {
    const log = captureLog();
    app = buildApp({
      catalog: testCatalog,
      config: testConfig({ logLevel: "info" }),
      db: database.db,
      logStream: log.stream,
      redis: testRedis(),
    });

    await app.inject({ method: "GET", url: "/reset-password?token=s3cret" });

    const incoming = log
      .lines()
      .find((line) => line.msg === "incoming request");
    expect(incoming?.req).toMatchObject({
      method: "GET",
      url: "/reset-password?token=[redacted]",
    });
    expect(JSON.stringify(log.lines())).not.toContain("s3cret");
  });

  it("keeps the token out of the error line", async () => {
    const log = captureLog();
    app = buildApp({
      catalog: testCatalog,
      config: testConfig({ logLevel: "info" }),
      db: database.db,
      logStream: log.stream,
      redis: testRedis(),
    });
    // A route that fails: the error handler logs it.
    app.get("/api/test-fails", () => {
      throw new Error("kaput");
    });

    const response = await app.inject({
      method: "GET",
      url: "/api/test-fails?token=s3cret",
    });

    expect(response.statusCode).toBe(500);
    const logged = log.lines().find((line) => line.level === 50);
    expect(logged).toMatchObject({ err: { message: "kaput" } });
    expect(JSON.stringify(log.lines())).not.toContain("s3cret");
  });
});

describe("SEC-04: errorSerializer", () => {
  const failed = () =>
    new DrizzleQueryError(
      "select * from sessions where token = $1",
      ["tok-123"],
      new Error("connection closed"),
    );

  it("drops the parameters of a failed query", () => {
    const out = errorSerializer(failed());

    // pino appends the causes' messages to the message.
    expect(out.message).toBe(
      "Failed query: select * from sessions where token = $1: connection closed",
    );
    expect(out).not.toHaveProperty("params");
    expect(JSON.stringify(out)).not.toContain("tok-123");
  });

  it("drops them from a query error deep in the chain, keeping the outer message", () => {
    const outer = new Error("request failed", {
      cause: new Error("middle", { cause: failed() }),
    });

    const out = errorSerializer(outer);

    expect(out.message).toMatch(/^request failed: middle: Failed query: /);
    expect(out.stack).toMatch(/^Error: request failed/);
    expect(JSON.stringify(out)).not.toContain("tok-123");
  });

  describe("the stack of a failed query", () => {
    const query =
      "Error: Failed query: select * from sessions where token = $1";
    const cause = "Error: closed\n    at cause (cause.ts:1:1)";
    const withStack = (stack: string | undefined) => {
      const error = new DrizzleQueryError(
        "select * from sessions where token = $1",
        ["tok-123"],
        new Error("closed"),
      );
      Object.assign(error.cause as Error, { stack: cause });
      error.stack = stack;
      return error;
    };

    it("keeps the original frames under the head line, and the causes after them", () => {
      const out = errorSerializer(
        withStack(
          `${query}\nparams: tok-123\n    at query (query.ts:1:1)\n    at run (run.ts:2:2)`,
        ),
      );

      expect(out.stack).toBe(
        `${query}\n    at query (query.ts:1:1)\n    at run (run.ts:2:2)\ncaused by: ${cause}`,
      );
    });

    it.each([
      ["no stack", undefined],
      ["a stack with no frames", "Error: Failed query\nparams: tok-123"],
    ])("has only the head line and the causes with %s", (_, stack) => {
      const out = errorSerializer(withStack(stack));

      expect(out.stack).toBe(
        `Failed query: select * from sessions where token = $1\ncaused by: ${cause}`,
      );
    });
  });

  it("keeps the non-params part of a field that repeats the message, as Better Auth's APIError does with its body", () => {
    const query = failed();
    const outer = new Error("request failed", { cause: query });
    Object.assign(outer, { body: query.message });

    const out = errorSerializer(outer);

    expect(out).toMatchObject({
      body: "Failed query: select * from sessions where token = $1",
    });
    expect(JSON.stringify(out)).not.toContain("params");
  });

  it("serializes an error that is its own cause", () => {
    const loop = new Error("loop");
    loop.cause = loop;

    expect(errorSerializer(loop).message).toMatch(/^loop/);
  });

  it("drops the parameters from a query error that is its own cause", () => {
    const d = failed();
    d.cause = d;

    const out = errorSerializer(d);

    expect(JSON.stringify(out)).not.toContain("tok-123");
  });

  it("does not throw when the serialized error cannot be stringified, and still hides the parameters", () => {
    const query = failed();
    const outer = new Error(`wrapped ${query.message}`, { cause: query });
    Object.assign(outer, { big: 1n });

    const out = errorSerializer(outer);

    expect(out.message).toBe(
      "wrapped Failed query: select * from sessions where token = $1: Failed query: select * from sessions where token = $1: connection closed",
    );
    expect(out.type).toBe("Error");
    expect(out.stack).toMatch(/^Error: wrapped Failed query/);
    expect(out.stack).not.toContain("params");
    expect(JSON.stringify(out)).not.toContain("tok-123");
  });

  it.each([["a string"], [undefined]])(
    "passes %j through as pino does",
    (value) => {
      expect(errorSerializer(value)).toEqual(
        pino.stdSerializers.err(value as unknown as Error),
      );
    },
  );

  it("serializes a plain error as pino does", () => {
    const error = new Error("x");

    expect(errorSerializer(error)).toEqual(pino.stdSerializers.err(error));
  });
});

describe("SEC-04: the error log", () => {
  const database = useTestDatabase();
  let app: FastifyInstance;

  afterEach(async () => {
    await app.close();
  });

  it("SEC-04: a failing session query leaves no token in the log", async () => {
    const signInApp = buildApp({
      config: testConfig(),
      db: database.db,
      catalog: testCatalog,
      redis: testRedis(),
    });
    const guest = await signIn(signInApp);
    await signInApp.close();
    const token = decodeURIComponent(guest.split("=")[1] ?? "").split(".")[0];
    expect(token).toBeTruthy();
    const dead = createDatabase(
      testDatabaseSettings(testDatabaseName(process.env.VITEST_POOL_ID ?? "")),
    );
    await dead.$client.end();
    const log = captureLog();
    app = buildApp({
      config: testConfig({ logLevel: "info" }),
      db: dead,
      catalog: testCatalog,
      logStream: log.stream,
      redis: testRedis(),
    });

    const response = await app.inject({
      method: "GET",
      url: "/api/lists",
      headers: { cookie: guest },
    });

    expect(response.statusCode).toBe(500);
    const text = JSON.stringify(log.lines());
    expect(text).toContain("Failed query");
    expect(text).not.toContain(token);
  });
});
