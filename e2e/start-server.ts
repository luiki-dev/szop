// Purpose: starts the built app for the end-to-end tests.
// Logic: checks that the build, the settings, PostgreSQL and Redis are there,
// recreates the test database and starts the API with limits fit for the tests.
// Exports: nothing; playwright.config.ts runs it as a script.

import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { createConnection } from "node:net";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";
import pg from "pg";
import type { Limits } from "../apps/api/src/limits/limits.ts";

// Run by Playwright's webServer (playwright.config.ts): resets the E2E
// database, then starts the API on the built SPA (ADR 0026, decision 6).
// Each problem stops it with a message saying what to do.

const apiDir = new URL("../apps/api/", import.meta.url);
const webDist = new URL("../apps/web/dist/", import.meta.url);
// Fixed, never input, so it is safe to put into the statements below.
const database = "szop_e2e";

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

// Without the build, the API would start and answer 404 on every page.
if (!existsSync(new URL("index.html", webDist))) {
  fail(
    "apps/web/dist is missing: run `pnpm build` first (`pnpm test:e2e` does it for you)",
  );
}

const port = process.env.E2E_PORT;
if (!port) fail("E2E_PORT is not set: run the suite with `pnpm test:e2e`");

// The API's own settings, read the way its test helper reads them.
let fileEnv: NodeJS.Dict<string>;
try {
  fileEnv = parseEnv(readFileSync(new URL(".env", apiDir), "utf8"));
} catch {
  fail("apps/api/.env is missing: copy apps/api/.env.example to apps/api/.env");
}

// Reset once per run (ADR 0007, decision 15), through the maintenance
// database, never the development one. FORCE closes connections a crashed run
// left. Nothing is dropped afterwards, so a failed run's data can be read.
const admin = new pg.Client({
  host: fileEnv.DATABASE_HOST,
  port: Number(fileEnv.DATABASE_PORT),
  database: "postgres",
  user: fileEnv.DATABASE_USER,
  password: fileEnv.DATABASE_PASSWORD,
  connectionTimeoutMillis: 2000,
});
// Without Redis the API starts but /api/health answers 503 [Service
// Unavailable], and Playwright's wait for it times out without saying why.
// A TCP connect is enough here; the API itself speaks the protocol.
const redisHost = String(fileEnv.REDIS_HOST);
const redisPort = Number(fileEnv.REDIS_PORT);
await new Promise<void>((resolve) => {
  const socket = createConnection({ host: redisHost, port: redisPort });
  socket.setTimeout(2000);
  const refuse = (reason: string) => {
    socket.destroy();
    fail(
      `Cannot reach Redis at ${redisHost}:${String(redisPort)} (${reason}). Start it with \`docker compose up -d\`.`,
    );
  };
  socket.once("connect", () => {
    socket.destroy();
    resolve();
  });
  socket.once("timeout", () => refuse("timeout"));
  socket.once("error", (error: NodeJS.ErrnoException) =>
    refuse(error.code ?? error.message),
  );
});

try {
  await admin.connect();
} catch (error) {
  const reason = (error as { code?: string }).code ?? (error as Error).message;
  fail(
    `Cannot reach PostgreSQL at ${String(fileEnv.DATABASE_HOST)}:${String(fileEnv.DATABASE_PORT)} (${reason}). Start it with \`docker compose up -d\`.`,
  );
}
try {
  await admin.query(`DROP DATABASE IF EXISTS ${database} WITH (FORCE)`);
  await admin.query(`CREATE DATABASE ${database}`);
} finally {
  await admin.end();
}

// Every limit, set here so the suite never depends on the API's defaults
// (OP-046): the rate limits out of the journeys' way (all but one), and few
// enough items a list for a journey to fill one.
const tries = 10_000;
const limits: Limits = {
  guestsPerIp: { max: tries, seconds: 3600 },
  registrationsPerIp: { max: tries, seconds: 3600 },
  registrationsPerEmail: { max: tries, seconds: 3600 },
  resendsPerIp: { max: tries, seconds: 3600 },
  resendsPerEmail: { max: tries, seconds: 3600 },
  loginsPerIp: { max: tries, seconds: 900 },
  // The API's own number: a journey reaches it, and it counts by the email,
  // which every test has its own of (LIM-4.12).
  passwordFailuresPerEmail: { max: 10, seconds: 900 },
  requests: { max: tries, seconds: 60 },
  emails: { max: tries, seconds: 86_400 },
  lists: 200,
  itemsPerList: 50,
  products: 2000,
  categories: 300,
  units: 50,
  templates: 50,
  categoryOrders: 20,
  invitationsPerAccount: { max: tries, seconds: 86_400 },
  invitationEmails: { max: tries, seconds: 86_400 },
  peoplePerList: 20,
  contacts: 200,
};

// The order of the spread is the rule: the shell's variables, then the API's
// .env, then the E2E settings over both. The API migrates the empty database
// before it listens, so Playwright's wait for /api/health covers that too.
const overrides = {
  DATABASE_NAME: database,
  HOST: "127.0.0.1",
  PORT: port,
  LOG_LEVEL: "warn",
  // The tests send X-Forwarded-For (support/test.ts): each is its own address
  // for the rate limits counted per address.
  TRUSTED_PROXIES: "127.0.0.1",
  // Unique to the run, so its counters never meet the tests' or a previous
  // run's.
  REDIS_KEY_PREFIX: `szop-e2e-${randomUUID()}:`,
  LIMITS: JSON.stringify(limits),
  WEB_ROOT: fileURLToPath(webDist),
  APP_ORIGIN: `http://127.0.0.1:${port}`,
};
const api = spawn(process.execPath, ["src/server.ts"], {
  cwd: apiDir,
  env: { ...process.env, ...fileEnv, ...overrides },
  stdio: "inherit",
});

// Playwright stops its server by signalling the whole process group, so the
// API gets the signal itself. Caught here only so this script outlives the
// API; never passed on, which would give the API a second signal after its
// process.once handler is used up and kill it mid-shutdown.
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    // Nothing to do: the API's exit, below, ends this script.
  });
}
api.on("exit", (code) => {
  process.exit(code ?? 1);
});
