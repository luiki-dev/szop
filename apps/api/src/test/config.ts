// Purpose: test helper: a complete set of settings.
// Logic: fills in every setting, with a Redis prefix of its own so that tests
// do not share counters, and applies the caller's changes.
// Exports: `testConfig`, used by the API tests that need settings, mostly to
// build the application.

import { randomUUID } from "node:crypto";
import type { Config } from "../config.ts";
import { defaultLimits, type Limits } from "../limits/limits.ts";

// A whole Config for tests; each test overrides only what it is about.
// `limits` is merged over the defaults, as LIMITS is.
export function testConfig(
  overrides: Partial<Omit<Config, "limits">> & {
    limits?: Partial<Limits>;
  } = {},
): Config {
  return {
    host: "127.0.0.1",
    port: 3000,
    logLevel: "silent",
    // Not used: each test passes its own database to buildApp.
    database: {
      host: "",
      port: 1,
      name: "",
      user: "",
      password: "",
      tls: "none",
    },
    // Not served: tests that serve the SPA pass their own folder.
    webRoot: "/nonexistent/szop-web-root",
    // The test client, so signIn can give each guest its own address: Better
    // Auth's sign-in limit counts in memory shared by a whole test file.
    trustedProxies: ["127.0.0.1"],
    commit: "unknown",
    betterAuthSecret: "test-secret-".padEnd(32, "x"),
    appOrigin: "http://localhost",
    // Mailpit from compose.yaml, like PostgreSQL.
    email: {
      transport: "smtp",
      from: "Szop <noreply@szop.dzwoniec.com>",
      smtpHost: "127.0.0.1",
      smtpPort: 1025,
    },
    // Redis from compose.yaml, like PostgreSQL. Each app gets a prefix of its
    // own, so tests never meet each other's counters.
    redis: {
      host: "127.0.0.1",
      port: 6379,
      tls: "none",
      keyPrefix: `szop-test-${randomUUID()}:`,
    },
    ...overrides,
    limits: { ...defaultLimits, ...overrides.limits },
  };
}
