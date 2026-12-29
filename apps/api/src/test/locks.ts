// Purpose: test helper: makes requests overlap for sure.
// Logic: a test holds a row in a transaction of its own, starts the requests,
// and waits here until PostgreSQL shows them waiting for a lock.
// Exports: `untilWaiting`, used by the tests of joining, of the move of a
// guest's lists and of the sharing routes.

import { sql } from "drizzle-orm";
import type { Database } from "../db/database.ts";

// Resolves once `count` queries of this database wait for a lock. It gives up
// after 5 seconds, so that a transaction that holds the row ends.
export async function untilWaiting(db: Database, count: number): Promise<void> {
  const end = Date.now() + 5000;
  for (;;) {
    const { rows } = await db.execute(
      sql`SELECT 1 FROM pg_stat_activity
          WHERE wait_event_type = 'Lock' AND datname = current_database()`,
    );
    if (rows.length >= count) return;
    if (Date.now() > end) {
      throw new Error(
        `${String(rows.length)} of ${String(count)} queries wait for a lock`,
      );
    }
    await new Promise((next) => setTimeout(next, 10));
  }
}
