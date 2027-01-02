// Purpose: a script that fills an account with sample data, to look at and to
// test by hand.
// Logic: only wiring: reads the settings and calls sample/fill.ts. A refusal
// or a failure prints one line and exits with 1. Success names the database:
// each worktree and each environment has its own.
// Exports: nothing; it is run as a script.

// Stryker disable all: entry point, checked by hand (testing.md, Rules): it only wires the filling, which sample/fill.test.ts tests
import { loadSeed } from "./catalog/seed.ts";
import { loadConfig, type Config } from "./config.ts";
import { createDatabase } from "./db/database.ts";
import { runSample, sampleAccount, SampleRefused } from "./sample/fill.ts";

// `node src/sample-data.ts [address]`, locally `pnpm sample-data`. Without an
// address it makes a local account. Reads process.env like server.ts (ADR
// 0019, decision 10).
const [address, ...rest] = process.argv.slice(2);
if (rest.length > 0) {
  console.error("Usage: node src/sample-data.ts [address]");
  process.exit(1);
}

let config: Config;
try {
  config = loadConfig(process.env);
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
