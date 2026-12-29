// What is tested: the routes /api/health and /api/live (routes.ts), with the
// database and Redis up, down or hanging, and their log lines.
//
// Cases:
// - GET /api/health:
//   - answers 200 with the commit and the schema version when the database is
//     up
//   - does not send a body that breaks the response schema
//   - names this process with 8 hexadecimal characters, the same on every
//     answer
//   - answers 503 when the database cannot be reached
// - GET /api/health with Redis down:
//   - answers 503 with the database still up when Redis cannot be reached
//   - answers 503 within 1 s when Redis accepts the connection and never
//     answers
//   - answers 503 naming both when the database and Redis are down
//   - answers /api/live 200 when Redis is closed or hung
//   - starts with Redis down and reports it up once it comes, without a restart
// - GET /api/health from pages of the same site:
//   - lets pages of the same site receive the answer
//   - allows it when the database is down too, which still counts as an answer
//   - keeps every other response same-origin: /api/live and an unknown path
// - GET /api/live:
//   - answers 200 while the database is up
//   - answers 200 while the database cannot be reached
//   - keeps idle connections longer than the load balancer's 60 seconds
// - the log:
//   - has no request lines for a healthy GET /api/health (also with a query)
//     and /api/live
//   - still warns when the database cannot be reached, without request lines
//   - builds without a deprecation warning
//   - keeps the request lines for paths that only look like them, such as
//     /api/healthz

import { connect } from "node:net";
import { healthSchema } from "@szop/shared";
import type { FastifyInstance } from "fastify";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../app.ts";
import { createDatabase } from "../db/database.ts";
import { readJournal } from "../db/schema-version.ts";
import { instanceId } from "../instance.ts";
import { testCatalog } from "../test/catalog.ts";
import { testConfig } from "../test/config.ts";
import { testDatabaseSettings, useTestDatabase } from "../test/database.ts";
import { captureLog, type LogLine } from "../test/log.ts";
import {
  closedPort,
  tcpServer,
  testRedis,
  testRedisAt,
} from "../test/redis.ts";
import { readVersion } from "../version.ts";

const commit = "0123456789abcdef0123456789abcdef01234567";
const config = testConfig({ commit });

describe("GET /api/health", () => {
  const database = useTestDatabase();
  let app: FastifyInstance;

  afterEach(async () => {
    await app.close();
  });

  it("answers 200 with the commit and the schema version when the database is up", async () => {
    app = buildApp({
      catalog: testCatalog,
      config,
      db: database.db,
      redis: testRedis(),
    });

    const response = await app.inject({ method: "GET", url: "/api/health" });

    expect(response.statusCode).toBe(200);
    expect(response.headers["content-type"]).toMatch(/^application\/json/);
    expect(response.json()).toEqual({
      status: "ok",
      commit,
      version: readVersion(),
      instance: instanceId,
      database: {
        status: "up",
        schemaVersion: readJournal().entries.at(-1)?.tag,
      },
      redis: { status: "up" },
    });

    // The schema accepts the real body and drops nothing from it: a field
    // the API adds without the schema would fail here.
    const body: unknown = response.json();
    expect(healthSchema.parse(body)).toEqual(body);
  });

  it("does not send a body that breaks the response schema", async () => {
    // A commit that is not a string: only the route's schema notices.
    app = buildApp({
      catalog: testCatalog,
      config: testConfig({ commit: 123 as unknown as string }),
      db: database.db,
      redis: testRedis(),
    });

    const response = await app.inject({ method: "GET", url: "/api/health" });

    expect(response.statusCode).toBe(500);
  });

  it("names this process with 8 hexadecimal characters, the same on every answer", async () => {
    app = buildApp({
      catalog: testCatalog,
      config,
      db: database.db,
      redis: testRedis(),
    });

    const first = await app.inject({ method: "GET", url: "/api/health" });
    const second = await app.inject({ method: "GET", url: "/api/health" });

    const instance: unknown = first.json<{ instance: unknown }>().instance;
    expect(instance).toMatch(/^[0-9a-f]{8}$/);
    expect(second.json<{ instance: unknown }>().instance).toBe(instance);
  });

  it("answers 503 when the database cannot be reached", async () => {
    // A database that does not exist fails at once; a stopped server can
    // take the pool's whole connection timeout to fail.
    const unreachable = createDatabase(
      testDatabaseSettings("szop_test_missing"),
    );
    app = buildApp({
      catalog: testCatalog,
      config,
      db: unreachable,
      redis: testRedis(),
    });

    try {
      const response = await app.inject({ method: "GET", url: "/api/health" });

      expect(response.statusCode).toBe(503);
      expect(response.json()).toEqual({
        status: "error",
        commit,
        version: readVersion(),
        instance: instanceId,
        database: { status: "down" },
        redis: { status: "up" },
      });

      const body: unknown = response.json();
      expect(healthSchema.parse(body)).toEqual(body);
    } finally {
      await unreachable.$client.end();
    }
  });
});

describe("GET /api/health with Redis down", () => {
  const database = useTestDatabase();
  let app: FastifyInstance;
  const schemaVersion = readJournal().entries.at(-1)?.tag;

  afterEach(async () => {
    await app.close();
  });

  async function health(redis: ReturnType<typeof testRedisAt>) {
    app = buildApp({ catalog: testCatalog, config, db: database.db, redis });
    const started = performance.now();
    const response = await app.inject({ method: "GET", url: "/api/health" });
    return { response, took: performance.now() - started };
  }

  const expected = {
    status: "error",
    commit,
    version: readVersion(),
    instance: instanceId,
    database: { status: "up", schemaVersion },
    redis: { status: "down" },
  };

  it("answers 503 with the database still up when Redis cannot be reached", async () => {
    const redis = testRedisAt({ port: await closedPort() });
    try {
      const { response } = await health(redis);

      expect(response.statusCode).toBe(503);
      expect(response.json()).toEqual(expected);
      const body: unknown = response.json();
      expect(healthSchema.parse(body)).toEqual(body);
    } finally {
      redis.destroy();
    }
  });

  it("answers 503 within 1 s when Redis accepts the connection and never answers", async () => {
    const hung = await tcpServer();
    const redis = testRedisAt({ port: hung.port });
    try {
      const { response, took } = await health(redis);

      expect(response.statusCode).toBe(503);
      expect(response.json()).toEqual(expected);
      expect(took).toBeLessThan(1000);
    } finally {
      redis.destroy();
      await hung.close();
    }
  });

  it("answers 503 naming both when the database and Redis are down", async () => {
    const unreachable = createDatabase(
      testDatabaseSettings("szop_test_missing"),
    );
    const redis = testRedisAt({ port: await closedPort() });
    app = buildApp({
      catalog: testCatalog,
      config,
      db: unreachable,
      redis,
    });
    try {
      const response = await app.inject({ method: "GET", url: "/api/health" });

      expect(response.statusCode).toBe(503);
      expect(response.json()).toMatchObject({
        database: { status: "down" },
        redis: { status: "down" },
      });
    } finally {
      await unreachable.$client.end();
      redis.destroy();
    }
  });

  it.each(["closed", "hung"])(
    "answers /api/live 200 when Redis is %s",
    async (kind) => {
      const hung = kind === "hung" ? await tcpServer() : undefined;
      const redis = testRedisAt({ port: hung?.port ?? (await closedPort()) });
      app = buildApp({ catalog: testCatalog, config, db: database.db, redis });
      try {
        const response = await app.inject({ method: "GET", url: "/api/live" });

        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual({ status: "ok" });
      } finally {
        redis.destroy();
        await hung?.close();
      }
    },
  );

  it("starts with Redis down and reports it up once it comes, without a restart", async () => {
    // Nothing listens on the port yet; a proxy to the real Redis takes it later.
    const port = await closedPort();
    const redis = testRedisAt({ port });
    let proxy: Awaited<ReturnType<typeof tcpServer>> | undefined;
    try {
      const first = await health(redis);
      expect(first.response.statusCode).toBe(503);

      proxy = await tcpServer((socket) => {
        const upstream = connect(testConfig().redis.port, "127.0.0.1");
        upstream.on("error", () => socket.destroy());
        socket.on("error", () => upstream.destroy());
        socket.pipe(upstream).pipe(socket);
      }, port);
      await vi.waitFor(
        async () => {
          const response = await app.inject({
            method: "GET",
            url: "/api/health",
          });
          expect(response.statusCode).toBe(200);
          expect(response.json()).toMatchObject({ redis: { status: "up" } });
        },
        { timeout: 5000, interval: 100 },
      );
    } finally {
      redis.destroy();
      await proxy?.close();
    }
  });
});

// The landing page on dzwoniec.com asks /api/health from the browser with a
// no-cors request (ADR 0044, decision 5). The browser hands the page the
// answer only if the response's Cross-Origin-Resource-Policy allows it, and
// helmet's default, same-origin, makes the request fail as if nothing had
// answered (ADR 0046).
describe("GET /api/health from pages of the same site", () => {
  const database = useTestDatabase();
  let app: FastifyInstance;

  afterEach(async () => {
    await app.close();
  });

  it("lets pages of the same site receive the answer", async () => {
    app = buildApp({
      catalog: testCatalog,
      config,
      db: database.db,
      redis: testRedis(),
    });

    const response = await app.inject({ method: "GET", url: "/api/health" });

    expect(response.headers["cross-origin-resource-policy"]).toBe("same-site");
  });

  it("allows it when the database is down too, which still counts as an answer", async () => {
    const unreachable = createDatabase(
      testDatabaseSettings("szop_test_missing"),
    );
    app = buildApp({
      catalog: testCatalog,
      config,
      db: unreachable,
      redis: testRedis(),
    });

    try {
      const response = await app.inject({ method: "GET", url: "/api/health" });

      expect(response.statusCode).toBe(503);
      expect(response.headers["cross-origin-resource-policy"]).toBe(
        "same-site",
      );
    } finally {
      await unreachable.$client.end();
    }
  });

  it.each(["/api/live", "/api/nothing-here"])(
    "keeps every other response same-origin: %s",
    async (url) => {
      app = buildApp({
        catalog: testCatalog,
        config,
        db: database.db,
        redis: testRedis(),
      });

      const response = await app.inject({ method: "GET", url });

      expect(response.headers["cross-origin-resource-policy"]).toBe(
        "same-origin",
      );
    },
  );
});

describe("GET /api/live", () => {
  const database = useTestDatabase();
  let app: FastifyInstance;

  afterEach(async () => {
    await app.close();
  });

  it("answers 200 while the database is up", async () => {
    app = buildApp({
      catalog: testCatalog,
      config,
      db: database.db,
      redis: testRedis(),
    });

    const response = await app.inject({ method: "GET", url: "/api/live" });

    expect(response.statusCode).toBe(200);
    expect(response.headers["content-type"]).toMatch(/^application\/json/);
    expect(response.json()).toEqual({ status: "ok" });
  });

  it("answers 200 while the database cannot be reached", async () => {
    const unreachable = createDatabase(
      testDatabaseSettings("szop_test_missing"),
    );
    app = buildApp({
      catalog: testCatalog,
      config,
      db: unreachable,
      redis: testRedis(),
    });

    try {
      const live = await app.inject({ method: "GET", url: "/api/live" });
      const health = await app.inject({ method: "GET", url: "/api/health" });

      expect(live.statusCode).toBe(200);
      expect(live.json()).toEqual({ status: "ok" });
      expect(health.statusCode).toBe(503);
    } finally {
      await unreachable.$client.end();
    }
  });

  // The load balancer reuses a connection for up to 60 seconds; a shorter
  // timeout would let the API close it just as a request arrives (a 502).
  it("keeps idle connections longer than the load balancer's 60 seconds", () => {
    app = buildApp({
      catalog: testCatalog,
      config,
      db: database.db,
      redis: testRedis(),
    });

    expect(app.server.keepAliveTimeout).toBeGreaterThan(60_000);
  });
});

describe("the log", () => {
  const database = useTestDatabase();
  let app: FastifyInstance;

  afterEach(async () => {
    await app.close();
  });

  const requestLines = (lines: LogLine[]): LogLine[] =>
    lines.filter(
      ({ msg }) => msg === "incoming request" || msg === "request completed",
    );

  it.each(["/api/health", "/api/health?probe=1", "/api/live"])(
    "has no request lines for a healthy GET %s",
    async (url) => {
      const log = captureLog();
      app = buildApp({
        catalog: testCatalog,
        config: testConfig({ logLevel: "info" }),
        db: database.db,
        logStream: log.stream,
        redis: testRedis(),
      });

      const response = await app.inject({ method: "GET", url });

      expect(response.statusCode).toBe(200);
      expect(requestLines(log.lines())).toEqual([]);
    },
  );

  it("still warns when the database cannot be reached, without request lines", async () => {
    const unreachable = createDatabase(
      testDatabaseSettings("szop_test_missing"),
    );
    const log = captureLog();
    app = buildApp({
      catalog: testCatalog,
      config: testConfig({ logLevel: "info" }),
      db: unreachable,
      logStream: log.stream,
      redis: testRedis(),
    });

    try {
      const response = await app.inject({ method: "GET", url: "/api/health" });

      expect(response.statusCode).toBe(503);
      expect(log.lines()).toContainEqual(
        expect.objectContaining({ msg: "database check failed" }),
      );
      expect(requestLines(log.lines())).toEqual([]);
    } finally {
      await unreachable.$client.end();
    }
  });

  // Fastify 5 deprecates the top-level disableRequestLogging option and
  // warns on every buildApp; Fastify 6 removes it.
  it("builds without a deprecation warning", () => {
    const emitWarning = vi.spyOn(process, "emitWarning");
    try {
      app = buildApp({
        catalog: testCatalog,
        config: testConfig(),
        db: database.db,
        redis: testRedis(),
      });

      expect(emitWarning).not.toHaveBeenCalled();
    } finally {
      emitWarning.mockRestore();
    }
  });

  it.each(["/api/healthz", "/api/health/x", "/api/live/x", "/api/livez"])(
    "keeps the request lines for GET %s",
    async (url) => {
      const log = captureLog();
      app = buildApp({
        catalog: testCatalog,
        config: testConfig({ logLevel: "info" }),
        db: database.db,
        logStream: log.stream,
        redis: testRedis(),
      });

      await app.inject({ method: "GET", url });

      expect(log.lines()).toContainEqual(
        expect.objectContaining({ msg: "incoming request" }),
      );
    },
  );
});
