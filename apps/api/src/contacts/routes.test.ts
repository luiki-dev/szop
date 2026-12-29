// What is tested: the contacts' routes (routes.ts) against PostgreSQL: saving,
// changing and deleting a contact, and what an answer says about a person.
//
// Cases:
// - CON-1.1: a contact is created with and without a name
// - CON-1.1: the same address in other letters is 409 contact_exists, for a
//   new contact and a changed one
// - CON-1.1: a repeated ID answers the stored contact
// - a change takes the fields sent, and needs at least one
// - CON-1.1: a guest is told that sharing needs an account; without a session
//   it is 401
// - CON-1.1: an account without a workspace has no contacts, and its first one
//   makes the workspace
// - LIM-1.10: the 201st contact is 409 quota_exceeded
// - CON-1.3: a contact's lists are mine that the person is on, never
//   another's, and the account's name shows only then
// - CON-1.3: a guest matched by the invited address gives lists and no name
// - CON-1.3: of two people who meet one contact, the one whose address it is
//   gives the name, and a list of both shows once, at the higher level
// - SHR-1.3: a contact answers alike with and without an account
// - the order is invited last first; neither a letter not sent nor a person
//   invited elsewhere counts
// - CON-1.4: deleting takes no access away, and the same ID brings it back
// - another user's contact is 404 for a change and a deletion
// - isAddressTaken: only the address's own constraint, also when wrapped

import { randomUUID } from "node:crypto";
import { contactSchema, contactsResponseSchema } from "@szop/shared";
import { eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../app.ts";
import {
  contacts,
  listLinks,
  listMembers,
  lists,
  users,
  workspaces,
} from "../db/schema.ts";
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
import { isAddressTaken } from "./repository.ts";

describe("the contacts' routes", () => {
  const database = useTestDatabase();
  let app: FastifyInstance;
  let owner: Guest;
  let other: Guest;

  beforeEach(async () => {
    app = buildApp({
      config: testConfig(),
      db: database.db,
      catalog: testCatalog,
      redis: testRedis(),
    });
    [owner, other] = await twoWorkspaces(app, database.db, testCatalog);
    await account(owner, "owner@example.com", "Ola");
    await account(other, "other@example.com", "Ela");
  });

  afterEach(async () => {
    await app.close();
  });

  // A guest turned into an account with an address.
  async function account({ user }: Visitor, email: string, name: string) {
    await database.db
      .update(users)
      .set({ isAnonymous: false, email, name })
      .where(eq(users.id, user.id));
  }

  async function ownList(of: Guest, name: string, archived = false) {
    const id = randomUUID();
    await database.db.insert(lists).values({
      workspaceId: of.context.workspaceId,
      id,
      name,
      archivedAt: archived ? new Date() : null,
    });
    return id;
  }

  const create = (
    email: string,
    name: string | null = null,
    id: string = randomUUID(),
    who: Visitor = owner,
  ) =>
    who.inject({
      method: "POST",
      url: "/api/contacts",
      payload: { id, email, name },
    });
  const change = (id: string, payload: object, who: Visitor = owner) =>
    who.inject({ method: "PATCH", url: `/api/contacts/${id}`, payload });
  const remove = (id: string, who: Visitor = owner) =>
    who.inject({ method: "DELETE", url: `/api/contacts/${id}`, payload: {} });
  const read = async (who: Visitor = owner) => {
    const response = await who.inject({ method: "GET", url: "/api/contacts" });
    expect(response.statusCode, response.body).toBe(200);
    return contactsResponseSchema.parse(response.json()).contacts;
  };
  const made = async (email: string, name: string | null = null) => {
    const response = await create(email, name);
    expect(response.statusCode, response.body).toBe(201);
    return contactSchema.parse(response.json());
  };
  const code = (response: { json(): unknown }) =>
    (response.json() as { error: { code: string } }).error.code;

  it("CON-1.1: a contact is created with and without a name", async () => {
    const kuba = await made("Kuba@Example.com", " Kuba ");
    expect(kuba).toEqual({
      id: kuba.id,
      email: "kuba@example.com",
      name: "Kuba",
      accountName: null,
      lists: [],
    });
    const ola = await made("ola@example.com", "");
    expect(ola.name).toBeNull();
    expect(await read()).toEqual([ola, kuba]);
  });

  it("CON-1.1: the same address in other letters is 409 contact_exists, for a new contact and a changed one", async () => {
    await made("kuba@example.com");
    const ola = await made("ola@example.com");

    const again = await create("KUBA@example.com");
    expect(again.statusCode).toBe(409);
    expect(code(again)).toBe("contact_exists");

    const changed = await change(ola.id, { email: "Kuba@Example.com" });
    expect(changed.statusCode).toBe(409);
    expect(code(changed)).toBe("contact_exists");
    expect(await read()).toHaveLength(2);
  });

  it("CON-1.1: a repeated ID answers the stored contact", async () => {
    const kuba = await made("kuba@example.com", "Kuba");
    const again = await create("new@example.com", null, kuba.id.toUpperCase());
    expect(again.statusCode).toBe(200);
    expect(again.json()).toEqual(kuba);
    expect(await read()).toEqual([kuba]);
  });

  it("a change takes the fields sent, and needs at least one", async () => {
    const kuba = await made("kuba@example.com", "Kuba");
    const moved = await change(kuba.id.toUpperCase(), {
      email: "Jakub@example.com",
    });
    expect(moved.statusCode, moved.body).toBe(200);
    expect(moved.json()).toEqual({ ...kuba, email: "jakub@example.com" });
    const renamed = await change(kuba.id, { name: "" });
    expect(renamed.json()).toEqual({
      ...kuba,
      email: "jakub@example.com",
      name: null,
    });
    expect((await change(kuba.id, {})).statusCode).toBe(400);
  });

  it("CON-1.1: a guest is told that sharing needs an account; without a session it is 401", async () => {
    const guest = await newVisitor(app);
    const responses = [
      await guest.inject({ method: "GET", url: "/api/contacts" }),
      await create("kuba@example.com", null, randomUUID(), guest),
      await change("x", { name: "K" }, guest),
      await remove("x", guest),
    ];
    for (const response of responses) {
      expect(response.statusCode).toBe(403);
      expect(code(response)).toBe("account_required");
    }
    const nobody = await app.inject({ method: "GET", url: "/api/contacts" });
    expect(nobody.statusCode).toBe(401);
  });

  it("CON-1.1: an account without a workspace has no contacts, and its first one makes the workspace", async () => {
    const fresh = await newVisitor(app);
    await account(fresh, "fresh@example.com", "Iza");
    const own = () =>
      database.db
        .select()
        .from(workspaces)
        .where(eq(workspaces.userId, fresh.user.id));

    expect(await read(fresh)).toEqual([]);
    expect((await change(randomUUID(), { name: "K" }, fresh)).statusCode).toBe(
      404,
    );
    expect((await remove(randomUUID(), fresh)).statusCode).toBe(404);
    expect(await own()).toHaveLength(0);

    const response = await create(
      "kuba@example.com",
      null,
      randomUUID(),
      fresh,
    );
    expect(response.statusCode, response.body).toBe(201);
    expect(await own()).toHaveLength(1);
    expect(await read(fresh)).toHaveLength(1);
  });

  it("LIM-1.10: the 201st contact is 409 quota_exceeded", async () => {
    await database.db.insert(contacts).values(
      Array.from({ length: 199 }, (_, i) => ({
        workspaceId: owner.context.workspaceId,
        id: randomUUID(),
        email: `p${i.toString()}@example.com`,
      })),
    );
    await made("p200@example.com");

    const response = await create("p201@example.com");
    expect(response.statusCode).toBe(409);
    expect(code(response)).toBe("quota_exceeded");
    expect(await read()).toHaveLength(200);
  });

  it("CON-1.3: a contact's lists are mine that the person is on, never another's, and the account's name shows only then", async () => {
    const kuba = await newVisitor(app);
    await account(kuba, "kuba@example.com", "Jakub");
    await made("kuba@example.com", "Kuba");
    await made("work@example.com", "Kuba z pracy");
    const theirs = await ownList(other, "Theirs");
    await addMember(database.db, other, theirs, kuba, "editor");
    const answers = async () =>
      (await read()).map(({ name, accountName, lists }) => ({
        name,
        accountName,
        lists: lists.map((list) => [list.name, list.role]),
      }));
    const nothing = [
      { name: "Kuba z pracy", accountName: null, lists: [] },
      { name: "Kuba", accountName: null, lists: [] },
    ];
    expect(await answers()).toEqual(nothing);

    const trip = await ownList(owner, "Trip");
    const party = await ownList(owner, "Party", true);
    await addMember(database.db, owner, trip, kuba, "shopper");
    // Joined by the invitation to another address.
    await addMember(database.db, owner, party, kuba, "editor", {
      invitedEmail: "work@example.com",
    });
    expect(await answers()).toEqual(
      expect.arrayContaining([
        {
          name: "Kuba",
          accountName: "Jakub",
          lists: [
            ["Party", "editor"],
            ["Trip", "shopper"],
          ],
        },
        {
          name: "Kuba z pracy",
          accountName: "Jakub",
          lists: [["Party", "editor"]],
        },
      ]),
    );

    await database.db
      .delete(listMembers)
      .where(eq(listMembers.workspaceId, owner.context.workspaceId));
    expect(await answers()).toEqual(expect.arrayContaining(nothing));
  });

  it("CON-1.3: a guest matched by the invited address gives lists and no name", async () => {
    const guest = await newVisitor(app);
    await made("kuba@example.com");
    const trip = await ownList(owner, "Trip");
    await addMember(database.db, owner, trip, guest, "editor", {
      invitedEmail: "kuba@example.com",
      guestName: "Kubuś",
    });
    expect((await read())[0]).toMatchObject({
      name: null,
      accountName: null,
      lists: [{ id: trip, name: "Trip", role: "editor" }],
    });
  });

  it("CON-1.3: of two people who meet one contact, the one whose address it is gives the name, and a list of both shows once, at the higher level", async () => {
    const kuba = await newVisitor(app);
    await account(kuba, "kuba@example.com", "Jakub");
    const iza = await newVisitor(app);
    await account(iza, "iza@example.com", "Iza");
    await made("kuba@example.com");
    const both = await ownList(owner, "Both");
    const second = await ownList(owner, "Second");
    const at = (n: number) => ({ createdAt: new Date(Date.UTC(2026, 0, n)) });
    const invited = { invitedEmail: "kuba@example.com" };
    // Iza joined first, by the invitation sent to Kuba.
    await addMember(database.db, owner, both, iza, "editor", {
      ...invited,
      ...at(1),
    });
    await addMember(database.db, owner, both, kuba, "shopper", at(2));
    await addMember(database.db, owner, second, kuba, "shopper", at(3));
    await addMember(database.db, owner, second, iza, "editor", {
      ...invited,
      ...at(4),
    });

    expect((await read())[0]).toMatchObject({
      accountName: "Jakub",
      lists: [
        { name: "Both", role: "editor" },
        { name: "Second", role: "editor" },
      ],
    });
  });

  it("SHR-1.3: a contact answers alike with and without an account", async () => {
    await made("other@example.com");
    await made("nobody@example.com");
    const answers = (await read()).map(({ name, accountName, lists }) => ({
      name,
      accountName,
      lists,
    }));
    expect(answers).toEqual([
      { name: null, accountName: null, lists: [] },
      { name: null, accountName: null, lists: [] },
    ]);
  });

  it("the order is invited last first; neither a letter not sent nor a person invited elsewhere counts", async () => {
    const day = (n: number) => new Date(Date.UTC(2026, 0, n));
    for (const [n, name] of ["a", "b", "c"].entries()) {
      await database.db.insert(contacts).values({
        workspaceId: owner.context.workspaceId,
        // Of two invited at one moment the higher ID comes first: a, b, c.
        id: `0197a3c2-0000-7000-8000-00000000000${String(9 - n)}`,
        email: `${name}@example.com`,
        createdAt: day(n + 1),
      });
    }
    const order = async () =>
      (await read()).map((contact) => contact.email[0]).join("");
    expect(await order()).toBe("cba");

    const trip = await ownList(owner, "Trip");
    const invitation = {
      workspaceId: owner.context.workspaceId,
      listId: trip,
      role: "editor" as const,
    };
    await database.db.insert(listLinks).values([
      {
        ...invitation,
        email: "a@example.com",
        updatedAt: day(5),
        expiresAt: new Date(Date.now() + 86_400_000),
      },
      // Sent before a's; the change is a resend whose letter did not go out.
      {
        ...invitation,
        email: "c@example.com",
        updatedAt: new Date(),
        expiresAt: new Date(Date.now() + 3_600_000),
      },
      // Not open: it doesn't count.
      {
        ...invitation,
        email: "b@example.com",
        updatedAt: day(6),
        expiresAt: day(6),
      },
    ]);
    expect(await order()).toBe("acb");

    await addMember(database.db, owner, trip, other, "editor");
    expect(await order()).toBe("acb");

    const guest = await newVisitor(app);
    await addMember(database.db, owner, trip, guest, "editor", {
      invitedEmail: "b@example.com",
      createdAt: new Date(),
    });
    expect(await order()).toBe("bac");
  });

  it("CON-1.4: deleting takes no access away, and the same ID brings it back", async () => {
    const guest = await newVisitor(app);
    const trip = await ownList(owner, "Trip");
    await addMember(database.db, owner, trip, guest, "editor", {
      invitedEmail: "kuba@example.com",
    });
    const kuba = await made("kuba@example.com", "Kuba");

    expect((await remove(kuba.id)).statusCode).toBe(204);
    expect(await read()).toEqual([]);
    expect(await database.db.select().from(listMembers)).toHaveLength(1);
    expect((await remove(kuba.id)).statusCode).toBe(404);

    const undone = await create(kuba.email, kuba.name, kuba.id);
    expect(undone.statusCode).toBe(201);
    expect(await read()).toEqual([kuba]);
  });

  it("another user's contact is 404 for a change and a deletion", async () => {
    const kuba = await made("kuba@example.com", "Kuba");

    for (const response of [
      await change(kuba.id, { name: "Mine" }, other),
      await remove(kuba.id, other),
      await change("not-an-id", { name: "x" }),
      await remove("not-an-id"),
    ]) {
      expect(response.statusCode).toBe(404);
      expect(code(response)).toBe("not_found");
    }
    expect(await read()).toEqual([kuba]);
    expect(await read(other)).toEqual([]);
  });

  // Over HTTP a repeated ID is found before the insert, but not by one of two
  // requests at once.
  it.each([
    ["contacts_workspace_id_email_key", true],
    ["contacts_pkey", false],
    [undefined, false],
  ])("isAddressTaken: a refusal by %s is %s", (constraint, taken) => {
    const cause = Object.assign(new Error("Refused"), { constraint });
    expect(isAddressTaken(cause)).toBe(taken);
    expect(isAddressTaken(new Error("Failed query", { cause }))).toBe(taken);
  });
});
