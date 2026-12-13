// Purpose: reads the API's settings from the environment variables.
// Logic: checks every variable with Zod and turns them into one typed object.
// All problems are reported at once, by the variable's name and never with its
// value, so that no secret reaches the log.
// Exports:
// - `loadConfig`: used by server.ts, send-test-email.ts and the test setup
// - `Config`: all the settings, as app.ts receives them
// - `DatabaseSettings`, `RedisSettings`, `EmailSettings`: the parts that the
//   database, Redis and email modules take

import { isIP } from "node:net";
import { resolve } from "node:path";
import { z } from "zod";
import { limitsSetting, type Limits } from "./limits/limits.ts";

const port = z.coerce.number().int().min(1).max(65535);

// An IPv4 or IPv6 address, optionally with a CIDR prefix length. A /0 prefix
// is every address, "trust everything", so it is refused.
function isAddressOrRange(entry: string): boolean {
  const parts = entry.split("/");
  // Stryker disable next-line StringLiteral: `split` always returns one element, so the default is unreachable
  const [address = "", prefix, ...rest] = parts;
  const version = isIP(address);
  if (version === 0 || rest.length > 0) return false;
  if (prefix === undefined) return true;
  return (
    /^\d+$/.test(prefix) &&
    Number(prefix) >= 1 &&
    Number(prefix) <= (version === 4 ? 32 : 128)
  );
}

// The proxies whose X-Forwarded-For entries are believed, by address: "none",
// or a comma-separated list of addresses and ranges. Never a hop count, which
// Fastify ignores, and never "trust everything" (ADR 0025, decision 7).
const trustedProxies = z
  .string()
  .min(1)
  .refine(
    (value) =>
      value === "none" ||
      value.split(",").every((entry) => isAddressOrRange(entry.trim())),
    'must be "none" or a comma-separated list of IP addresses and CIDR ranges',
  )
  .transform((value) =>
    value === "none" ? [] : value.split(",").map((entry) => entry.trim()),
  );

// The address the browser opens: http or https, no path. Normalized to the
// origin, so a trailing slash is harmless.
const appOrigin = z
  .string()
  .refine((value) => {
    if (!URL.canParse(value)) return false;
    const url = new URL(value);
    return (
      (url.protocol === "http:" || url.protocol === "https:") &&
      url.pathname === "/" &&
      url.search === "" &&
      url.hash === ""
    );
  }, "must be an http or https origin with no path")
  .transform((value) => new URL(value).origin);

// The sender: a bare address, or "Display Name <address>".
const emailAddress = z.email();
const emailFrom = z.string().refine((value) => {
  const match = /^(?:[^<>]*<([^<>]+)>|([^<>\s]+))$/.exec(value);
  const address = match?.[1] ?? match?.[2];
  return address !== undefined && emailAddress.safeParse(address).success;
}, 'must be an email address, optionally as "Name <address>"');

// SMTP_HOST and SMTP_PORT are required unless the transport is ses. `when`
// runs the check even when another setting failed, so a start with nothing set
// lists them too.
function requiredForSmtp(name: "SMTP_HOST" | "SMTP_PORT") {
  return {
    check: (data: Record<string, unknown>) =>
      data.EMAIL_TRANSPORT === "ses" || data[name] !== undefined,
    params: { path: [name], message: "required with smtp", when: () => true },
  };
}
const smtpHost = requiredForSmtp("SMTP_HOST");
const smtpPort = requiredForSmtp("SMTP_PORT");

// Every setting is required: a missing one stops startup instead of
// falling back to a default (ADR 0019, decision 2).
const envSchema = z
  .object({
    HOST: z.string().min(1),
    PORT: port,
    LOG_LEVEL: z.enum([
      "fatal",
      "error",
      "warn",
      "info",
      "debug",
      "trace",
      "silent",
    ]),
    // Separate settings, so ECS can inject the password alone from the
    // RDS-managed secret (ADR 0020, decision 3).
    DATABASE_HOST: z.string().min(1),
    DATABASE_PORT: port,
    DATABASE_NAME: z.string().min(1),
    DATABASE_USER: z.string().min(1),
    DATABASE_PASSWORD: z.string().min(1),
    // TLS to the database: "verify-full" checks RDS's certificate and name
    // (on AWS from PH-12c), "none" for the local container, which has no TLS
    // (ADR 0033, decision 5).
    DATABASE_TLS: z.enum(["none", "verify-full"]),
    // The certificate authority verify-full checks against; the RDS bundle when
    // unset (ADR 0064, decision 8).
    DATABASE_CA_FILE: z.string().min(1).optional(),
    // The built SPA (ADR 0023, decision 2). A folder that does not exist yet,
    // as in pnpm dev, is not an error: the API logs a warning and serves its
    // own routes only.
    WEB_ROOT: z.string().min(1),
    // In AWS, the load balancer's subnets; "none" locally.
    TRUSTED_PROXIES: trustedProxies,
    // The commit this code was built from: the image build bakes it in, and
    // outside the image it is "unknown". /api/health and the startup log report
    // it, so a redeploy shows which version answers (PH-12d spec, decision 3).
    GIT_COMMIT: z
      .string()
      .regex(
        /^([0-9a-f]{40}|unknown)$/,
        'must be a full commit hash or "unknown"',
      ),
    // Signs the session cookies (ADR 0057). Secret: never logged.
    BETTER_AUTH_SECRET: z.string().min(32, "must be at least 32 characters"),
    APP_ORIGIN: appOrigin,
    // How the API sends email: "smtp" to Mailpit locally and in CI, "ses" on
    // AWS, where the region and credentials come from the task's environment
    // (ADR 0078, decision 8).
    EMAIL_TRANSPORT: z.enum(["smtp", "ses"]),
    EMAIL_FROM: emailFrom,
    SMTP_HOST: z.string().min(1).optional(),
    SMTP_PORT: port.optional(),
    REDIS_HOST: z.string().min(1),
    REDIS_PORT: port,
    // "verify-full" checks the server's certificate and name against Node's
    // own certificate authorities, which cover ElastiCache (PH-39 spec, 2.1).
    REDIS_TLS: z.enum(["none", "verify-full"]),
    // The AUTH token. Secret: never logged.
    REDIS_PASSWORD: z.string().min(1).optional(),
    // Keeps tests, the E2E run and the scale check apart in one Redis.
    REDIS_KEY_PREFIX: z.string().min(1),
    LIMITS: limitsSetting,
  })
  .refine(smtpHost.check, smtpHost.params)
  .refine(smtpPort.check, smtpPort.params)
  .refine((data) => data.REDIS_TLS !== "verify-full" || data.REDIS_PASSWORD, {
    path: ["REDIS_PASSWORD"],
    error: "required with verify-full",
    when: () => true,
  });

export type EmailSettings = { from: string } & (
  | { transport: "smtp"; smtpHost: string; smtpPort: number }
  | { transport: "ses" }
);

export interface DatabaseSettings {
  host: string;
  port: number;
  name: string;
  user: string;
  password: string;
  tls: "none" | "verify-full";
  // Absolute: the certificate authority verify-full checks against, from
  // DATABASE_CA_FILE; unset means the RDS bundle (ADR 0064, decision 8).
  caFile?: string;
}

export interface RedisSettings {
  host: string;
  port: number;
  tls: "none" | "verify-full";
  password?: string;
  keyPrefix: string;
}

export interface Config {
  host: string;
  port: number;
  logLevel: z.infer<typeof envSchema>["LOG_LEVEL"];
  database: DatabaseSettings;
  // Absolute: a relative WEB_ROOT is resolved against the working directory.
  webRoot: string;
  // Passed to Fastify's trustProxy; empty trusts nothing.
  trustedProxies: string[];
  // The full hash of the commit the image was built from, or "unknown".
  commit: string;
  betterAuthSecret: string;
  // Normalized: scheme, host and port only.
  appOrigin: string;
  email: EmailSettings;
  redis: RedisSettings;
  limits: Limits;
}

export function loadConfig(env: Record<string, string | undefined>): Config {
  const result = envSchema.safeParse(env);
  if (!result.success) {
    // Names and Zod's messages only, never the values: they may be secrets.
    const problems = result.error.issues.map((issue) => {
      const name = String(issue.path[0]);
      return env[name] === undefined
        ? `  ${name}: missing`
        : `  ${name}: ${issue.message}`;
    });
    throw new Error(`Invalid configuration:\n${problems.join("\n")}`);
  }
  const data = result.data;
  return {
    host: data.HOST,
    port: data.PORT,
    logLevel: data.LOG_LEVEL,
    database: {
      host: data.DATABASE_HOST,
      port: data.DATABASE_PORT,
      name: data.DATABASE_NAME,
      user: data.DATABASE_USER,
      password: data.DATABASE_PASSWORD,
      tls: data.DATABASE_TLS,
      ...(data.DATABASE_CA_FILE && { caFile: resolve(data.DATABASE_CA_FILE) }),
    },
    webRoot: resolve(data.WEB_ROOT),
    trustedProxies: data.TRUSTED_PROXIES,
    commit: data.GIT_COMMIT,
    betterAuthSecret: data.BETTER_AUTH_SECRET,
    appOrigin: data.APP_ORIGIN,
    email:
      data.EMAIL_TRANSPORT === "ses"
        ? { transport: "ses", from: data.EMAIL_FROM }
        : {
            transport: "smtp",
            from: data.EMAIL_FROM,
            // Stryker disable next-line StringLiteral,ConditionalExpression: the refinements above make both set with smtp
            smtpHost: data.SMTP_HOST ?? "",
            smtpPort: data.SMTP_PORT ?? 0,
          },
    redis: {
      host: data.REDIS_HOST,
      port: data.REDIS_PORT,
      tls: data.REDIS_TLS,
      ...(data.REDIS_PASSWORD && { password: data.REDIS_PASSWORD }),
      keyPrefix: data.REDIS_KEY_PREFIX,
    },
    limits: data.LIMITS,
  };
}
