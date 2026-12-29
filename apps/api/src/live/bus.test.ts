// What is tested: the bus that carries a change to the open streams (bus.ts),
// over the real Redis, with real time.
//
// Cases:
// - reaches the named people's streams of both instances, and no other's
// - stops delivering to a stream that unsubscribed
// - stays within its own key prefix
// - passes over a message that does not fit its schema
// - keeps a subscriber that is idle for longer than the socket's timeout
// - is ready as soon as Redis holds the subscription
// - with Redis away: announces within the deadline to this instance's streams,
//   and carries changes between instances again afterwards; each outage is
//   logged once, also the second one
// - holds a subscription asked for while Redis was away
// - logs once a subscription that Redis refuses
// - opens no connection of its own after close(), and says nothing of the one
//   it closed

import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createRedis, type Redis } from "../redis/redis.ts";
import { testConfig } from "../test/config.ts";
import { redisProxy } from "../test/redis-proxy.ts";
import { testRedis } from "../test/redis.ts";
import { createBus, type Bus } from "./bus.ts";

describe("the bus of changes", () => {
  const buses: Bus[] = [];
  const clients: Redis[] = [];
  // Each line as [message, fields].
  const lines: [string, object][] = [];
  const write = (fields: object, message: string) => {
    lines.push([message, fields]);
  };
  const log = { info: write, warn: write };

  afterEach(() => {
    for (const bus of buses.splice(0)) bus.close();
    for (const client of clients.splice(0)) client.destroy();
    lines.length = 0;
  });

  function newBus(prefix: string, redis: Redis = testRedis()): Bus {
    const bus = createBus(redis, log, { prefix });
    buses.push(bus);
    return bus;
  }

  async function redisThrough(port: number): Promise<Redis> {
    const client = createRedis(
      { ...testConfig().redis, port },
      { info: () => undefined, warn: () => undefined },
    );
    clients.push(client);
    if (!client.isReady) await once(client, "ready");
    return client;
  }

  async function listen(bus: Bus, user: string) {
    const got: (string | null)[] = [];
    const stop = bus.subscribe(user, (list) => got.push(list));
    await bus.ready();
    return { got, stop };
  }

  const prefix = () => `szop-test-${randomUUID()}:`;

  it("SYN-1.1: reaches the named people's streams of both instances, and no other's", async () => {
    const shared = prefix();
    const [first, second] = [newBus(shared), newBus(shared)];
    const here = await listen(first, "ada");
    const there = await listen(second, "ada");
    const stranger = await listen(second, "eve");

    const list = randomUUID();
    await first.announce(["ada", "bob"], list);

    // Two connections to Redis: either may hear it first.
    await vi.waitFor(() => {
      expect(there.got).toEqual([list]);
      expect(here.got).toEqual([list]);
    });
    expect(stranger.got).toEqual([]);
  });

  it("stops delivering to a stream that unsubscribed", async () => {
    const bus = newBus(prefix());
    const gone = await listen(bus, "ada");
    const stays = await listen(bus, "ada");
    gone.stop();

    await bus.announce(["ada"], null);

    await vi.waitFor(() => {
      expect(stays.got).toEqual([null]);
    });
    expect(gone.got).toEqual([]);
  });

  it("stays within its own key prefix", async () => {
    const mine = newBus(prefix());
    const theirs = await listen(newBus(prefix()), "ada");
    const own = await listen(mine, "ada");

    await mine.announce(["ada"], null);

    await vi.waitFor(() => {
      expect(own.got).toEqual([null]);
    });
    expect(theirs.got).toEqual([]);
  });

  it("passes over a message that does not fit its schema", async () => {
    const shared = prefix();
    const stream = await listen(newBus(shared), "ada");
    const channel = `${shared}changes`;

    await testRedis().publish(channel, "not JSON");
    await testRedis().publish(channel, JSON.stringify({ users: "ada" }));
    await testRedis().publish(
      channel,
      JSON.stringify({ users: ["ada"], list: "a name" }),
    );
    await testRedis().publish(
      channel,
      JSON.stringify({ users: ["ada"], list: null }),
    );

    await vi.waitFor(() => {
      expect(stream.got).toEqual([null]);
    });
    expect(lines).toEqual([]);
  });

  it("keeps a subscriber that is idle for longer than the socket's timeout", async () => {
    const bus = newBus(prefix());
    const stream = await listen(bus, "ada");

    // socketTimeout is 5 s (redis.ts).
    await new Promise((done) => setTimeout(done, 7000));
    await bus.announce(["ada"], null);

    await vi.waitFor(() => {
      expect(stream.got).toEqual([null]);
    });
    // A connection that had timed out would have said so.
    expect(lines).toEqual([]);
  });

  it("is ready as soon as Redis holds the subscription", async () => {
    // The deadline that would end the wait never comes.
    vi.useFakeTimers({ toFake: ["setTimeout"] });
    try {
      await listen(newBus(prefix()), "ada");
    } finally {
      vi.useRealTimers();
    }
  });

  it("with Redis away: announces within the deadline to this instance, and crosses instances again afterwards; each outage is logged once", async () => {
    const shared = prefix();
    const proxy = await redisProxy();
    const here = newBus(shared, await redisThrough(proxy.port));
    const local = await listen(here, "ada");
    const remote = await listen(newBus(shared), "ada");

    await proxy.cut();
    const list = randomUUID();
    const started = Date.now();
    await here.announce(["ada"], list);
    await here.announce(["ada"], list);
    await here.announce(["ada"], list);

    expect(Date.now() - started).toBeLessThan(2000);
    expect(local.got).toEqual([list, list, list]);

    await proxy.restore();
    // Back: what was missed is not known, so every stream reads again.
    await vi.waitFor(
      () => {
        expect(local.got.at(-1)).toBeNull();
      },
      { timeout: 10_000 },
    );
    const after = randomUUID();
    await vi.waitFor(
      async () => {
        await here.announce(["ada"], after);
        expect(remote.got).toContain(after);
        expect(local.got).toContain(after);
      },
      { timeout: 10_000, interval: 200 },
    );
    const cut = { errorCode: "SocketClosedUnexpectedlyError" };
    const outage = [
      ["Change not published", cut],
      ["Changes subscriber lost", cut],
    ];
    const restored = ["Changes subscriber restored", {}];
    const told = () => [lines.slice(0, 2).sort(), lines[2], lines.slice(3)];
    expect(told()).toEqual([outage, restored, []]);

    // A second outage is news again.
    lines.length = 0;
    local.got.length = 0;
    await proxy.cut();
    await here.announce(["ada"], list);
    await here.announce(["ada"], list);
    await proxy.restore();
    await vi.waitFor(
      () => {
        // One sent before the outage may come late.
        const got = local.got.filter((change) => change !== after);
        expect(got).toEqual([list, list, null]);
      },
      { timeout: 10_000 },
    );
    expect(told()).toEqual([outage, restored, []]);
    await proxy.cut();
  });

  it("holds a subscription asked for while Redis was away", async () => {
    const shared = prefix();
    const proxy = await redisProxy();
    const redis = await redisThrough(proxy.port);
    await proxy.cut();
    const bus = newBus(shared, redis);
    const started = Date.now();
    const stream = await listen(bus, "ada");
    expect(Date.now() - started).toBeLessThan(2000);

    await proxy.restore();

    await vi.waitFor(
      () => {
        expect(stream.got).toEqual([null]);
      },
      { timeout: 10_000 },
    );
    const list = randomUUID();
    await newBus(shared).announce(["ada"], list);
    await vi.waitFor(() => {
      expect(stream.got).toEqual([null, list]);
    });
    expect(lines).toEqual([
      ["Changes subscriber lost", { errorCode: "ECONNREFUSED" }],
      ["Changes subscriber restored", {}],
    ]);
    await proxy.cut();
  });

  it("logs once a subscription that Redis refuses", async () => {
    const refusing = {
      duplicate: () => {
        const client = testRedis().duplicate();
        clients.push(client);
        vi.spyOn(client, "subscribe").mockRejectedValue(new Error("NOPERM"));
        return client;
      },
    } as unknown as Redis;
    const bus = newBus(prefix(), refusing);

    await listen(bus, "ada");
    await listen(bus, "ada");

    // The error has no code, and its message stays out of the log.
    expect(lines).toEqual([
      ["Changes subscriber lost", { errorCode: "Error" }],
    ]);
  });

  it("says nothing of a subscriber it closed itself", async () => {
    const { promise, reject } = Promise.withResolvers<undefined>();
    const client = testRedis().duplicate();
    clients.push(client);
    const subscribe = vi.spyOn(client, "subscribe").mockReturnValue(promise);
    const redis = { duplicate: () => client } as unknown as Redis;
    const bus = newBus(prefix(), redis);
    bus.subscribe("ada", () => undefined);
    await vi.waitFor(() => {
      expect(subscribe).toHaveBeenCalled();
    });

    bus.close();
    reject(new Error("Disconnected"));
    await promise.catch(() => undefined);

    expect(lines).toEqual([]);
  });

  it("connects with the first stream, and neither keeps nor opens a connection after close()", async () => {
    const proxy = await redisProxy();
    const redis = await redisThrough(proxy.port);
    const duplicate = vi.spyOn(redis, "duplicate");
    const bus = newBus(prefix(), redis);
    expect(proxy.clients()).toBe(1);

    await listen(bus, "ada");
    expect(proxy.clients()).toBe(2);

    bus.close();
    await vi.waitFor(() => {
      expect(proxy.clients()).toBe(1);
    });
    bus.subscribe("ada", () => undefined);
    expect(duplicate).toHaveBeenCalledTimes(1);
    redis.destroy();
    clients.length = 0;
    await proxy.cut();
  });
});
