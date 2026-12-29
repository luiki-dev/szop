// What is tested: reading the settings from the environment (config.ts): which
// values are accepted, which are refused and what the error says.
//
// Cases:
// - loadConfig:
//   - returns the typed config for a valid environment
//   - refuses a BETTER_AUTH_SECRET under 32 characters, without echoing it
//   - refuses an APP_ORIGIN with a path, with ftp, without a scheme, and one
//     that is no URL
//   - normalizes APP_ORIGIN to an origin
//   - ignores variables it does not know
//   - resolves a relative WEB_ROOT against the working directory
//   - keeps an absolute WEB_ROOT as it is
//   - names each required variable when it is missing
//   - lists every problem at once
//   - rejects an empty HOST, DATABASE_*, WEB_ROOT or TRUSTED_PROXIES instead of
//     treating it as missing
//   - range-checks PORT and DATABASE_PORT
//   - rejects an unknown LOG_LEVEL, or one in upper case
//   - reads DATABASE_TLS=verify-full
//   - leaves caFile unset without DATABASE_CA_FILE
//   - resolves DATABASE_CA_FILE
//   - rejects an empty DATABASE_CA_FILE
//   - rejects an unknown or empty DATABASE_TLS, or one in upper case
//   - reads TRUSTED_PROXIES: none, one address or range, or several
//   - rejects a malformed TRUSTED_PROXIES, or a range that holds every address
//   - reads the commit
//   - accepts unknown
//   - refuses a commit that is empty, short, in upper case or a branch name
//   - never puts a value in the error
// - redis settings:
//   - reads the password when there is one
//   - accepts REDIS_TLS=verify-full with a password
//   - requires REDIS_PASSWORD with verify-full, naming it as missing
//   - rejects an empty REDIS_HOST, REDIS_KEY_PREFIX or REDIS_PASSWORD instead
//     of treating it as missing
//   - range-checks REDIS_PORT
//   - rejects an unknown or empty REDIS_TLS, or one in upper case
//   - never puts the password in an error
// - LIMITS:
//   - replaces one entry and leaves the rest
//   - stops the start on unknown names, bad numbers, missing or extra fields,
//     and text that is not a JSON object
//   - says that a value is not JSON
// - email settings:
//   - refuses a start without EMAIL_TRANSPORT or EMAIL_FROM, naming each
//   - requires SMTP_HOST and SMTP_PORT with smtp
//   - ignores the SMTP settings with ses
//   - accepts an EMAIL_FROM with and without a display name
//   - refuses an empty or malformed EMAIL_FROM
//   - refuses an unknown transport

import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { loadConfig } from "./config.ts";
import { defaultLimits } from "./limits/limits.ts";

const valid = {
  HOST: "127.0.0.1",
  PORT: "3000",
  LOG_LEVEL: "info",
  DATABASE_HOST: "127.0.0.1",
  DATABASE_PORT: "5432",
  DATABASE_NAME: "szop",
  DATABASE_USER: "szop",
  DATABASE_PASSWORD: "szop",
  DATABASE_TLS: "none",
  WEB_ROOT: "../web/dist",
  TRUSTED_PROXIES: "none",
  GIT_COMMIT: "0123456789abcdef0123456789abcdef01234567",
  BETTER_AUTH_SECRET: "0123456789abcdef0123456789abcdef",
  APP_ORIGIN: "http://localhost:5173",
  EMAIL_TRANSPORT: "smtp",
  EMAIL_FROM: "Szop <noreply@szop.dzwoniec.com>",
  SMTP_HOST: "localhost",
  SMTP_PORT: "1025",
  REDIS_HOST: "127.0.0.1",
  REDIS_PORT: "6379",
  REDIS_TLS: "none",
  REDIS_KEY_PREFIX: "szop:",
};

const names = Object.keys(valid);

// The message loadConfig throws for env.
function errorFor(env: Record<string, string | undefined>): string {
  try {
    loadConfig(env);
  } catch (error) {
    return (error as Error).message;
  }
  throw new Error("expected loadConfig to throw");
}

describe("loadConfig", () => {
  it("returns the typed config for a valid environment", () => {
    expect(loadConfig(valid)).toEqual({
      host: "127.0.0.1",
      port: 3000,
      logLevel: "info",
      database: {
        host: "127.0.0.1",
        port: 5432,
        name: "szop",
        user: "szop",
        password: "szop",
        tls: "none",
      },
      webRoot: resolve("../web/dist"),
      trustedProxies: [],
      commit: "0123456789abcdef0123456789abcdef01234567",
      betterAuthSecret: "0123456789abcdef0123456789abcdef",
      appOrigin: "http://localhost:5173",
      email: {
        transport: "smtp",
        from: "Szop <noreply@szop.dzwoniec.com>",
        smtpHost: "localhost",
        smtpPort: 1025,
      },
      redis: {
        host: "127.0.0.1",
        port: 6379,
        tls: "none",
        keyPrefix: "szop:",
      },
      limits: defaultLimits,
    });
  });

  it("refuses a BETTER_AUTH_SECRET under 32 characters, without echoing it", () => {
    const secret = "a".repeat(31);
    const message = errorFor({ ...valid, BETTER_AUTH_SECRET: secret });
    expect(message).toContain("BETTER_AUTH_SECRET");
    expect(message).toContain("must be at least 32 characters");
    expect(message).not.toContain(secret);
  });

  it.each([
    "http://localhost/app",
    "ftp://localhost",
    "localhost:5173",
    "not a url",
  ])("refuses the APP_ORIGIN %s", (value) => {
    expect(errorFor({ ...valid, APP_ORIGIN: value })).toContain("APP_ORIGIN");
  });

  it("normalizes APP_ORIGIN to an origin", () => {
    expect(
      loadConfig({ ...valid, APP_ORIGIN: "https://szop.dzwoniec.com/" })
        .appOrigin,
    ).toBe("https://szop.dzwoniec.com");
  });

  it("ignores variables it does not know", () => {
    expect(loadConfig({ ...valid, PATH: "/usr/bin" })).toEqual(
      loadConfig(valid),
    );
  });

  it("resolves a relative WEB_ROOT against the working directory", () => {
    expect(loadConfig({ ...valid, WEB_ROOT: "../web/dist" }).webRoot).toBe(
      resolve(process.cwd(), "../web/dist"),
    );
  });

  it("keeps an absolute WEB_ROOT as it is", () => {
    expect(loadConfig({ ...valid, WEB_ROOT: "/srv/szop/web" }).webRoot).toBe(
      "/srv/szop/web",
    );
  });

  it.each(names)("names %s when it is missing", (name) => {
    expect(errorFor({ ...valid, [name]: undefined })).toContain(
      `${name}: missing`,
    );
  });

  it("lists every problem at once", () => {
    const message = errorFor({});
    for (const name of names) {
      expect(message).toContain(`${name}: missing`);
    }
  });

  it.each([
    "HOST",
    "DATABASE_HOST",
    "DATABASE_NAME",
    "DATABASE_USER",
    "DATABASE_PASSWORD",
    "WEB_ROOT",
    "TRUSTED_PROXIES",
  ])("rejects an empty %s instead of treating it as missing", (name) => {
    expect(errorFor({ ...valid, [name]: "" })).toMatch(
      new RegExp(`${name}: (?!missing)`),
    );
  });

  it.each(["PORT", "DATABASE_PORT"])("range-checks %s", (name) => {
    for (const port of ["abc", "0", "70000", "3000.5", ""]) {
      expect(errorFor({ ...valid, [name]: port })).toMatch(
        new RegExp(`${name}: (?!missing)`),
      );
    }
  });

  it.each(["loud", "INFO"])("rejects LOG_LEVEL=%j", (level) => {
    expect(errorFor({ ...valid, LOG_LEVEL: level })).toMatch(
      /LOG_LEVEL: (?!missing)/,
    );
  });

  it("reads DATABASE_TLS=verify-full", () => {
    expect(
      loadConfig({ ...valid, DATABASE_TLS: "verify-full" }).database.tls,
    ).toBe("verify-full");
  });

  it("leaves caFile unset without DATABASE_CA_FILE", () => {
    expect(loadConfig(valid).database.caFile).toBeUndefined();
  });

  it("resolves DATABASE_CA_FILE", () => {
    expect(
      loadConfig({ ...valid, DATABASE_CA_FILE: "certs/ca.pem" }).database
        .caFile,
    ).toBe(resolve("certs/ca.pem"));
  });

  it("rejects an empty DATABASE_CA_FILE", () => {
    expect(errorFor({ ...valid, DATABASE_CA_FILE: "" })).toMatch(
      /DATABASE_CA_FILE: (?!missing)/,
    );
  });

  it.each(["require", "VERIFY-FULL", ""])(
    "rejects DATABASE_TLS=%j",
    (value) => {
      expect(errorFor({ ...valid, DATABASE_TLS: value })).toMatch(
        /DATABASE_TLS: (?!missing)/,
      );
    },
  );

  it.each([
    ["none", []],
    ["10.0.0.0/16", ["10.0.0.0/16"]],
    ["10.0.1.5", ["10.0.1.5"]],
    ["fd00::/8", ["fd00::/8"]],
    ["10.0.0.0/1", ["10.0.0.0/1"]],
    ["10.0.0.0/32", ["10.0.0.0/32"]],
    ["fd00::/1", ["fd00::/1"]],
    ["fd00::/64", ["fd00::/64"]],
    ["fd00::/128", ["fd00::/128"]],
    ["10.0.0.0/16, 10.1.0.0/16", ["10.0.0.0/16", "10.1.0.0/16"]],
  ])("reads TRUSTED_PROXIES=%j", (value, expected) => {
    expect(
      loadConfig({ ...valid, TRUSTED_PROXIES: value }).trustedProxies,
    ).toEqual(expected);
  });

  it.each([
    "10.0.0.0/16,",
    "none,10.0.0.0/16",
    "localhost",
    "abc",
    "10.0.0.0/33",
    "10.0.0.0/x",
    "10.0.0.0/x8",
    "10.0.0.0/8x",
    "10.0.0.0/+8",
    "10.0.0.0/1e1",
    "10.0.0.0/8/8",
    "fd00::/129",
    "0.0.0.0/0",
    "::/0",
  ])("rejects TRUSTED_PROXIES=%j", (value) => {
    expect(errorFor({ ...valid, TRUSTED_PROXIES: value })).toMatch(
      /TRUSTED_PROXIES: (?!missing)/,
    );
  });

  it("reads the commit", () => {
    expect(loadConfig(valid).commit).toBe(
      "0123456789abcdef0123456789abcdef01234567",
    );
  });

  it("accepts unknown", () => {
    expect(loadConfig({ ...valid, GIT_COMMIT: "unknown" }).commit).toBe(
      "unknown",
    );
  });

  it.each(["", "0123456", "0123456789ABCDEF0123456789ABCDEF01234567", "main"])(
    "refuses the commit %j",
    (value) => {
      expect(errorFor({ ...valid, GIT_COMMIT: value })).toMatch(
        /GIT_COMMIT: (?!missing)/,
      );
    },
  );

  it("never puts a value in the error", () => {
    const secret = "s3cr3t-value";
    const message = errorFor({
      HOST: "",
      PORT: secret,
      LOG_LEVEL: secret,
      DATABASE_PORT: secret,
      DATABASE_PASSWORD: secret,
    });
    // The newline and indent make this line PORT's own, not DATABASE_PORT's.
    expect(message).toContain("\n  PORT:");
    expect(message).not.toContain(secret);
  });
});

describe("redis settings", () => {
  it("reads the password when there is one", () => {
    expect(
      loadConfig({ ...valid, REDIS_PASSWORD: "token" }).redis.password,
    ).toBe("token");
  });

  it("accepts REDIS_TLS=verify-full with a password", () => {
    const { redis } = loadConfig({
      ...valid,
      REDIS_TLS: "verify-full",
      REDIS_PASSWORD: "token",
    });
    expect(redis.tls).toBe("verify-full");
  });

  it("requires REDIS_PASSWORD with verify-full, naming it as missing", () => {
    expect(errorFor({ ...valid, REDIS_TLS: "verify-full" })).toContain(
      "REDIS_PASSWORD: missing",
    );
  });

  it.each(["REDIS_HOST", "REDIS_KEY_PREFIX", "REDIS_PASSWORD"])(
    "rejects an empty %s instead of treating it as missing",
    (name) => {
      expect(errorFor({ ...valid, [name]: "" })).toMatch(
        new RegExp(`${name}: (?!missing)`),
      );
    },
  );

  it("range-checks REDIS_PORT", () => {
    for (const port of ["abc", "0", "70000", ""]) {
      expect(errorFor({ ...valid, REDIS_PORT: port })).toMatch(
        /REDIS_PORT: (?!missing)/,
      );
    }
  });

  it.each(["require", "VERIFY-FULL", ""])("rejects REDIS_TLS=%j", (value) => {
    expect(errorFor({ ...valid, REDIS_TLS: value })).toMatch(
      /REDIS_TLS: (?!missing)/,
    );
  });

  it("never puts the password in an error", () => {
    const password = "s3cr3t-redis-token";
    const message = errorFor({
      ...valid,
      REDIS_PASSWORD: password,
      REDIS_TLS: "require",
      REDIS_PORT: password,
    });
    expect(message).toContain("REDIS_TLS:");
    expect(message).not.toContain(password);
  });
});

describe("LIMITS", () => {
  it("replaces one entry and leaves the rest", () => {
    const LIMITS = '{"requests":{"max":5,"seconds":10},"lists":2}';
    expect(loadConfig({ ...valid, LIMITS }).limits).toEqual({
      ...defaultLimits,
      requests: { max: 5, seconds: 10 },
      lists: 2,
    });
  });

  it.each([
    '{"request":{"max":5,"seconds":60}}',
    '{"requests":{"max":0,"seconds":60}}',
    '{"requests":{"max":5,"seconds":0}}',
    '{"requests":{"max":1.5,"seconds":60}}',
    '{"requests":{"max":5}}',
    '{"requests":{"max":5,"seconds":60,"burst":1}}',
    '{"lists":0}',
    '{"lists":"2"}',
    '{"requests":',
    "[]",
    "null",
    "",
  ])("stops the start on %j", (LIMITS) => {
    expect(errorFor({ ...valid, LIMITS })).toMatch(/LIMITS: (?!missing)/);
  });

  it("says that a value is not JSON", () => {
    expect(errorFor({ ...valid, LIMITS: "lists=2" })).toContain(
      "LIMITS: must be JSON",
    );
  });
});

describe("email settings", () => {
  it("refuses a start without EMAIL_TRANSPORT or EMAIL_FROM, naming each", () => {
    const message = errorFor({
      ...valid,
      EMAIL_TRANSPORT: undefined,
      EMAIL_FROM: undefined,
    });
    expect(message).toContain("EMAIL_TRANSPORT: missing");
    expect(message).toContain("EMAIL_FROM: missing");
  });

  it.each(["SMTP_HOST", "SMTP_PORT"])("requires %s with smtp", (name) => {
    expect(errorFor({ ...valid, [name]: undefined })).toContain(
      `${name}: missing`,
    );
  });

  it("ignores the SMTP settings with ses", () => {
    expect(
      loadConfig({ ...valid, EMAIL_TRANSPORT: "ses", SMTP_PORT: undefined })
        .email,
    ).toEqual({ transport: "ses", from: "Szop <noreply@szop.dzwoniec.com>" });
  });

  it.each(["noreply@szop.dzwoniec.com", "Szop <noreply@szop.dzwoniec.com>"])(
    "accepts EMAIL_FROM %s",
    (from) => {
      expect(loadConfig({ ...valid, EMAIL_FROM: from }).email.from).toBe(from);
    },
  );

  it.each(["noreply", "Szop <noreply>", "Szop noreply@szop.dzwoniec.com", ""])(
    "refuses EMAIL_FROM %j",
    (from) => {
      expect(errorFor({ ...valid, EMAIL_FROM: from })).toContain("EMAIL_FROM:");
    },
  );

  it("refuses an unknown transport", () => {
    expect(errorFor({ ...valid, EMAIL_TRANSPORT: "sendmail" })).toContain(
      "EMAIL_TRANSPORT:",
    );
  });
});
