// What is tested: how the connection pool is set up (database.ts), without
// connecting, and what it does with a lost connection, on a real database.
//
// Cases:
// - createDatabase:
//   - uses no TLS for tls none
//   - verifies the server against the RDS bundle for tls verify-full
//   - with caFile:
//     - verifies the server against caFile when it is set
//   - stops when caFile does not exist
//   - opens at most 5 connections
//   - finds the bundle next to the API, wherever it starts from
// - a connection lost while in use:
//   - fails its transaction and not the process, and the next query works
//   - leaves the pool even when nobody releases it, and a late release is
//     harmless

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sql } from "drizzle-orm";
import { DrizzleQueryError } from "drizzle-orm/errors";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DatabaseSettings } from "../config.ts";
import { useTestDatabase } from "../test/database.ts";
import { createDatabase, rdsCaBundle, type Database } from "./database.ts";

const settings: DatabaseSettings = {
  host: "127.0.0.1",
  port: 5432,
  name: "szop",
  user: "szop",
  password: "szop",
  tls: "none",
};

// The pool's options only: it connects on the first query, and these tests
// make none. The handshake with RDS itself is checked on AWS in PH-12c
// (ADR 0033, decision 5).
describe("createDatabase", () => {
  let db: Database | undefined;

  afterEach(async () => {
    await db?.$client.end();
    db = undefined;
  });

  it("uses no TLS for tls none", () => {
    db = createDatabase({ ...settings, tls: "none" });

    expect(db.$client.options.ssl).toBeFalsy();
  });

  it("verifies the server against the RDS bundle for tls verify-full", () => {
    db = createDatabase({ ...settings, tls: "verify-full" });

    const bundle = readFileSync(rdsCaBundle, "utf8");
    expect(bundle).toMatch(/^-----BEGIN CERTIFICATE-----/);
    expect(db.$client.options.ssl).toEqual({
      ca: bundle,
      rejectUnauthorized: true,
    });
  });

  describe("with caFile", () => {
    let dir: string;
    let file: string;

    beforeEach(() => {
      dir = mkdtempSync(join(tmpdir(), "szop-ca-"));
      file = join(dir, "ca.pem");
      writeFileSync(file, "-----BEGIN CERTIFICATE-----\ntest\n");
    });

    afterEach(() => {
      rmSync(dir, { recursive: true, force: true });
    });

    it("verifies the server against caFile when it is set", () => {
      db = createDatabase({ ...settings, tls: "verify-full", caFile: file });

      expect(db.$client.options.ssl).toEqual({
        ca: "-----BEGIN CERTIFICATE-----\ntest\n",
        rejectUnauthorized: true,
      });
    });
  });

  it("stops when caFile does not exist", () => {
    expect(() =>
      createDatabase({
        ...settings,
        tls: "verify-full",
        caFile: "/nonexistent/ca.pem",
      }),
    ).toThrow(/ENOENT/);
  });

  it("opens at most 5 connections", () => {
    db = createDatabase(settings);

    expect(db.$client.options.max).toBe(5);
  });

  it("finds the bundle next to the API, wherever it starts from", () => {
    expect(rdsCaBundle).toMatch(/\/apps\/api\/certs\/rds-global-bundle\.pem$/);
  });
});

// The server ends the connection, as a restart or a failover does.
describe("a connection lost while in use", () => {
  const endItself = "SELECT pg_terminate_backend(pg_backend_pid())";
  const database = useTestDatabase();
  const unhandled = vi.fn();

  beforeEach(() => {
    unhandled.mockClear();
    process.on("uncaughtException", unhandled);
  });

  afterEach(() => {
    process.off("uncaughtException", unhandled);
  });

  it("fails its transaction and not the process, and the next query works", async () => {
    await expect(
      database.db.transaction((tx) => tx.execute(sql.raw(endItself))),
    ).rejects.toBeInstanceOf(DrizzleQueryError);

    expect(unhandled).not.toHaveBeenCalled();
    const { rows } = await database.db.execute(sql`SELECT 1 AS one`);
    expect(rows).toEqual([{ one: 1 }]);
  });

  // Drizzle never releases a connection that is lost at its `begin`; five of
  // them would leave the API without a database until a restart.
  it("leaves the pool even when nobody releases it, and a late release is harmless", async () => {
    const pool = database.db.$client;
    const client = await pool.connect();
    const others = pool.totalCount - 1;

    await expect(client.query(endItself)).rejects.toThrow();

    await vi.waitFor(() => {
      expect(pool.totalCount).toBe(others);
    });
    expect(() => {
      client.release();
    }).not.toThrow();
    expect(unhandled).not.toHaveBeenCalled();
  });
});
