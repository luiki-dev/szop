// What is tested: joining a list by its link through the real app: the preview
// and the joining (join.ts), also with two requests at once.
//
// Cases:
// - SHR-2.5: ten previews use an emailed link up neither with a session nor
//   without, and make no user; then it joins
// - SHR-2.2: joining adds the list with the link's level and makes no workspace
// - SHR-2.2: without a session joining is 401 and uses nothing up
// - SHR-2.2: a guest's name is kept, and a second opening doesn't change it
// - SHR-2.2: the name sent with an account's joining is ignored
// - SHR-2.2: an emailed link takes one person, a copied one everybody
// - SHR-2.1, SHR-2.4: every dead link answers alike: past its date, not opened,
//   turned off, made up, empty
// - a request without a token is 400
// - SHR-2.2: the owner's own link answers their list and uses nothing up
// - SHR-2.2: a member's level stays, whatever link they open
// - SHR-2.2: an emailed link opened by a member is used up, and fills in only
//   an empty address
// - SHR-2.2: the link a person came by opens their list when used up, turned
//   off or past its date, until they are removed
// - SYN-1.1: a member who uses an emailed link up is news for the list's
//   people; an opening that changes nothing is not
// - SHR-4.5: an archived list is joined and is read-only
// - a list with the ID of the person's own list, or of one shared with them,
//   is a dead link, and nothing changes
// - LIM-1.9: the 21st person is refused, on the preview too, and a member of a
//   full list gets the list
// - a session that ended is 401 on the preview too
// - the log never holds the token
// - at once:
//   - two people with one emailed link: one joins
//   - two people for the last place: one joins
//   - SHR-2.2: two clicks of one person on an emailed link both open the list
//   - one person joins two lists of the same ID: one is a dead link
//   - SHR-2.4: a link being turned off lets nobody in
//   - a guest deleted while joining is logged out
//   - the owner's account, or the list, deleted while somebody is joining: the
//     joining ends first, and then the list goes with its people
//   - the owner's account, or the list, deleted just before a joining: the link
//     is dead

import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { joinPreviewSchema } from "@szop/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Executor } from "../access/workspace.ts";
import { buildApp } from "../app.ts";
import {
  listLinks,
  listMembers,
  lists,
  sessions,
  users,
  workspaces,
} from "../db/schema.ts";
import { sameOrigin } from "../test/auth.ts";
import { testCatalog } from "../test/catalog.ts";
import { openChanges } from "../test/changes.ts";
import { testConfig } from "../test/config.ts";
import { useTestDatabase } from "../test/database.ts";
import { untilWaiting } from "../test/locks.ts";
import { captureLog } from "../test/log.ts";
import { testRedis } from "../test/redis.ts";
import {
  addMember,
  newVisitor,
  twoWorkspaces,
  type Guest,
  type Visitor,
} from "../test/workspaces.ts";
import { linkToken } from "./token.ts";

describe("joining a list", () => {
  const database = useTestDatabase();
  const config = testConfig({ logLevel: "info" });
  const second = 1000;
  const day = 24 * 60 * 60 * second;
  let app: FastifyInstance;
  let log: ReturnType<typeof captureLog>;
  let owner: Guest;
  let other: Guest;
  let listId: string;

  const dead = {
    error: { code: "link_dead", message: "This link no longer works." },
  };

  // A guest turned into an account.
  async function account({ user }: Visitor, name: string) {
    await database.db
      .update(users)
      .set({ isAnonymous: false, email: `${name}@example.com`, name })
      .where(eq(users.id, user.id));
  }

  async function newList(
    { context }: Guest,
    more: Partial<typeof lists.$inferInsert> = {},
  ): Promise<string> {
    const id = randomUUID();
    const row = { workspaceId: context.workspaceId, id, name: "Gifts" };
    await database.db.insert(lists).values({ ...row, ...more });
    return more.id ?? id;
  }

  // A link that works for a day, unless told otherwise.
  async function newLink(
    more: Partial<typeof listLinks.$inferInsert> = {},
  ): Promise<{ id: string; token: string }> {
    const id = randomUUID();
    await database.db.insert(listLinks).values({
      id,
      workspaceId: owner.context.workspaceId,
      listId,
      role: "editor",
      expiresAt: new Date(Date.now() + day),
      ...more,
    });
    return { id, token: linkToken(config.betterAuthSecret, id) };
  }

  const join = (visitor: Visitor, token: string, name?: string) =>
    visitor.inject({
      method: "POST",
      url: "/api/join",
      payload: { token, name },
    });

  const preview = (visitor: Pick<Visitor, "inject"> | null, token: string) =>
    (visitor ?? app).inject({
      method: "GET",
      url: `/api/join?token=${encodeURIComponent(token)}`,
    });

  const memberships = ({ user }: Visitor) =>
    database.db
      .select()
      .from(listMembers)
      .where(eq(listMembers.userId, user.id));

  const everything = async () => ({
    members: await database.db.select().from(listMembers),
    links: await database.db.select().from(listLinks).orderBy(listLinks.id),
  });

  beforeEach(async () => {
    log = captureLog();
    app = buildApp({
      config,
      db: database.db,
      catalog: testCatalog,
      redis: testRedis(),
      logStream: log.stream,
    });
    [owner, other] = await twoWorkspaces(app, database.db, testCatalog);
    await account(owner, "Ada");
    listId = await newList(owner);
  });

  afterEach(async () => {
    await app.close();
  });

  it("SHR-2.5: ten previews use an emailed link up neither with a session nor without, and make no user; then it joins", async () => {
    const { token } = await newLink({ email: "kuba@example.com" });
    const visitor = await newVisitor(app);
    const before = await database.db.$count(users);

    for (let i = 0; i < 5; i++) {
      for (const who of [null, visitor]) {
        const response = await preview(who, token);
        expect(response.statusCode).toBe(200);
        expect(joinPreviewSchema.strict().parse(response.json())).toEqual({
          listName: "Gifts",
          sharedBy: "Ada",
          role: "editor",
          member: false,
        });
        expect(response.cookies).toEqual([]);
      }
    }
    expect(await database.db.$count(users)).toBe(before);
    expect(await memberships(visitor)).toEqual([]);

    const joined = await join(visitor, token);
    expect(joined.statusCode).toBe(200);
    expect(joined.json()).toEqual({ listId });
  });

  it.each(["editor", "shopper"] as const)(
    "SHR-2.2: joining adds the list as %s and makes no workspace",
    async (role) => {
      const { id, token } = await newLink({ role });
      const visitor = await newVisitor(app);
      const before = await database.db.$count(workspaces);

      expect((await join(visitor, token)).statusCode).toBe(200);

      expect(await memberships(visitor)).toMatchObject([
        { listId, role, linkId: id, invitedEmail: null, guestName: null },
      ]);
      const list = await visitor.inject({
        method: "GET",
        url: `/api/lists/${listId}`,
      });
      expect(list.json()).toMatchObject({ name: "Gifts", role });
      expect(await database.db.$count(workspaces)).toBe(before);
    },
  );

  it("SHR-2.2: without a session joining is 401 and uses nothing up", async () => {
    const { token } = await newLink({ email: "kuba@example.com" });
    const before = await everything();

    const response = await app.inject({
      method: "POST",
      url: "/api/join",
      headers: sameOrigin,
      payload: { token },
    });

    expect(response.statusCode).toBe(401);
    expect(response.json()).toMatchObject({
      error: { code: "unauthorized", message: "Sign-in required" },
    });
    expect(await everything()).toEqual(before);
  });

  it("SHR-2.2: a guest's name is kept, and a second opening doesn't change it", async () => {
    const { token } = await newLink();
    const visitor = await newVisitor(app);

    await join(visitor, token, " Kuba ");
    expect(await memberships(visitor)).toMatchObject([{ guestName: "Kuba" }]);

    expect((await join(visitor, token, "Ola")).statusCode).toBe(200);
    expect(await memberships(visitor)).toMatchObject([{ guestName: "Kuba" }]);
  });

  it("SHR-2.2: the name sent with an account's joining is ignored", async () => {
    const { token } = await newLink();
    await account(other, "Ola");

    await join(other, token, "Kuba");

    expect(await memberships(other)).toMatchObject([{ guestName: null }]);
  });

  it("SHR-2.2: an emailed link takes one person, a copied one everybody", async () => {
    const emailed = await newLink({ email: "kuba@example.com" });
    const copied = await newLink();
    const [first, late] = [await newVisitor(app), await newVisitor(app)];

    expect((await join(first, emailed.token)).statusCode).toBe(200);
    expect(await memberships(first)).toMatchObject([
      { invitedEmail: "kuba@example.com", linkId: emailed.id },
    ]);
    const refused = await join(late, emailed.token);
    expect(refused.statusCode).toBe(404);
    expect(refused.json()).toEqual(dead);
    expect(await memberships(late)).toEqual([]);

    expect((await join(late, copied.token)).statusCode).toBe(200);
    expect((await join(other, copied.token)).statusCode).toBe(200);
    expect(await database.db.$count(listMembers)).toBe(3);
  });

  it.each([
    { what: "past its date", expiresAt: -second },
    { what: "not opened yet", expiresAt: 0, email: "kuba@example.com" },
    { what: "turned off", turnedOff: true },
    { what: "made up", token: "made.up" },
    { what: "empty", token: "" },
  ])(
    "SHR-2.1, SHR-2.4: a link $what is dead, and all answer alike",
    async ({ expiresAt = day, email, turnedOff, token }) => {
      const now = Date.now();
      const link = await newLink({
        email,
        createdAt: new Date(now),
        expiresAt: new Date(now + expiresAt),
      });
      if (turnedOff) {
        await owner.inject({
          method: "DELETE",
          url: `/api/lists/${listId}/links/editor`,
          payload: {},
        });
      }
      const visitor = await newVisitor(app);

      for (const response of [
        await preview(null, token ?? link.token),
        await preview(visitor, token ?? link.token),
        await join(visitor, token ?? link.token),
      ]) {
        expect(response.statusCode).toBe(404);
        expect(response.json()).toEqual(dead);
      }
      expect(await memberships(visitor)).toEqual([]);
    },
  );

  it("a request without a token is 400", async () => {
    const got = await app.inject({ method: "GET", url: "/api/join" });
    expect(got.statusCode).toBe(400);
    const sent = await other.inject({
      method: "POST",
      url: "/api/join",
      payload: {},
    });
    expect(sent.statusCode).toBe(400);
  });

  it.each([null, "kuba@example.com"])(
    "SHR-2.2: the owner's own link answers their list and uses nothing up (email: %s)",
    async (email) => {
      const { token } = await newLink({ email });
      const before = await everything();

      expect((await preview(owner, token)).json()).toMatchObject({
        role: "owner",
        member: true,
      });
      const response = await join(owner, token);

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({ listId });
      expect(await everything()).toEqual(before);
    },
  );

  it("SHR-2.2: a member's level stays, whatever link they open", async () => {
    const { token } = await newLink();
    const visitor = await newVisitor(app);
    await addMember(database.db, owner, listId, visitor, "shopper");
    const before = await everything();

    expect((await preview(visitor, token)).json()).toMatchObject({
      role: "shopper",
      member: true,
    });
    expect((await join(visitor, token, "Kuba")).json()).toEqual({ listId });

    expect(await everything()).toEqual(before);
  });

  it.each([
    { had: null, has: "kuba@example.com" },
    { had: "ola@example.com", has: "ola@example.com" },
  ])(
    "SHR-2.2: an emailed link opened by a member is used up, and their address $had becomes $has",
    async ({ had, has }) => {
      const { token } = await newLink({ email: "kuba@example.com" });
      const visitor = await newVisitor(app);
      await addMember(database.db, owner, listId, visitor, "shopper", {
        invitedEmail: had,
      });

      expect((await preview(visitor, token)).statusCode).toBe(200);
      expect(await database.db.$count(listLinks)).toBe(1);
      expect((await join(visitor, token)).json()).toEqual({ listId });

      expect(await memberships(visitor)).toMatchObject([
        { role: "shopper", invitedEmail: has, linkId: null },
      ]);
      expect(await database.db.$count(listLinks)).toBe(0);
    },
  );

  it.each(["used up", "turned off", "past its date"])(
    "SHR-2.2: a link %s opens the list of a person who came by it, until they are removed",
    async (how) => {
      const email = how === "used up" ? "kuba@example.com" : null;
      const { token } = await newLink({ email });
      const visitor = await newVisitor(app);
      await join(visitor, token);
      if (how === "turned off") {
        await owner.inject({
          method: "DELETE",
          url: `/api/lists/${listId}/links/editor`,
          payload: {},
        });
      }
      if (how === "past its date") {
        await database.db
          .update(listLinks)
          .set({ expiresAt: new Date(Date.now() - second) });
      }

      // Lowered since, by another link's level.
      await database.db.update(listMembers).set({ role: "shopper" });
      expect((await preview(visitor, token)).json()).toEqual({
        listName: "Gifts",
        sharedBy: "Ada",
        role: "shopper",
        member: true,
      });
      const again = await join(visitor, token);
      expect(again.statusCode).toBe(200);
      expect(again.json()).toEqual({ listId });
      expect((await preview(other, token)).statusCode).toBe(404);

      const removed = await owner.inject({
        method: "DELETE",
        url: `/api/lists/${listId}/people/${visitor.user.id}`,
        payload: {},
      });
      expect(removed.statusCode).toBe(204);
      for (const response of [
        await preview(visitor, token),
        await join(visitor, token),
      ]) {
        expect(response.statusCode).toBe(404);
        expect(response.json()).toEqual(dead);
      }
      expect(await memberships(visitor)).toEqual([]);
    },
  );

  it("SYN-1.1: a member who uses an emailed link up is news for the list's people; an opening that changes nothing is not", async () => {
    await addMember(database.db, owner, listId, other, "shopper");
    const copied = await newLink();
    const emailed = await newLink({ email: "kuba@example.com" });
    const stream = await openChanges(app, owner.cookie);

    expect((await join(owner, copied.token)).statusCode).toBe(200);
    expect((await join(other, copied.token)).statusCode).toBe(200);
    // A change that is told, to know that nothing came before it.
    const marker = randomUUID();
    await owner.inject({
      method: "POST",
      url: "/api/lists",
      payload: { id: marker, name: "Marker" },
    });
    await vi.waitFor(() => {
      expect(stream.changes()).toEqual([marker]);
    });

    expect((await join(other, emailed.token)).statusCode).toBe(200);
    await vi.waitFor(() => {
      expect(stream.changes()).toEqual([marker, listId]);
    });
  });

  it("SHR-4.5: an archived list is joined and is read-only", async () => {
    await database.db.update(lists).set({ archivedAt: new Date() });
    const { token } = await newLink();
    const visitor = await newVisitor(app);

    expect((await join(visitor, token)).statusCode).toBe(200);

    const read = await visitor.inject({
      method: "GET",
      url: `/api/lists/${listId}`,
    });
    expect(read.statusCode).toBe(200);
    const change = await visitor.inject({
      method: "POST",
      url: `/api/lists/${listId}/items`,
      payload: { id: randomUUID(), name: "Milk" },
    });
    expect(change.statusCode).toBe(409);
    expect(change.json()).toMatchObject({ error: { code: "list_archived" } });
  });

  it.each(["their own", "one shared with them"])(
    "a list with the ID of %s is a dead link, and nothing changes",
    async (whose) => {
      const { token } = await newLink({ email: "kuba@example.com" });
      const visitor = whose === "their own" ? other : await newVisitor(app);
      await newList(other, { id: listId, name: "Theirs" });
      if (visitor !== other) {
        await addMember(database.db, other, listId, visitor, "editor");
      }
      const before = await everything();

      for (const response of [
        await preview(visitor, token),
        await join(visitor, token),
      ]) {
        expect(response.statusCode).toBe(404);
        expect(response.json()).toEqual(dead);
      }

      expect(await everything()).toEqual(before);
      const list = await visitor.inject({
        method: "GET",
        url: `/api/lists/${listId}`,
      });
      expect(list.json()).toMatchObject({ name: "Theirs" });
    },
  );

  // Guests on the list, made without a session.
  async function fill(people: number) {
    const rows = await database.db
      .insert(users)
      .values(
        Array.from({ length: people }, (_, i) => ({
          name: "Guest",
          email: `${String(i)}@guest.placeholder.invalid`,
          isAnonymous: true,
        })),
      )
      .returning({ id: users.id });
    for (const user of rows) {
      await addMember(
        database.db,
        owner,
        listId,
        { user } as Visitor,
        "shopper",
      );
    }
  }

  it("LIM-1.9: the 21st person is refused, on the preview too, and a member of a full list gets the list", async () => {
    await fill(19);
    const { token } = await newLink({ email: "kuba@example.com" });
    const copied = await newLink();
    const twentieth = await newVisitor(app);
    expect((await join(twentieth, copied.token)).statusCode).toBe(200);
    const before = await everything();

    for (const response of [
      await preview(null, token),
      await preview(other, token),
      await join(other, token),
    ]) {
      expect(response.statusCode).toBe(409);
      expect(response.json()).toEqual({
        error: {
          code: "list_full",
          message: "The list already has 20 people, no more will fit.",
        },
      });
    }
    expect(await everything()).toEqual(before);

    expect((await preview(twentieth, copied.token)).json()).toMatchObject({
      member: true,
    });
    expect((await join(twentieth, token)).json()).toEqual({ listId });
    expect((await join(owner, copied.token)).json()).toEqual({ listId });
  });

  it("a session that ended is 401 on the preview too", async () => {
    const { token } = await newLink();
    const visitor = await newVisitor(app);
    await database.db
      .delete(sessions)
      .where(eq(sessions.userId, visitor.user.id));

    for (const response of [
      await preview(visitor, token),
      await join(visitor, token),
    ]) {
      expect(response.statusCode).toBe(401);
      expect(response.json()).toMatchObject({
        error: { code: "session_ended" },
      });
    }
  });

  it("the log never holds the token", async () => {
    const { token } = await newLink();
    await preview(null, token);
    await join(other, token);

    const incoming = log
      .lines()
      .map((line) => (line.req as { url?: string } | undefined)?.url);
    expect(incoming).toContain("/api/join?token=[redacted]");
    expect(JSON.stringify(log.lines())).not.toContain(token);
  });

  describe("at once", () => {
    // Starts the requests while `hold` keeps a row, and lets it go only when
    // each of them waits for a lock.
    async function overlapped<T>(
      hold: (tx: Executor) => Promise<unknown>,
      start: () => Promise<T>[],
    ): Promise<T[]> {
      let running: Promise<T>[] = [];
      await database.db.transaction(async (tx) => {
        await hold(tx);
        running = start();
        await untilWaiting(database.db, running.length);
      });
      return Promise.all(running);
    }

    const holdList = (tx: Executor) =>
      tx.select().from(lists).where(eq(lists.id, listId)).for("update");

    const statuses = (responses: { statusCode: number }[]) =>
      responses.map((response) => response.statusCode).toSorted();

    it("two people with one emailed link: one joins", async () => {
      const { token } = await newLink({ email: "kuba@example.com" });
      const visitor = await newVisitor(app);

      const responses = await overlapped(holdList, () => [
        join(other, token),
        join(visitor, token),
      ]);

      expect(statuses(responses)).toEqual([200, 404]);
      expect(await database.db.$count(listMembers)).toBe(1);
      expect(await database.db.$count(listLinks)).toBe(0);
    });

    it("LIM-1.9: two people for the last place: one joins", async () => {
      await fill(19);
      // Two links, since the lock of one link would be enough for one.
      const editors = await newLink();
      const shoppers = await newLink({ role: "shopper" });
      const visitor = await newVisitor(app);

      const responses = await overlapped(holdList, () => [
        join(other, editors.token),
        join(visitor, shoppers.token),
      ]);

      expect(statuses(responses)).toEqual([200, 409]);
      expect(await database.db.$count(listMembers)).toBe(20);
    });

    it("SHR-2.2: two clicks of one person on an emailed link both open the list", async () => {
      const { token } = await newLink({ email: "kuba@example.com" });

      const responses = await overlapped(holdList, () => [
        join(other, token),
        join(other, token),
      ]);

      expect(statuses(responses)).toEqual([200, 200]);
      expect(await memberships(other)).toHaveLength(1);
    });

    it("one person joins two lists of the same ID: one is a dead link", async () => {
      const { token } = await newLink();
      const visitor = await newVisitor(app);
      await newList(other, { id: listId, name: "Theirs" });

      // The other list's joining, written and not yet committed.
      const [response] = await overlapped(
        (tx) =>
          tx.insert(listMembers).values({
            userId: visitor.user.id,
            workspaceId: other.context.workspaceId,
            listId,
            role: "editor",
          }),
        () => [join(visitor, token)],
      );

      expect(response?.statusCode).toBe(404);
      expect(response?.json()).toEqual(dead);
      expect(await memberships(visitor)).toMatchObject([
        { workspaceId: other.context.workspaceId },
      ]);
    });

    it("SHR-2.4: a link being turned off lets nobody in", async () => {
      const { id, token } = await newLink();

      const [response] = await overlapped(
        (tx) => tx.delete(listLinks).where(eq(listLinks.id, id)),
        () => [join(other, token)],
      );

      expect(response?.statusCode).toBe(404);
      expect(await memberships(other)).toEqual([]);
    });

    it("a guest deleted while joining is logged out", async () => {
      const { token } = await newLink({ email: "kuba@example.com" });
      const visitor = await newVisitor(app);

      const [response] = await overlapped(
        (tx) => tx.delete(users).where(eq(users.id, visitor.user.id)),
        () => [join(visitor, token)],
      );

      expect(response?.statusCode).toBe(401);
      expect(response?.json()).toMatchObject({
        error: { code: "session_ended" },
      });
      expect(await database.db.$count(listLinks)).toBe(1);
    });

    const deletions = [
      {
        what: "the owner's account",
        remove: (tx: Executor) =>
          tx.delete(users).where(eq(users.id, owner.user.id)),
      },
      {
        what: "the list",
        remove: (tx: Executor) => tx.delete(lists).where(eq(lists.id, listId)),
      },
    ];

    it.each(deletions)(
      "$what deleted while somebody is joining: the joining ends first, and then the list goes with its people",
      async ({ remove }) => {
        const { id, token } = await newLink();

        const requests = await database.db.transaction(async (tx) => {
          // The joining stops here, after its lock of the list.
          await tx
            .select()
            .from(listLinks)
            .where(eq(listLinks.id, id))
            .for("update");
          const joining = join(other, token);
          await untilWaiting(database.db, 1);
          // `execute` starts the query now, not when it is awaited.
          const deleting = remove(database.db).execute();
          await untilWaiting(database.db, 2);
          return [joining, deleting] as const;
        });

        const [joined] = await Promise.all(requests);
        expect(joined.statusCode).toBe(200);
        expect(await everything()).toEqual({ members: [], links: [] });
      },
    );

    it.each(deletions)(
      "$what deleted just before a joining: the link is dead",
      async ({ remove }) => {
        const { token } = await newLink();

        const [response] = await overlapped(remove, () => [join(other, token)]);

        expect(response?.statusCode).toBe(404);
        expect(response?.json()).toEqual(dead);
      },
    );
  });
});
