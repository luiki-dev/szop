// Purpose: test helper: a real PostgreSQL database for a test file.
// Logic: names one database per checkout, test worker and Stryker process,
// connects to it and empties its tables before each test.
// Exports:
// - `useTestDatabase`: what a test file calls
// - `testDatabaseSettings`, `testDatabaseName`: for the setup code that creates
//   the databases
// - `truncateAllTables`: the emptying, for its own test
// - `refuseNames`: makes the name's index refuse every insert, for one test

import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, onTestFinished } from "vitest";
import { loadConfig, type DatabaseSettings } from "../config.ts";
import { createDatabase, type Database } from "../db/database.ts";

const envFile = new URL("../../.env", import.meta.url);

// The server in apps/api/.env, the same one the API uses, with another
// database name: tests never touch the development database (ADR 0020,
// decision 10).
export function testDatabaseSettings(name: string): DatabaseSettings {
  return { ...ownDatabase(), name };
}

// The development database's settings.
function ownDatabase(): DatabaseSettings {
  let content: string;
  try {
    content = readFileSync(envFile, "utf8");
  } catch {
    throw new Error(
      "apps/api/.env is missing: copy apps/api/.env.example (see docs/development/setup.md)",
    );
  }
  return loadConfig(parseEnv(content)).database;
}

// The name of a test database, or of a test's role: `<database>_test_<suffix>`,
// with the suffix a worker number or "template". It starts with the development
// database's name, which each worktree has its own of, so two worktrees test at
// once in one PostgreSQL. Stryker runs several processes at once, each running
// the whole suite, so each gets its own names (`<database>_test_s<n>_<suffix>`)
// and none drops another's databases. The names go into DROP DATABASE unquoted,
// hence the checks; 40 characters leave room for the suffix in PostgreSQL's 63.
export function testDatabaseName(
  suffix: string,
  database = ownDatabase().name,
): string {
  if (!/^[a-z][a-z0-9_]{0,39}$/.test(database)) {
    throw new Error(
      `DATABASE_NAME must be a plain name of at most 40 characters, got "${database}"`,
    );
  }
  const stryker = process.env.STRYKER_MUTATOR_WORKER;
  if (stryker === undefined) return `${database}_test_${suffix}`;
  if (!/^\d+$/.test(stryker)) {
    throw new Error(`STRYKER_MUTATOR_WORKER must be digits, got "${stryker}"`);
  }
  return `${database}_test_s${stryker}_${suffix}`;
}

// Empties every table of the app's schema in one round trip, reading the
// list each time so it never goes stale. Drizzle's own table lives in the
// drizzle schema and is left alone (ADR 0020; ADR 0007, decision 13).
export async function truncateAllTables(db: Database): Promise<void> {
  await db.execute(sql`
    DO $$
    DECLARE tables text;
    BEGIN
      SELECT string_agg(format('%I.%I', schemaname, tablename), ', ')
        INTO tables FROM pg_tables WHERE schemaname = 'public';
      IF tables IS NOT NULL THEN
        EXECUTE 'TRUNCATE ' || tables || ' RESTART IDENTITY CASCADE';
      END IF;
    END $$
  `);
}

// Gives a test file this worker's database, emptied before each test.
// Call it at the top of the file; use `database.db` inside the tests.
export function useTestDatabase(): { readonly db: Database } {
  let db: Database | undefined;
  beforeAll(() => {
    // The copy global-setup.ts made for this worker, numbered from 1.
    const worker = process.env.VITEST_POOL_ID;
    if (!worker) throw new Error("useTestDatabase runs only under Vitest");
    db = createDatabase(testDatabaseSettings(testDatabaseName(worker)));
  });
  // Before, not after: a test starts clean even if the previous one crashed.
  beforeEach(async () => {
    await truncateAllTables(database.db);
  });
  afterAll(async () => {
    await db?.$client.end();
  });
  const database = {
    get db(): Database {
      if (!db) throw new Error("useTestDatabase: the database is not open yet");
      return db;
    },
  };
  return database;
}

// Until the test ends, an insert into the table fails as it does when another
// insert of the same row lands inside it: on the name's index, not on the key.
// By chance that takes hundreds of inserts at once.
export async function refuseNames(
  db: Database,
  table: "products" | "templates",
): Promise<void> {
  onTestFinished(async () => {
    await db.execute(sql.raw(`DROP FUNCTION refuse_names CASCADE`));
  });
  await db.execute(
    sql.raw(`
      CREATE FUNCTION refuse_names() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        RAISE unique_violation USING CONSTRAINT = '${table}_workspace_id_name_key';
      END $$;
      CREATE TRIGGER refuse_names BEFORE INSERT ON ${table}
        FOR EACH ROW EXECUTE FUNCTION refuse_names();
    `),
  );
}
