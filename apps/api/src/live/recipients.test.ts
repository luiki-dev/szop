// What is tested: who is told of a change (recipients.ts), on a real database.
//
// Cases:
// - the owner and the people of the named lists, each once
// - the circle of a person: themselves, the people of their lists, and the
//   owners and people of the lists they are on, and nobody of other lists
// - the circle of a person without a list: only themselves
// - a read that fails leaves the change's transaction usable, is logged by its
//   code, and names nobody

import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../app.ts";
import { lists } from "../db/schema.ts";
import { testCatalog } from "../test/catalog.ts";
import { testConfig } from "../test/config.ts";
import { useTestDatabase } from "../test/database.ts";
import { testRedis } from "../test/redis.ts";
import {
  addMember,
  newVisitor,
  twoWorkspaces,
  type Guest,
  type Visitor,
} from "../test/workspaces.ts";
import { circle, readRecipients, recipients } from "./recipients.ts";

describe("who is told of a change", () => {
  const database = useTestDatabase();
  let app: FastifyInstance;
  let ada: Guest;
  let eve: Guest;
  let bob: Visitor;
  let cat: Visitor;
  let party: string;
  let trip: string;

  async function newList(owner: Guest): Promise<string> {
    const id = randomUUID();
    await database.db
      .insert(lists)
      .values({ workspaceId: owner.context.workspaceId, id, name: id });
    return id;
  }

  beforeEach(async () => {
    app = buildApp({
      config: testConfig(),
      db: database.db,
      catalog: testCatalog,
      redis: testRedis(),
    });
    [ada, eve] = await twoWorkspaces(app, database.db, testCatalog);
    bob = await newVisitor(app);
    cat = await newVisitor(app);
    party = await newList(ada);
    trip = await newList(ada);
    await addMember(database.db, ada, party, bob, "editor");
    await addMember(database.db, ada, trip, bob, "shopper");
    await addMember(database.db, ada, trip, cat, "shopper");
  });

  afterEach(async () => {
    await app.close();
  });

  const ids = (...people: Visitor[]) =>
    people.map(({ user }) => user.id).toSorted();

  it("names the owner and the people of the named lists, each once", async () => {
    const read = (...listIds: string[]) =>
      recipients(database.db, ada.context.workspaceId, listIds);

    expect((await read(party)).toSorted()).toEqual(ids(ada, bob));
    expect((await read(party, trip)).toSorted()).toEqual(ids(ada, bob, cat));
    expect(await read()).toEqual(ids(ada));
  });

  it("names a person's circle, and nobody of other lists", async () => {
    const own = await newList(eve);
    await addMember(database.db, eve, own, cat, "editor");
    const dan = await newVisitor(app);
    await addMember(database.db, eve, await newList(eve), dan, "editor");

    expect((await circle(database.db, ada.user.id)).toSorted()).toEqual(
      ids(ada, bob, cat),
    );
    expect((await circle(database.db, bob.user.id)).toSorted()).toEqual(
      ids(ada, bob, cat),
    );
    expect((await circle(database.db, cat.user.id)).toSorted()).toEqual(
      ids(ada, bob, cat, eve),
    );
  });

  it("names only a person who has no list", async () => {
    expect(await circle(database.db, eve.user.id)).toEqual(ids(eve));
  });

  it("leaves the transaction usable when a read fails", async () => {
    const warn = vi.fn();
    const id = randomUUID();

    await database.db.transaction(async (tx) => {
      const found = await readRecipients(tx, { warn }, async (inner) => {
        await inner.execute(sql`SELECT * FROM no_such_table`);
        return [ada.user.id];
      });
      expect(found).toEqual([]);
      await tx
        .insert(lists)
        .values({ workspaceId: ada.context.workspaceId, id, name: "After" });
    });

    expect(warn).toHaveBeenCalledExactlyOnceWith(
      // The code of PostgreSQL for a table that is not there.
      { err: expect.objectContaining({ code: "42P01" }) as unknown },
      "Change not announced",
    );
    const kept = await database.db.execute(
      sql`SELECT 1 FROM lists WHERE id = ${id}`,
    );
    expect(kept.rows).toHaveLength(1);
  });
});
