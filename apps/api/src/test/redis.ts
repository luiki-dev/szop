// Purpose: test helper: Redis for the tests, working or broken.
// Logic: keeps one client per test file, and starts small TCP servers that
// stand in for a Redis that hangs or stops answering.
// Exports: `testRedis` (the working client, used by most tests),
// `openTestRedis` and `closeTestRedis` (for redis-setup.ts), and clients and
// servers for the tests of failures: `testRedisAt`, `tcpServer`, `closedPort`,
// `tcpServerSilentOnEval` and the type `TcpServer`.

import { once } from "node:events";
import { createServer, type Socket } from "node:net";
import type { RedisSettings } from "../config.ts";
import { createRedis, type Redis } from "../redis/redis.ts";
import { testConfig } from "./config.ts";

const silent = { info: () => undefined, warn: () => undefined };

// One connected client per test file, for the apps its tests build: opened
// before the file's tests and closed after them (redis-setup.ts). A test of
// Redis being down builds its own with createRedis.
let shared: Redis | undefined;

export async function openTestRedis(): Promise<void> {
  const client = createRedis(testConfig().redis, silent);
  if (!client.isReady) await once(client, "ready");
  shared = client;
}

export function closeTestRedis(): void {
  shared?.destroy();
  shared = undefined;
}

export function testRedis(): Redis {
  if (!shared) throw new Error("testRedis runs only under Vitest");
  return shared;
}

// A client for settings of the test's own (a closed port, a hung server). The
// caller closes it.
export function testRedisAt(settings: Partial<RedisSettings>): Redis {
  return createRedis({ ...testConfig().redis, ...settings }, silent);
}

export interface TcpServer {
  port: number;
  close(): Promise<void>;
}

// A TCP server on a free local port. Without `onSocket` it accepts connections
// and never answers: a Redis that hangs.
export async function tcpServer(
  onSocket: (socket: Socket) => void = () => undefined,
  port = 0,
): Promise<TcpServer> {
  const sockets = new Set<Socket>();
  const server = createServer((socket) => {
    sockets.add(socket);
    socket.on("error", () => undefined);
    socket.on("close", () => sockets.delete(socket));
    onSocket(socket);
  });
  await new Promise<void>((done) => server.listen(port, "127.0.0.1", done));
  return {
    port: (server.address() as { port: number }).port,
    close: async () => {
      for (const socket of sockets) socket.destroy();
      await new Promise((done) => server.close(done));
    },
  };
}

// A port nothing listens on: a Redis that is down.
export async function closedPort(): Promise<number> {
  const server = await tcpServer();
  await server.close();
  return server.port;
}

// A Redis that is ready, answers the handshake and the pings, and goes silent
// on a script: only the 500 ms deadline ends such a call.
export function tcpServerSilentOnEval(): Promise<TcpServer> {
  return tcpServer((socket) => {
    socket.on("data", (data) => {
      const text = data.toString();
      if (text.includes("EVAL")) return;
      const commands = text.match(/^\*\d+\r$/gm) ?? [];
      socket.write("+OK\r\n".repeat(commands.length));
    });
  });
}
