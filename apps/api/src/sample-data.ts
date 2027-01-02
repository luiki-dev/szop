// Purpose: a script that fills an account with sample data, to look at and to
// test by hand.
// Logic: only wiring: reads the options and the settings and calls
// sample/fill.ts, or runs itself again in the production-like copy's
// container. A refusal or a failure is printed and exits with 1. Success names
// the database: each worktree and each environment has its own.
// Exports: nothing; it is run as a script.

// Stryker disable all: entry point, checked by hand (testing.md, Rules): it only wires the filling, which sample/fill.test.ts tests
import { spawnSync } from "node:child_process";
import { loadSeed } from "./catalog/seed.ts";
import { loadConfig, type Config } from "./config.ts";
import { createDatabase } from "./db/database.ts";
import { runSample, sampleAccount, SampleRefused } from "./sample/fill.ts";
import { readOptions, type SampleOptions } from "./sample/options.ts";

const usage =
  "Usage: pnpm sample-data [--env app|prodlike | --db <database>] [--user <address>]";

// Locally `pnpm sample-data`. Without --user it makes a local account. Reads
// process.env like server.ts (ADR 0019, decision 10).
let options: SampleOptions;
try {
  options = readOptions(process.argv.slice(2));
} catch (error) {
  console.error(`${(error as Error).message}\n${usage}`);
  process.exit(1);
}
const { address, database, inProdlike } = options;

if (inProdlike) {
  const inContainer = ["exec", "-T", "app-prodlike", "node"];
  const user = address === undefined ? [] : [`--user=${address}`];
  const { status, error } = spawnSync(
    "docker",
    ["compose", ...inContainer, "src/sample-data.ts", ...user],
    { stdio: "inherit" },
  );
  if (error) console.error(error.message);
  process.exit(status ?? 1);
}

let config: Config;
try {
  config = loadConfig({
    ...process.env,
    ...(database !== undefined && { DATABASE_NAME: database }),
  });
} catch (error) {
  console.error((error as Error).message);
  process.exit(1);
}

const db = createDatabase(config.database);
try {
  const passwordSet = await runSample(db, loadSeed(), {
    address,
    databaseHost: config.database.host,
  });
  const written = `Sample data written to the database ${config.database.name}`;
  // A given address is not printed: whoever runs this typed it.
  console.log(
    address !== undefined
      ? `${written}.`
      : passwordSet
        ? `${written}. Log in with ${sampleAccount.email} and the password ${sampleAccount.password}`
        : `${written}, into ${sampleAccount.email}, which was there already: its password was left as it is.`,
  );
} catch (error) {
  // A query's own message holds its values; the database's does not.
  const { message, cause } = error as Error;
  console.error(
    error instanceof SampleRefused
      ? message
      : `Sample data not written: ${(cause as Error | undefined)?.message ?? message}`,
  );
  process.exitCode = 1;
} finally {
  await db.$client.end();
}
