// Purpose: opens the connection to Redis.
// Logic: reconnects by itself, refuses commands at once while it is down
// instead of queueing them, and logs only the changes of state, with the
// password hidden.
// Exports:
// - `createRedis`: used by server.ts and the test setup
// - `withDeadline`: gives up on a call that takes too long; used by the limiter
//   and the health route
// - `Redis`, `RedisLog`: the types of the client and of the log it needs

import { createClient, type RedisClientOptions } from "redis";
import type { RedisSettings } from "../config.ts";

// The client's type as createClient infers it from the options, which is
// narrower than the one it declares for a bare ReturnType.
function newClient(options: RedisClientOptions) {
  return createClient(options);
}
export type Redis = ReturnType<typeof newClient>;

// What createRedis needs of a logger: server.ts builds the client before the
// app that owns the real one.
export interface RedisLog {
  info(fields: object, message: string): void;
  warn(fields: object, message: string): void;
}

// A client that is already connecting. It never waits for Redis: with the
// offline queue off, a command while Redis is away rejects at once, so a
// request fails fast instead of hanging (PH-39 spec, 2.2).
export function createRedis(settings: RedisSettings, log: RedisLog): Redis {
  const client = newClient({
    password: settings.password,
    socket: {
      host: settings.host,
      port: settings.port,
      ...(settings.tls === "verify-full" && { tls: true as const }),
      connectTimeout: 2000,
      // A connection that says nothing for 5 s is dead; the pings below keep a
      // healthy idle one talking.
      socketTimeout: 5000,
      // Never gives up, waiting a little longer each time, up to 2 s.
      reconnectStrategy: (retries) => Math.min(100 * 2 ** retries, 2000),
    },
    pingInterval: 2000,
    disableOfflineQueue: true,
  });

  // A change of state only: a down Redis fails every retry the same way.
  let down = false;
  client.on("error", (error: Error & { code?: string }) => {
    if (down) return;
    down = true;
    // The message may quote what the client sent, which includes the password.
    const reason = settings.password
      ? error.message.replaceAll(settings.password, "[redacted]")
      : error.message;
    log.warn({ code: error.code, reason }, "Redis connection lost");
  });
  client.on("ready", () => {
    if (!down) return;
    down = false;
    log.info({}, "Redis connection restored");
  });

  // Errors reach the listener above; the retries go on.
  client.connect().catch(() => undefined);
  return client;
}

// Races a Redis call against a deadline, so a Redis that accepts the
// connection and never answers counts as down.
export function withDeadline<T>(call: Promise<T>, ms = 500): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`Redis did not answer within ${String(ms)} ms`));
    }, ms);
  });
  return Promise.race([call, deadline]).finally(() => {
    clearTimeout(timer);
  });
}
