// What is tested: the people of a list (people.ts) on a real database, as GET
// /api/lists/:id answers them to each person.
//
// Cases:
// - SHR-3.4: the owner first, then the others as they joined, with their
//   levels, by an account's name or the name a guest typed
// - SHR-3.4: nameless guests are numbered as they joined, and one that left
//   gives its number to the next
// - SHR-3.4: only the owner sees a guest by the contact's name; the number
//   stays the same for the others, and another owner's contact names nobody
// - SHR-3.4: no answer holds an address, nor the name Better Auth makes up
// - reads in the same number of queries for one person and for five

import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import type { ListWithItems } from "@szop/shared";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../app.ts";
import { contacts, listMembers, lists, users } from "../db/schema.ts";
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
import { peopleOf } from "./people.ts";

describe("the people of a list", () => {
  const database = useTestDatabase();
  let app: FastifyInstance;
  let ada: Guest;
  let other: Guest;
  let listId: string;

  beforeEach(async () => {
    app = buildApp({
      config: testConfig(),
      db: database.db,
      catalog: testCatalog,
      redis: testRedis(),
    });
    [ada, other] = await twoWorkspaces(app, database.db, testCatalog);
    await makeAccount(ada, "Ada");
    listId = randomUUID();
    await database.db.insert(lists).values({
      workspaceId: ada.context.workspaceId,
      id: listId,
      name: "Party",
    });
  });

  afterEach(async () => {
    await app.close();
  });

  const makeAccount = ({ user }: Visitor, name: string) =>
    database.db
      .update(users)
      .set({ name, isAnonymous: false, email: `${name}@people.example` })
      .where(eq(users.id, user.id));

  // Joined on this day of the month.
  async function join(
    role: "editor" | "shopper",
    day: number,
    more: Partial<typeof listMembers.$inferInsert> = {},
  ) {
    const visitor = await newVisitor(app);
    await addMember(database.db, ada, listId, visitor, role, {
      createdAt: new Date(Date.UTC(2026, 5, day)),
      ...more,
    });
    return visitor;
  }

  async function peopleFor(viewer: Visitor) {
    const response = await viewer.inject({
      method: "GET",
      url: `/api/lists/${listId}`,
    });
    expect(response.body).not.toContain("@");
    expect(response.body).not.toContain("Anonymous");
    return response.json<ListWithItems>().people;
  }

  // What tells the people apart on the screen.
  const named = (people: ListWithItems["people"]) =>
    people.map(({ name, guestNumber }) => name ?? guestNumber);

  it("SHR-3.4: gives the owner first, then the others as they joined", async () => {
    // Joined in another order than written.
    const guest = await join("shopper", 2, { guestName: "Kuba" });
    const editor = await join("editor", 1);
    await makeAccount(editor, "Ola");

    expect(await peopleFor(guest)).toEqual([
      {
        id: ada.user.id,
        name: "Ada",
        guestNumber: null,
        role: "owner",
        you: false,
      },
      {
        id: editor.user.id,
        name: "Ola",
        guestNumber: null,
        role: "editor",
        you: false,
      },
      {
        id: guest.user.id,
        name: "Kuba",
        guestNumber: null,
        role: "shopper",
        you: true,
      },
    ]);
    expect((await peopleFor(ada)).map((person) => person.you)).toEqual([
      true,
      false,
      false,
    ]);
  });

  it("SHR-3.4: numbers the nameless guests as they joined", async () => {
    const first = await join("shopper", 1);
    await join("shopper", 2, { guestName: "Kuba" });
    const second = await join("editor", 3);

    for (const viewer of [ada, first, second])
      expect(named(await peopleFor(viewer))).toEqual(["Ada", 1, "Kuba", 2]);

    await database.db
      .delete(listMembers)
      .where(eq(listMembers.userId, first.user.id));
    expect(named(await peopleFor(second))).toEqual(["Ada", "Kuba", 1]);
  });

  it("SHR-3.4: shows a guest by the contact's name to the owner only", async () => {
    const contact = (who: Guest, email: string, name: string) =>
      database.db.insert(contacts).values({
        workspaceId: who.context.workspaceId,
        id: randomUUID(),
        email,
        name,
      });
    await contact(ada, "mum@people.example", "Mum");
    await contact(ada, "kuba@people.example", "Little brother");
    await contact(other, "aunt@people.example", "Someone else's aunt");
    const mum = await join("shopper", 1, {
      invitedEmail: "mum@people.example",
    });
    await join("shopper", 2, {
      invitedEmail: "kuba@people.example",
      guestName: "Kuba",
    });
    await join("shopper", 3, { invitedEmail: "aunt@people.example" });

    expect(await peopleFor(ada)).toMatchObject([
      { name: "Ada" },
      { name: "Mum", guestNumber: null },
      { name: "Kuba", guestNumber: null },
      { name: null, guestNumber: 2 },
    ]);
    expect(await peopleFor(mum)).toMatchObject([
      { name: "Ada" },
      { name: null, guestNumber: 1 },
      { name: "Kuba", guestNumber: null },
      { name: null, guestNumber: 2 },
    ]);
  });

  it("reads in the same number of queries for one person and for five", async () => {
    const queries: string[] = [];
    const logged = drizzle(database.db.$client, {
      logger: { logQuery: (query) => queries.push(query) },
    });
    const count = async () => {
      queries.length = 0;
      const people = await peopleOf(logged, { ...ada.context, listId });
      return { people: people.length, queries: queries.length };
    };

    const alone = await count();
    expect(alone.people).toBe(1);
    for (const day of [1, 2, 3, 4]) await join("shopper", day);
    expect(await count()).toEqual({ people: 5, queries: alone.queries });
  });
});
