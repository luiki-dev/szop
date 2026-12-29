// Purpose: deletes what nobody can reach any more: guests without a session,
// accounts never confirmed, ended sessions, and expired links of emails and of
// shared lists.
// Logic: one transaction under an advisory lock, so of several tasks one
// cleans; what hangs on a user goes by the foreign keys. A timer runs it at
// the start and every hour, and a failed run waits for the next hour.
// Exports: `cleanUp` (one run), `Cleaned` (its counts), `cleanupLockKey` (the
// number of the lock) and `startCleanup` (the schedule, used by server.ts).

import { and, eq, lt, notExists, or, sql } from "drizzle-orm";
import type { FastifyBaseLogger } from "fastify";
import type { Database } from "../db/database.ts";
import { listLinks, sessions, users, verifications } from "../db/schema.ts";
import { failureOf } from "../security/log.ts";

const hour = 60 * 60 * 1000;
const day = 24 * hour;

// "Szop" in ASCII, then 2, beside the migrations' 1 (migration-lock.ts).
export const cleanupLockKey = 0x537a6f7000000002n;

// How many rows one run deleted.
export interface Cleaned {
  guests: number;
  accounts: number;
  sessions: number;
  links: number;
  shareLinks: number;
}

// Deletes what ended before `now`; null when another task is cleaning (ADR
// 0036, decision 9). The conditions are in the DELETEs, not in a list of IDs
// read before, so PostgreSQL checks a row again when it had to wait for it: an
// account confirmed at that moment stays.
export function cleanUp(db: Database, now: Date): Promise<Cleaned | null> {
  const ago = (days: number) => new Date(now.getTime() - days * day);
  return db.transaction(async (tx) => {
    const { rows } = await tx.execute<{ locked: boolean }>(
      sql`SELECT pg_try_advisory_xact_lock(${cleanupLockKey.toString()}) AS locked`,
    );
    // Stryker disable next-line OptionalChaining: a SELECT without FROM always answers one row
    if (!rows[0]?.locked) return null;

    // An invitation whose letter is on its way counts as expired until the
    // letter is out, hence the hour. Before the people, as the locks of
    // sharing go: links, then members.
    const shareLinks = await tx
      .delete(listLinks)
      .where(
        and(
          lt(listLinks.expiresAt, now),
          lt(listLinks.updatedAt, new Date(now.getTime() - hour)),
        ),
      );
    // Before the guests, whose DELETE then finds valid sessions only. This one
    // waits for a session being renewed at that moment, and leaves it.
    const ended = await tx.delete(sessions).where(lt(sessions.expiresAt, now));
    // A login replaces the guest's cookie, so an account's session that
    // remembers the guest keeps the lists for the import question. The day
    // covers a guest whose row is written a moment before the session.
    const guests = await tx.delete(users).where(
      and(
        eq(users.isAnonymous, true),
        lt(users.createdAt, ago(1)),
        notExists(
          tx
            .select()
            .from(sessions)
            .where(
              or(
                eq(sessions.userId, users.id),
                eq(sessions.guestUserId, users.id),
              ),
            ),
        ),
      ),
    );
    // Every guest has an unconfirmed email too, hence the first condition.
    const accounts = await tx
      .delete(users)
      .where(
        and(
          eq(users.isAnonymous, false),
          eq(users.emailVerified, false),
          lt(users.createdAt, ago(7)),
        ),
      );
    const links = await tx
      .delete(verifications)
      .where(lt(verifications.expiresAt, now));
    return {
      guests: guests.rowCount ?? 0,
      accounts: accounts.rowCount ?? 0,
      sessions: ended.rowCount ?? 0,
      links: links.rowCount ?? 0,
      shareLinks: shareLinks.rowCount ?? 0,
    };
  });
}

// Cleans now and then every hour, never twice at once. The returned function
// ends the schedule and waits for a run in progress, which needs the pool.
export function startCleanup(options: {
  db: Database;
  log: Pick<FastifyBaseLogger, "info" | "warn">;
  now?: () => Date;
}): () => Promise<void> {
  const { db, log, now = () => new Date() } = options;
  let running: Promise<void> | undefined;

  async function clean(): Promise<void> {
    try {
      const cleaned = await cleanUp(db, now());
      if (cleaned) log.info(cleaned, "cleanup done");
    } catch (error) {
      log.warn(failureOf(error), "cleanup failed");
    }
  }
  const run = () => {
    running ??= clean().finally(() => {
      running = undefined;
    });
  };

  run();
  const timer = setInterval(run, hour);
  return async () => {
    clearInterval(timer);
    await running;
  };
}
