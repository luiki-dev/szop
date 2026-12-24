// Purpose: opens the connection to PostgreSQL.
// Logic: creates a small connection pool with a connect timeout and, when
// asked, TLS that verifies the server's certificate, and puts Drizzle on top of
// it. A lost connection leaves the pool and fails its query, not the process.
// Exports:
// - `createDatabase`: used by server.ts, the scripts and the test setup
// - `Database`: the type that the routes, hooks and startup code take (the
//   repositories take `Executor`: this or a transaction)
// - `rdsCaBundle`: the path of the AWS certificate bundle, for its test

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import pg from "pg";
import type { DatabaseSettings } from "../config.ts";

// Drizzle over a node-postgres pool; the pool itself is `db.$client`.
export type Database = NodePgDatabase & { $client: pg.Pool };

// Amazon's certificate authorities for RDS, every region, from
// apps/api/certs/, wherever the process was started from.
export const rdsCaBundle = fileURLToPath(
  new URL("../../certs/rds-global-bundle.pem", import.meta.url),
);

// Hands a connection lost while in use back to the pool, as broken. Its user
// sees the query fail, and may release it again or, as Drizzle does when it is
// lost at `begin`, never: its place would stay taken until a restart.
function giveBack(this: pg.PoolClient, error: Error): void {
  this.release(error);
  this.release = () => {};
}

// Opens no connection: the pool connects on the first query. Whoever creates
// the database closes it with `db.$client.end()` (ADR 0020, decision 12).
export function createDatabase(settings: DatabaseSettings): Database {
  const pool = new pg.Pool({
    host: settings.host,
    port: settings.port,
    database: settings.name,
    user: settings.user,
    password: settings.password,
    // node-postgres opens up to 10 by default. The budget: every task doubled
    // by a deploy, times 5, stays under about 80% of the database's
    // max_connections; the migration lock's connection is one of the 5
    // (ADR 0036, decision 11; ADR 0040).
    max: 5,
    // Fail fast when the database is unreachable, including in the health
    // check, instead of waiting for the operating system's timeout.
    connectionTimeoutMillis: 2000,
    // verify-full: the server's certificate must chain to caFile, or the RDS
    // bundle when it is unset, and name the host (ADR 0033, decision 5;
    // ADR 0064, decision 8). Read here, so a missing file stops startup
    // instead of the first query.
    ssl:
      settings.tls === "verify-full"
        ? {
            ca: readFileSync(settings.caFile ?? rdsCaBundle, "utf8"),
            rejectUnauthorized: true,
          }
        : false,
  });
  // An idle connection that drops (the server restarted or stopped) makes the
  // pool emit "error"; without a listener, Node would crash the process. The
  // pool discards that connection and opens a new one on the next query.
  pool.on("error", () => {});
  // The pool listens to a connection only while it is idle.
  pool.on("acquire", (client) => client.on("error", giveBack));
  pool.on("release", (_error, client) => client.off("error", giveBack));
  return drizzle({ client: pool });
}
