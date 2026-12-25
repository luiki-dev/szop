// What is tested: the counters in Redis (limiter.ts), on a real Redis and on
// one that is down or never answers.
//
// Cases:
// - consume:
//   - allows max tries and then gives the wait until the window ends
//   - does not extend the wait for a refused try
//   - allows again after the window
//   - lets exactly max of 50 parallel tries through
//   - shares the count between two limiters on two clients
//   - counts each name and each subject apart
//   - survives Redis losing its script cache, as a restart does
// - refund:
//   - makes room for one more try
//   - leaves no key after the window
//   - never gives more than max, when late refunds outnumber the new window's
//     tries
// - holdIfFull (LIM-4.12):
//   - starts the whole window again once the count is at max, and leaves it
//     alone below
//   - without it the window ends where the first try put it
//   - a refused try does not move the new end, and a refund frees one try
// - clear (LIM-4.12):
//   - lets the next try through
//   - does nothing on a missing key
// - takeEmail:
//   - is true max times, then false
//   - is true again when the first email leaves the window, not when all do
// - gives every key an expiry within its window
// - when Redis fails:
//   - rejects while Redis is down
//   - rejects within a second when Redis never answers

import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";
import { afterEach, describe, expect, it } from "vitest";
import type { RedisSettings } from "../config.ts";
import type { Redis } from "../redis/redis.ts";
import { testConfig } from "../test/config.ts";
import {
  closedPort,
  tcpServerSilentOnEval,
  testRedis,
  testRedisAt,
} from "../test/redis.ts";
import { createRateLimiter } from "./limiter.ts";
import type { RateLimit } from "./limits.ts";

const clients: Redis[] = [];
function clientAt(settings: Partial<RedisSettings>): Redis {
  const redis = testRedisAt(settings);
  clients.push(redis);
  return redis;
}

afterEach(() => {
  for (const client of clients.splice(0)) client.destroy();
});

// A limiter whose `requests` counter and email cap are both `limit`, under a
// prefix of its own.
function setUp(limit: RateLimit, redis = testRedis()) {
  const config = testConfig({ limits: { requests: limit, emails: limit } });
  const options = { limits: config.limits, prefix: config.redis.keyPrefix };
  const limiter = createRateLimiter(redis, options);
  return {
    options,
    limiter,
    consume: () => limiter.consume("requests", "a"),
    refund: () => limiter.refund("requests", "a"),
  };
}

const times = <T>(count: number, call: () => Promise<T>): Promise<T[]> =>
  Promise.all(Array.from({ length: count }, call));

describe("consume", () => {
  it("allows max tries and then gives the wait until the window ends", async () => {
    const { consume } = setUp({ max: 2, seconds: 60 });

    expect(await consume()).toBe(0);
    await sleep(20);
    expect(await consume()).toBe(0);

    const wait = await consume();
    expect(wait).toBeGreaterThanOrEqual(1);
    // Less than the window: it began at the first try, not the last.
    expect(wait).toBeLessThanOrEqual(60_000 - 15);
  });

  it("does not extend the wait for a refused try", async () => {
    const { consume } = setUp({ max: 1, seconds: 60 });
    await consume();
    const first = await consume();
    await sleep(20);

    expect(await consume()).toBeLessThanOrEqual(first - 15);
  });

  it("allows again after the window", async () => {
    const { consume } = setUp({ max: 1, seconds: 1 });
    await consume();

    const wait = await consume();
    expect(wait).toBeGreaterThan(0);
    await sleep(wait + 20);

    expect(await consume()).toBe(0);
  });

  it("lets exactly max of 50 parallel tries through", async () => {
    const { consume } = setUp({ max: 10, seconds: 60 });

    const waits = await times(50, consume);

    expect(waits.filter((wait) => wait === 0)).toHaveLength(10);
  });

  it("shares the count between two limiters on two clients", async () => {
    const { consume, options } = setUp({ max: 10, seconds: 60 });
    const second = clientAt({});
    await once(second, "ready");
    const other = createRateLimiter(second, options);

    const waits = await Promise.all([
      times(25, consume),
      times(25, () => other.consume("requests", "a")),
    ]);

    expect(waits.flat().filter((wait) => wait === 0)).toHaveLength(10);
  });

  it("counts each name and each subject apart", async () => {
    const limit = { max: 1, seconds: 60 };
    const config = testConfig({
      limits: { requests: limit, guestsPerIp: limit },
    });
    const limiter = createRateLimiter(testRedis(), {
      limits: config.limits,
      prefix: config.redis.keyPrefix,
    });
    await limiter.consume("requests", "a");

    expect(await limiter.consume("requests", "b")).toBe(0);
    expect(await limiter.consume("guestsPerIp", "a")).toBe(0);
    expect(await limiter.consume("requests", "a")).toBeGreaterThan(0);
  });

  it("survives Redis losing its script cache, as a restart does", async () => {
    const { consume } = setUp({ max: 2, seconds: 60 });
    await consume();

    await testRedis().scriptFlush();

    expect(await consume()).toBe(0);
  });
});

describe("refund", () => {
  it("makes room for one more try", async () => {
    const { consume, refund } = setUp({ max: 2, seconds: 60 });
    await times(2, consume);

    await refund();

    expect(await consume()).toBe(0);
    expect(await consume()).toBeGreaterThan(0);
  });

  it("leaves no key after the window", async () => {
    const { consume, refund, options } = setUp({ max: 2, seconds: 1 });
    await consume();
    await sleep(1050);

    await refund();

    expect(await testRedis().keys(`${options.prefix}*`)).toEqual([]);
  });

  it("never gives more than max, when late refunds outnumber the new window's tries", async () => {
    const { consume, refund } = setUp({ max: 2, seconds: 60 });
    await consume();

    await times(3, refund);

    const waits = await times(5, consume);
    expect(waits.filter((wait) => wait === 0)).toHaveLength(2);
  });
});

describe("LIM-4.12: holdIfFull", () => {
  // A try at 0 s and two at 1.5 s, in a window of 2 s.
  async function threeTries(hold: boolean) {
    const { limiter, consume, refund } = setUp({ max: 3, seconds: 2 });
    const holdIfFull = () => limiter.holdIfFull("requests", "a");
    const tryOnce = async () => {
      expect(await consume()).toBe(0);
      if (hold) await holdIfFull();
    };
    await tryOnce();
    await sleep(1500);
    await tryOnce();
    await tryOnce();
    return { consume, refund };
  }

  it("starts the whole window again once the count is at max", async () => {
    const { consume } = await threeTries(true);

    expect(await consume()).toBeGreaterThan(1500);
  });

  it("leaves the window as it was below max", async () => {
    const { limiter, consume, options } = setUp({ max: 3, seconds: 60 });
    await consume();
    await sleep(20);

    await limiter.holdIfFull("requests", "a");

    const left = await testRedis().pTTL(`${options.prefix}limit:requests:a`);
    expect(left).toBeLessThanOrEqual(60_000 - 15);
  });

  it("without it the window ends where the first try put it", async () => {
    const { consume } = await threeTries(false);

    expect(await consume()).toBeLessThanOrEqual(500);
  });

  it("a refused try does not move the new end, and a refund frees one try", async () => {
    const { consume, refund } = await threeTries(true);
    const first = await consume();
    await sleep(20);

    expect(await consume()).toBeLessThanOrEqual(first - 15);
    await refund();
    expect(await consume()).toBe(0);
    expect(await consume()).toBeGreaterThan(0);
  });
});

describe("LIM-4.12: clear", () => {
  it("lets the next try through", async () => {
    const { limiter, consume } = setUp({ max: 2, seconds: 60 });
    await times(2, consume);

    await limiter.clear("requests", "a");

    expect(await consume()).toBe(0);
  });

  it("does nothing on a missing key", async () => {
    const { limiter, options } = setUp({ max: 2, seconds: 60 });

    await limiter.clear("requests", "a");

    expect(await testRedis().keys(`${options.prefix}*`)).toEqual([]);
  });
});

describe("takeEmail", () => {
  it("is true max times, then false", async () => {
    const { limiter } = setUp({ max: 10, seconds: 60 });

    const taken = await times(50, () => limiter.takeEmail());

    expect(taken.filter(Boolean)).toHaveLength(10);
    expect(await limiter.takeEmail()).toBe(false);
  });

  it("is true again when the first email leaves the window, not when all do", async () => {
    const { limiter } = setUp({ max: 2, seconds: 1 });
    expect(await limiter.takeEmail()).toBe(true);
    await sleep(600);
    expect(await limiter.takeEmail()).toBe(true);
    expect(await limiter.takeEmail()).toBe(false);

    // Past the first email's second, well inside the second one's.
    await sleep(450);

    expect(await limiter.takeEmail()).toBe(true);
    expect(await limiter.takeEmail()).toBe(false);
  });
});

it("gives every key an expiry within its window", async () => {
  const { limiter, consume, refund, options } = setUp({ max: 2, seconds: 60 });
  await times(3, consume);
  await refund();
  await limiter.consume("requests", "b");
  await limiter.refund("requests", "b");
  await limiter.consume("requests", "b");
  await times(3, () => limiter.takeEmail());

  const keys = await testRedis().keys(`${options.prefix}*`);

  expect(keys).toHaveLength(3);
  for (const key of keys) {
    const left = await testRedis().pTTL(key);
    expect(left).toBeGreaterThan(0);
    expect(left).toBeLessThanOrEqual(60_000);
  }
});

describe("when Redis fails", () => {
  async function expectRejections(redis: Redis) {
    const { limiter, consume, refund } = setUp({ max: 2, seconds: 60 }, redis);
    const start = performance.now();
    const results = await Promise.allSettled([
      consume(),
      refund(),
      limiter.takeEmail(),
      limiter.holdIfFull("requests", "a"),
      limiter.clear("requests", "a"),
    ]);
    expect(results.map(({ status }) => status)).toEqual(
      Array(5).fill("rejected"),
    );
    expect(performance.now() - start).toBeLessThan(1000);
  }

  it("rejects while Redis is down", async () => {
    await expectRejections(clientAt({ port: await closedPort() }));
  });

  it("rejects within a second when Redis never answers", async () => {
    const server = await tcpServerSilentOnEval();
    try {
      const redis = clientAt({ port: server.port });
      await once(redis, "ready");
      await expectRejections(redis);
    } finally {
      await server.close();
    }
  });
});
