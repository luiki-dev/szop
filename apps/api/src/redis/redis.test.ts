// What is tested: the Redis client (redis.ts), on the real Redis and on servers
// that are closed or never answer.
//
// Cases:
// - createRedis:
//   - answers a PING from the real Redis
//   - rejects a command at once on a closed port instead of queueing it
//   - rejects within 1 s on a server that accepts and never answers
//   - still answers after 6 s idle
//   - logs the loss once, not at every retry
//   - never puts the password in a log, even when the server echoes it
// - destroy:
//   - returns at once against a Redis that never answers and stops reconnecting
// - withDeadline:
//   - gives the call's value when it answers in time
//   - rejects when the call takes longer than the deadline
//   - passes the call's own rejection on

import { afterEach, describe, expect, it } from "vitest";
import { testConfig } from "../test/config.ts";
import { closedPort, tcpServer, type TcpServer } from "../test/redis.ts";
import { createRedis, withDeadline, type Redis } from "./redis.ts";

const settings = testConfig().redis;
const logs: { level: string; fields: object }[] = [];
const log = {
  info: (fields: object) => {
    logs.push({ level: "info", fields });
  },
  warn: (fields: object) => {
    logs.push({ level: "warn", fields });
  },
};

const clients: Redis[] = [];
function client(overrides: Partial<typeof settings> = {}): Redis {
  const redis = createRedis({ ...settings, ...overrides }, log);
  clients.push(redis);
  return redis;
}

const servers: TcpServer[] = [];
async function listen(reply?: (data: string) => string): Promise<number> {
  const server = await tcpServer(
    reply &&
      ((socket) => {
        socket.on("data", (data) => socket.write(reply(data.toString())));
      }),
  );
  servers.push(server);
  return server.port;
}

async function elapsed(call: Promise<unknown>): Promise<number> {
  const start = performance.now();
  await call.catch(() => undefined);
  return performance.now() - start;
}

afterEach(async () => {
  for (const c of clients.splice(0)) c.destroy();
  await Promise.all(servers.splice(0).map((server) => server.close()));
  await new Promise((r) => setImmediate(r));
  // Last: a PING in flight is rejected by the destroy and still logs.
  logs.length = 0;
});

describe("createRedis", () => {
  it("answers a PING from the real Redis", async () => {
    const redis = client();
    await expect(
      withDeadline(
        (async () => {
          while (!redis.isReady) await new Promise((r) => setTimeout(r, 10));
          return redis.ping();
        })(),
        2000,
      ),
    ).resolves.toBe("PONG");
  });

  it("rejects a command at once on a closed port instead of queueing it", async () => {
    const redis = client({ port: await closedPort() });

    const took = await elapsed(redis.ping());

    await expect(redis.ping()).rejects.toThrow();
    expect(took).toBeLessThan(100);
  });

  it("rejects within 1 s on a server that accepts and never answers", async () => {
    const redis = client({ port: await listen() });

    const took = await elapsed(withDeadline(redis.ping()));

    await expect(withDeadline(redis.ping())).rejects.toThrow();
    expect(took).toBeLessThan(1000);
  });

  it("still answers after 6 s idle", async () => {
    const redis = client();
    await new Promise((r) => setTimeout(r, 6000));

    await expect(withDeadline(redis.ping())).resolves.toBe("PONG");
    expect(logs).toEqual([]);
  });

  it("logs the loss once, not at every retry", async () => {
    client({ port: await closedPort() });

    await new Promise((r) => setTimeout(r, 700));

    expect(logs.filter(({ level }) => level === "warn")).toHaveLength(1);
  });

  it("never puts the password in a log, even when the server echoes it", async () => {
    const password = "s3cr3t-redis-token";
    const port = await listen((data) => `-ERR bad ${data}\r\n`);
    client({ port, password });

    await new Promise((r) => setTimeout(r, 700));

    expect(logs.length).toBeGreaterThan(0);
    expect(JSON.stringify(logs)).not.toContain(password);
  });
});

describe("destroy", () => {
  it("returns at once against a Redis that never answers and stops reconnecting", async () => {
    let connections = 0;
    const server = await tcpServer(() => {
      connections++;
    });
    servers.push(server);
    const redis = client({ port: server.port });
    await new Promise((r) => setTimeout(r, 200));
    const before = connections;

    const start = performance.now();
    redis.destroy();
    const took = performance.now() - start;
    await new Promise((r) => setTimeout(r, 400));

    expect(took).toBeLessThan(100);
    expect(connections).toBe(before);
  });
});

describe("withDeadline", () => {
  it("gives the call's value when it answers in time", async () => {
    await expect(withDeadline(Promise.resolve(7), 50)).resolves.toBe(7);
  });

  it("rejects when the call takes longer than the deadline", async () => {
    await expect(
      withDeadline(new Promise(() => undefined), 20),
    ).rejects.toThrow("20 ms");
  });

  it("passes the call's own rejection on", async () => {
    await expect(
      withDeadline(Promise.reject(new Error("boom"))),
    ).rejects.toThrow("boom");
  });
});
