// Purpose: counts tries in Redis, so that all copies of the API share the
// counts.
// Logic: small scripts that run inside Redis: a counter per time window, which
// can give a try back, be cleared or start its window again once full, and a
// sliding window for the cap on emails. A call that Redis does not answer in
// time fails.
// Exports: `createRateLimiter` (used by app.ts) and the type `RateLimiter` (for
// the routes, auth.ts, the request limit and the capped sender).

import { randomUUID } from "node:crypto";
import { withDeadline, type Redis } from "../redis/redis.ts";
import type { CounterName, Limits, RateLimit } from "./limits.ts";

// Every method rejects when Redis fails or does not answer in time; the caller
// decides whether that lets the request through.
export interface RateLimiter {
  // 0: allowed and counted. Otherwise the milliseconds until the next try; a
  // refused try is not counted.
  consume(name: CounterName, subject: string): Promise<number>;
  refund(name: CounterName, subject: string): Promise<void>;
  clear(name: CounterName, subject: string): Promise<void>;
  // At max, the whole window starts again from now; below it, nothing.
  holdIfFull(name: CounterName, subject: string): Promise<void>;
  // false: the cap is reached.
  takeEmail(): Promise<boolean>;
}

// Redis runs a script as one step, so two instances never both take the last
// place (PH-39 spec, 2.3).

// The window starts at the first counted try. PTTL is 0 in a key's last
// millisecond, which would read as "allowed", hence the 1.
const consumeScript = `
local n = tonumber(redis.call("GET", KEYS[1]) or "0")
if n >= tonumber(ARGV[1]) then
  return math.max(1, redis.call("PTTL", KEYS[1]))
end
if redis.call("INCR", KEYS[1]) == 1 then
  redis.call("PEXPIRE", KEYS[1], ARGV[2])
end
return 0`;

// Never below 0, and nothing without a key: refunds that arrive after their
// window ended must not add room to the next one, nor leave a key that never
// expires.
const refundScript = `
if tonumber(redis.call("GET", KEYS[1]) or "0") > 0 then
  redis.call("DECR", KEYS[1])
end
return 0`;

const holdScript = `
if tonumber(redis.call("GET", KEYS[1]) or "0") >= tonumber(ARGV[1]) then
  redis.call("PEXPIRE", KEYS[1], ARGV[2])
end
return 0`;

// A sliding window, by Redis's clock: each email frees its place when it is a
// window old.
const takeEmailScript = `
local time = redis.call("TIME")
local now = time[1] * 1000 + math.floor(time[2] / 1000)
redis.call("ZREMRANGEBYSCORE", KEYS[1], "-inf", now - ARGV[2])
if redis.call("ZCARD", KEYS[1]) >= tonumber(ARGV[1]) then
  return 0
end
redis.call("ZADD", KEYS[1], now, ARGV[3])
redis.call("PEXPIRE", KEYS[1], ARGV[2])
return 1`;

export function createRateLimiter(
  redis: Redis,
  options: { limits: Limits; prefix: string },
): RateLimiter {
  const { limits, prefix } = options;

  // EVAL sends the script's text each time, so a Redis that restarted and lost
  // its script cache needs no handling.
  async function run(
    script: string,
    key: string,
    limit: RateLimit,
    ...rest: string[]
  ): Promise<number> {
    const reply = await withDeadline(
      redis.eval(script, {
        keys: [`${prefix}limit:${key}`],
        arguments: [String(limit.max), String(limit.seconds * 1000), ...rest],
      }),
    );
    return Number(reply);
  }

  return {
    consume: (name, subject) =>
      run(consumeScript, `${name}:${subject}`, limits[name]),
    refund: async (name, subject) => {
      await run(refundScript, `${name}:${subject}`, limits[name]);
    },
    clear: async (name, subject) => {
      await withDeadline(redis.del(`${prefix}limit:${name}:${subject}`));
    },
    holdIfFull: async (name, subject) => {
      await run(holdScript, `${name}:${subject}`, limits[name]);
    },
    takeEmail: async () =>
      // Stryker disable next-line StringLiteral: any key no counter uses counts the same
      (await run(takeEmailScript, "emails", limits.emails, randomUUID())) === 1,
  };
}
