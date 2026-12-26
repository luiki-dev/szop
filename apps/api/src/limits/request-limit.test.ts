// What is tested: the general limit on requests (request-limit.ts), and the
// words for the waiting time (refuse.ts).
//
// Cases:
// - waitText:
//   - rounds the wait up to whole minutes
// - LIM-4.5: the general request limit:
//   - refuses the fourth request of a session, and only that session
//   - counts requests without a session, and forged cookies, by address
//   - counts by the address the proxy saw, not a forged one
//   - gives the 429 the security headers
//   - refuses a cross-site request as before, without counting it
//   - makes no database query for a refused request
//   - never refuses /api/live and /api/health, whatever their spelling
//   - counts any path under /api as an API request, also an encoded or an
//     unknown one
//   - does not count pages, nor paths that only look like the API's
//   - LIM-4.11: Redis failing:
//     - lets requests through, logging once, when it is down or hung

import { once } from "node:events";
import type { FastifyInstance } from "fastify";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../app.ts";
import { nextIp, signIn } from "../test/auth.ts";
import { testCatalog } from "../test/catalog.ts";
import { testConfig } from "../test/config.ts";
import { useTestDatabase } from "../test/database.ts";
import { captureLog } from "../test/log.ts";
import {
  closedPort,
  tcpServerSilentOnEval,
  type TcpServer,
  testRedis,
  testRedisAt,
} from "../test/redis.ts";
import { useWebRoot } from "../test/web-root.ts";
import { waitText } from "./refuse.ts";

describe("waitText", () => {
  it.each([
    [1, "Too many tries. Try again in 1 minute."],
    [60_000, "Too many tries. Try again in 1 minute."],
    [60_001, "Too many tries. Try again in 2 minutes."],
    [720_000, "Too many tries. Try again in 12 minutes."],
  ])("%i ms is %s", (ms, text) => {
    expect(waitText(ms)).toBe(text);
  });
});

describe("LIM-4.5: the general request limit", () => {
  const database = useTestDatabase();
  const webRoot = useWebRoot();
  let app: FastifyInstance;

  const cleanups: (() => void | Promise<void>)[] = [];

  afterEach(async () => {
    await app.close();
    vi.restoreAllMocks();
    for (const cleanup of cleanups.splice(0)) await cleanup();
  });

  function start(
    options: {
      max?: number;
      redis?: ReturnType<typeof testRedis>;
      logStream?: ReturnType<typeof captureLog>["stream"];
    } = {},
  ): void {
    app = buildApp({
      catalog: testCatalog,
      config: testConfig({
        webRoot: webRoot.path,
        logLevel: "info",
        limits: { requests: { max: options.max ?? 3, seconds: 60 } },
      }),
      db: database.db,
      redis: options.redis ?? testRedis(),
      logStream: options.logStream ?? captureLog().stream,
    });
  }

  function get(url: string, ip: string, cookie?: string) {
    return app.inject({
      method: "GET",
      url,
      headers: {
        "x-forwarded-for": ip,
        ...(cookie && { cookie }),
      },
    });
  }

  it("refuses the fourth request of a session, and only that session", async () => {
    start();
    const ip = nextIp();
    const cookie = await signIn(app);
    const other = await signIn(app);

    // signIn went to a counter of its own (no session yet): it was an IP.
    for (let i = 0; i < 3; i++) {
      expect((await get("/api/lists", ip, cookie)).statusCode).toBe(200);
    }
    const refused = await get("/api/lists", ip, cookie);

    expect(refused.statusCode).toBe(429);
    expect(refused.json()).toEqual({
      error: {
        code: "too_many_requests",
        message: "Too many changes at once. Try again in a minute.",
      },
    });
    const retry = Number(refused.headers["retry-after"]);
    expect(retry).toBeGreaterThanOrEqual(1);
    expect(retry).toBeLessThanOrEqual(60);
    expect((await get("/api/lists", ip, other)).statusCode).toBe(200);
  });

  it("counts requests without a session, and forged cookies, by address", async () => {
    start();
    const ip = nextIp();
    const forged = "better-auth.session_token=abc.def";

    expect((await get("/api/nope", ip)).statusCode).toBe(404);
    expect((await get("/api/nope", ip, forged)).statusCode).toBe(404);
    expect((await get("/api/nope", ip, "x=1")).statusCode).toBe(404);
    expect((await get("/api/nope", ip)).statusCode).toBe(429);
    expect((await get("/api/nope", nextIp())).statusCode).toBe(404);
  });

  it("counts by the address the proxy saw, not a forged one", async () => {
    start();
    const ip = nextIp();

    // The client writes the first entry, new each time; the proxy appends ip.
    for (let i = 0; i < 3; i++) {
      const response = await get("/api/nope", `${nextIp()}, ${ip}`);
      expect(response.statusCode).toBe(404);
    }

    const refused = await get("/api/nope", `${nextIp()}, ${ip}`);
    expect(refused.statusCode).toBe(429);
  });

  it("gives the 429 the security headers", async () => {
    start({ max: 1 });
    const ip = nextIp();
    await get("/api/nope", ip);

    const refused = await get("/api/nope", ip);

    expect(refused.statusCode).toBe(429);
    expect(refused.headers["x-content-type-options"]).toBe("nosniff");
    expect(refused.headers["content-security-policy"]).toBeDefined();
  });

  it("refuses a cross-site request as before, without counting it", async () => {
    start({ max: 1 });
    const ip = nextIp();

    const cross = await app.inject({
      method: "POST",
      url: "/api/lists",
      headers: { "sec-fetch-site": "cross-site", "x-forwarded-for": ip },
    });

    expect(cross.statusCode).toBe(403);
    expect((await get("/api/nope", ip)).statusCode).toBe(404);
  });

  it("makes no database query for a refused request", async () => {
    start({ max: 1 });
    const ip = nextIp();
    const cookie = await signIn(app);
    const pool = database.db.$client;
    const query = vi.spyOn(pool, "query");
    const connect = vi.spyOn(pool, "connect");
    const queries = () => query.mock.calls.length + connect.mock.calls.length;

    // The spy sees the database being used by an allowed request.
    expect((await get("/api/lists", ip, cookie)).statusCode).toBe(200);
    expect(queries()).toBeGreaterThan(0);
    query.mockClear();
    connect.mockClear();

    expect((await get("/api/lists", ip, cookie)).statusCode).toBe(429);
    expect(queries()).toBe(0);
  });

  it("never refuses /api/live and /api/health, whatever their spelling", async () => {
    start({ max: 1 });
    const ip = nextIp();
    for (const url of [
      "/api/live",
      "/api/health",
      "/api/live?x=1",
      "/api/%6Cive",
    ]) {
      for (let i = 0; i < 3; i++) {
        expect((await get(url, ip)).statusCode).toBe(200);
      }
    }
    // None of them counted: the one allowed request is still free.
    expect((await get("/api/nope", ip)).statusCode).toBe(404);
  });

  it.each([
    "/api/lists?x=1",
    "/api/%6Cists",
    "/%61pi/lists",
    "/api/lists/",
    "/api/nope",
    "/%61pi/nope",
    "/api",
  ])("counts %s as an API request", async (url) => {
    start({ max: 1 });
    const ip = nextIp();
    await get(url, ip);

    expect((await get("/api/lists", ip)).statusCode).toBe(429);
  });

  it.each(["/lists", "/", "/API/lists", "//api/lists", "/api%2Flists"])(
    "does not count %s",
    async (url) => {
      start({ max: 1 });
      const ip = nextIp();
      await get(url, ip);
      await get(url, ip);

      expect((await get("/api/nope", ip)).statusCode).toBe(404);
    },
  );

  describe("LIM-4.11: Redis failing", () => {
    it.each([
      ["down", false],
      ["hung", true],
    ])(
      "lets requests through, logging once, when it is %s",
      async (_, hung) => {
        let port: number;
        if (hung) {
          const server: TcpServer = await tcpServerSilentOnEval();
          cleanups.push(() => server.close());
          port = server.port;
        } else {
          port = await closedPort();
        }
        const redis = testRedisAt({ port });
        cleanups.push(() => {
          redis.destroy();
        });
        if (hung) await once(redis, "ready");
        const log = captureLog();
        start({ redis, logStream: log.stream });
        const started = performance.now();

        const responses = await Promise.all(
          Array.from({ length: 20 }, () => get("/api/lists", nextIp())),
        );
        const elapsed = performance.now() - started;

        expect(responses.map((r) => r.statusCode)).toEqual(
          Array<number>(20).fill(200),
        );
        expect(elapsed).toBeLessThan(1000);
        // A hung Redis ends at the 500 ms deadline, once for all of them.
        if (hung) expect(elapsed).toBeGreaterThanOrEqual(450);
        expect(log.lines().filter((line) => line.level === 40)).toHaveLength(1);
      },
    );
  });
});
