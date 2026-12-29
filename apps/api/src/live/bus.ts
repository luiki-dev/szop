// Purpose: carries the news of a change to the open streams of the people it
// concerns, on every instance.
// Logic: an instance publishes {users, list} on one Redis channel, and each
// instance passes it to its own streams of those users. The subscriber is a
// second connection, opened with the first stream; after it has been away,
// every stream is told null, since what it missed is not known. When nothing
// can be published, this instance's streams are told directly.
// Exports: `createBus`, called by app.ts, and the type `Bus`, used by the
// stream's route and by the routes that change something.

import { changeSchema } from "@szop/shared";
import { z } from "zod";
import { withDeadline, type Redis, type RedisLog } from "../redis/redis.ts";

type Send = (list: string | null) => void;

export interface Bus {
  // Never fails, and takes at most 500 ms.
  announce(users: string[], list: string | null): Promise<void>;
  // Returns what unsubscribes, to be called once.
  subscribe(userId: string, send: Send): () => void;
  // Once subscribed, or after 500 ms.
  ready(): Promise<void>;
  close(): void;
}

// Only the kind of the error: a message may quote the password. Most of the
// client's errors have neither a code nor a name of their own.
const kind = (error: Error & { code?: string }) => ({
  errorCode: error.code ?? error.constructor.name,
});

const messageSchema = changeSchema.extend({ users: z.array(z.string()) });

export function createBus(
  redis: Redis,
  log: RedisLog,
  { prefix }: { prefix: string },
): Bus {
  const channel = `${prefix}changes`;
  const streams = new Map<string, Set<Send>>();
  let subscriber: Redis | undefined;
  // Whether the last publishing failed, and whether the subscriber is away:
  // each is logged once, not per change or per try.
  let failing = false;
  let away = false;
  let closed = false;
  let held: () => void = () => undefined;
  const holding = new Promise<void>((done) => (held = done));

  function deliver(users: Iterable<string>, list: string | null): void {
    for (const user of new Set(users)) {
      for (const send of streams.get(user) ?? []) send(list);
    }
  }

  function receive(text: string): void {
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      // Not JSON: left undefined, which the schema refuses.
    }
    // Two versions share the channel while a deployment runs.
    const message = messageSchema.safeParse(json);
    if (message.success) deliver(message.data.users, message.data.list);
  }

  function connect(): Redis {
    const client = redis.duplicate();
    const lost = (error: Error) => {
      if (away || closed) return;
      away = true;
      log.warn(kind(error), "Changes subscriber lost");
    };
    client.on("error", lost);
    // The client subscribes again by itself after a reconnect, but only to
    // what Redis has confirmed once, so a first try that failed is repeated.
    // For a subscription it holds, subscribe() does nothing.
    client.on("ready", () => {
      client.subscribe(channel, receive).then(() => {
        held();
        if (!away) return;
        away = false;
        log.info({}, "Changes subscriber restored");
        deliver(streams.keys(), null);
        // Else Redis refused, or the connection broke meanwhile.
      }, lost);
    });
    client.connect().catch(() => undefined);
    return client;
  }

  return {
    async announce(users, list) {
      // Stryker disable next-line ConditionalExpression: only saves a message that names nobody
      if (users.length === 0) return;
      try {
        await withDeadline(
          redis.publish(channel, JSON.stringify({ users, list })),
        );
        failing = false;
      } catch (error) {
        if (!failing) {
          failing = true;
          log.warn(kind(error as Error), "Change not published");
        }
        deliver(users, list);
      }
    },
    subscribe(userId, send) {
      if (!closed) subscriber ??= connect();
      const own = streams.get(userId) ?? new Set<Send>();
      streams.set(userId, own.add(send));
      return () => {
        own.delete(send);
        // Stryker disable next-line ConditionalExpression,CallExpression: a user without streams is only kept in memory
        if (own.size === 0) streams.delete(userId);
      };
    },
    ready: () => withDeadline(holding).catch(() => undefined),
    close() {
      closed = true;
      subscriber?.destroy();
      subscriber = undefined;
    },
  };
}
