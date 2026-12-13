import { afterAll, beforeAll } from "vitest";
import { closeTestRedis, openTestRedis } from "./redis.ts";

// Runs for every test file (vitest.config.ts, setupFiles).
beforeAll(openTestRedis);
afterAll(closeTestRedis);
