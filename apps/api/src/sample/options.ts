// Purpose: reads the options of the sample data command.
// Logic: `--user` names the account to fill. `--env` or `--db` names the
// database, never both; without them it is the one in the settings. `app` is
// the database of the local image, `prodlike` the production-like copy's,
// which has no port on this machine, so the command has to run in its
// container.
// Exports: `readOptions` (used by sample-data.ts; throws on a wrong option)
// and `usage`, the line that shows them.

import { parseArgs } from "node:util";

export const usage =
  "Usage: pnpm sample-data [--env app|prodlike | --db <database>] [--user <address>]";

export interface SampleOptions {
  address: string | undefined;
  // Unset: the one in the settings.
  database: string | undefined;
  inProdlike: boolean;
}

export function readOptions(args: string[]): SampleOptions {
  const { env, db, user } = parseArgs({
    args,
    options: {
      env: { type: "string" },
      db: { type: "string" },
      user: { type: "string" },
    },
  }).values;
  if (env !== undefined && db !== undefined) {
    throw new Error("--env and --db both name the database: give one of them.");
  }
  if (env !== undefined && env !== "app" && env !== "prodlike") {
    throw new Error(`Unknown environment: ${env}`);
  }
  return {
    address: user,
    // DATABASE_NAME of the app service in compose.yaml.
    database: env === "app" ? "szop" : db,
    inProdlike: env === "prodlike",
  };
}
