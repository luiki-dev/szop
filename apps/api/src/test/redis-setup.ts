// Purpose: opens the shared Redis client before each API test file and closes
// it after.
// Logic: none of its own; it calls test/redis.ts.
// Exports: nothing; Vitest runs it (see vitest.config.ts).

import { afterAll, beforeAll } from "vitest";
import { closeTestRedis, openTestRedis } from "./redis.ts";

// Runs for every test file (vitest.config.ts, setupFiles).
beforeAll(openTestRedis);
afterAll(closeTestRedis);
