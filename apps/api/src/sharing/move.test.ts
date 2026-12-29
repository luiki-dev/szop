// What is tested: a guest's shared lists moving to their account (move.ts), at
// a confirmed registration and at a login, through the real app.
//
// Cases (the first group runs for both ways in):
// - after a confirmed registration, after a login:
//   - SHR-2.3: the list opens for the account with the guest's level, link and
//     date, and without the name; other people's access stays
//   - SHR-2.3: on a list both are on, the higher level stays, with its link
//   - SHR-2.3: on a list both are on, the guest's invited address fills in only
//     an empty one
//   - SHR-2.3: a list the account owns gets no membership
//   - SHR-2.3: the guest's access to a list whose ID the account has already is
//     dropped
//   - SHR-2.3: what the guest checked was checked by the account, also on a
//     list they are no longer on
//   - SHR-2.3: a guest's joining that is running moves too
//   - SHR-3.2: removing the person by the guest's ID is 404, and by the
//     account's takes the list away
// - SHR-2.3: declining the import, at a login or at the registration, changes
//   none of it
// - a guest whose address is being confirmed joins nothing any more
// - a guest who is logging in joins nothing any more
// - SHR-2.3: a login whose move of the lists hits a deadlock moves them at the
//   second try
// - a move that fails twice at a login is logged once, by its code and without
//   the query's parameters, and the login works

import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
} from "vitest";
import { buildApp } from "../app.ts";
import {
  listItems,
  listLinks,
  listMembers,
  lists,
  users,
  workspaces,
} from "../db/schema.ts";
import { sameOrigin } from "../test/auth.ts";
import { testCatalog } from "../test/catalog.ts";
import { testConfig } from "../test/config.ts";
import { useTestDatabase } from "../test/database.ts";
import { untilWaiting } from "../test/locks.ts";
import { captureLog } from "../test/log.ts";
import { testRedis } from "../test/redis.ts";
import {
  fakeEmail,
  registerAndGetLink,
  signInRequest,
  verifiedAccount,
} from "../test/registration.ts";
import {
  addMember,
  newVisitor,
  twoWorkspaces,
  type Guest,
  type Visitor,
} from "../test/workspaces.ts";
import { linkToken } from "./token.ts";

describe("a guest's shared lists", () => {
  const database = useTestDatabase();
  const config = testConfig({ logLevel: "info" });
  let app: FastifyInstance;
  let fake: ReturnType<typeof fakeEmail>;
  let log: ReturnType<typeof captureLog>;
  let owner: Guest;
  let other: Guest;
  let guest: Visitor;
  let listId: string;

  beforeEach(async () => {
    fake = fakeEmail();
    log = captureLog();
    app = buildApp({
      config,
      db: database.db,
      catalog: testCatalog,
      email: fake.sender,
      breachFetch: () => Promise.resolve(new Response("")),
      logStream: log.stream,
      redis: testRedis(),
    });
    [owner, other] = await twoWorkspaces(app, database.db, testCatalog);
    guest = await newVisitor(app);
    listId = await newList(owner);
  });

  afterEach(async () => {
    await app.close();
  });

  async function newList(
    { context }: Guest,
    id: string = randomUUID(),
  ): Promise<string> {
    await database.db
      .insert(lists)
      .values({ workspaceId: context.workspaceId, id, name: "Gifts" });
    return id;
  }

  async function newLink(): Promise<{ id: string; token: string }> {
    const id = randomUUID();
    await database.db.insert(listLinks).values({
      id,
      workspaceId: owner.context.workspaceId,
      listId,
      role: "editor",
      expiresAt: new Date(Date.now() + 60_000),
    });
    return { id, token: linkToken(config.betterAuthSecret, id) };
  }

  const memberships = (userId: string) =>
    database.db
      .select()
      .from(listMembers)
      .where(eq(listMembers.userId, userId));

  // An account the guest is about to enter, and the request that enters it.
  interface Entry {
    account: Visitor;
    enter: () => Promise<{ statusCode: number; cookie: string }>;
  }

  async function entry(
    email: string,
    request: () => Promise<Awaited<ReturnType<typeof signInRequest>>>,
  ): Promise<Entry> {
    const [user] = await database.db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email));
    return {
      account: { user } as Visitor,
      enter: async () => {
        const { statusCode, cookies } = await request();
        const cookie = cookies.map((c) => `${c.name}=${c.value}`).join("; ");
        return { statusCode, cookie };
      },
    };
  }

  async function registration(keepGuestData = true): Promise<Entry> {
    const email = `${randomUUID()}@example.com`;
    const { token } = await registerAndGetLink(
      app,
      fake,
      { name: "Kuba", email, password: "correct horse battery", keepGuestData },
      { cookie: guest.cookie },
    );
    return entry(email, () =>
      app.inject({
        method: "GET",
        url: `/api/auth/verify-email?token=${encodeURIComponent(token)}`,
      }),
    );
  }

  async function login(): Promise<Entry> {
    const account = await verifiedAccount(app, fake);
    return entry(account.email, () =>
      signInRequest(app, account, { cookie: guest.cookie }),
    );
  }

  const listOf = (cookie: string) =>
    app.inject({
      method: "GET",
      url: `/api/lists/${listId}`,
      headers: { ...sameOrigin, cookie },
    });

  describe.each([
    { way: "a confirmed registration", prepare: () => registration() },
    { way: "a login", prepare: login },
  ])("after $way", ({ prepare }) => {
    let account: Visitor;
    let enter: Entry["enter"];

    beforeEach(async () => {
      ({ account, enter } = await prepare());
    });

    it("SHR-2.3: the list opens for the account with the guest's level, link and date, and without the name; other people's access stays", async () => {
      const row = {
        linkId: randomUUID(),
        invitedEmail: "kuba@example.com",
        createdAt: new Date("2026-12-01T10:00:00Z"),
      };
      await addMember(database.db, owner, listId, guest, "shopper", {
        ...row,
        guestName: "Kuba",
      });
      await addMember(database.db, owner, listId, other, "editor", {
        guestName: "Ola",
      });
      const others = await memberships(other.user.id);

      const { statusCode, cookie } = await enter();

      expect(statusCode).toBe(200);
      expect(await memberships(guest.user.id)).toEqual([]);
      expect(await memberships(account.user.id)).toMatchObject([
        { ...row, listId, role: "shopper", guestName: null },
      ]);
      expect((await listOf(cookie)).json()).toMatchObject({
        name: "Gifts",
        role: "shopper",
      });
      expect(await memberships(other.user.id)).toEqual(others);
    });

    it.each([
      { theirs: "editor", had: "shopper", role: "editor", from: "guest" },
      { theirs: "shopper", had: "editor", role: "editor", from: "account" },
      { theirs: "editor", had: "editor", role: "editor", from: "account" },
      { theirs: "shopper", had: "shopper", role: "shopper", from: "account" },
    ] as const)(
      "SHR-2.3: on a list both are on, the guest as $theirs and the account as $had, the account is $role with the link of the $from",
      async ({ theirs, had, role, from }) => {
        const links = { guest: randomUUID(), account: randomUUID() };
        const createdAt = new Date("2026-12-01T10:00:00Z");
        await addMember(database.db, owner, listId, guest, theirs, {
          linkId: links.guest,
          guestName: "Kuba",
        });
        await addMember(database.db, owner, listId, account, had, {
          linkId: links.account,
          createdAt,
        });

        expect((await enter()).statusCode).toBe(200);

        expect(await memberships(guest.user.id)).toEqual([]);
        expect(await memberships(account.user.id)).toMatchObject([
          { role, linkId: links[from], createdAt, guestName: null },
        ]);
      },
    );

    it.each([
      { had: null, has: "kuba@example.com" },
      { had: "ola@example.com", has: "ola@example.com" },
    ])(
      "SHR-2.3: on a list both are on, the invited address $had becomes $has",
      async ({ had, has }) => {
        await addMember(database.db, owner, listId, guest, "shopper", {
          invitedEmail: "kuba@example.com",
        });
        await addMember(database.db, owner, listId, account, "shopper", {
          invitedEmail: had,
        });

        await enter();

        expect(await memberships(account.user.id)).toMatchObject([
          { invitedEmail: has },
        ]);
      },
    );

    // The account takes over somebody's workspace.
    async function giveWorkspace({ context }: Guest) {
      await database.db
        .delete(workspaces)
        .where(eq(workspaces.userId, account.user.id));
      await database.db
        .update(workspaces)
        .set({ userId: account.user.id })
        .where(eq(workspaces.id, context.workspaceId));
    }

    it("SHR-2.3: a list the account owns gets no membership", async () => {
      await giveWorkspace(owner);
      await addMember(database.db, owner, listId, guest, "editor");

      const { statusCode, cookie } = await enter();

      expect(statusCode).toBe(200);
      expect(await database.db.$count(listMembers)).toBe(0);
      expect((await listOf(cookie)).json()).toMatchObject({ role: "owner" });
    });

    it.each(["owned", "shared"])(
      "SHR-2.3: the guest's access to a list whose ID the account has already (%s) is dropped",
      async (how) => {
        await newList(other, listId);
        if (how === "owned") await giveWorkspace(other);
        else await addMember(database.db, other, listId, account, "shopper");
        const before = await memberships(account.user.id);
        await addMember(database.db, owner, listId, guest, "editor", {
          invitedEmail: "kuba@example.com",
        });
        const elsewhere = await newList(owner);
        await addMember(database.db, owner, elsewhere, guest, "editor");

        expect((await enter()).statusCode).toBe(200);

        expect(await memberships(guest.user.id)).toEqual([]);
        const after = await memberships(account.user.id);
        expect(after.filter((row) => row.listId === listId)).toEqual(before);
        expect(after.filter((row) => row.listId === elsewhere)).toHaveLength(1);
      },
    );

    it("SHR-2.3: what the guest checked was checked by the account, also on a list they are no longer on", async () => {
      const left = await newList(owner);
      await addMember(database.db, owner, listId, guest, "shopper");
      const { workspaceId } = owner.context;
      const item = (list: string, name: string, checkedBy: string | null) => ({
        workspaceId,
        id: randomUUID(),
        listId: list,
        name,
        checkedAt: new Date(),
        checkedBy,
      });
      await database.db
        .insert(listItems)
        .values([
          item(listId, "a", guest.user.id),
          item(left, "b", guest.user.id),
          item(listId, "c", owner.user.id),
          item(listId, "d", null),
        ]);

      await enter();

      expect(
        await database.db
          .select({ name: listItems.name, by: listItems.checkedBy })
          .from(listItems)
          .orderBy(listItems.name),
      ).toEqual([
        { name: "a", by: account.user.id },
        { name: "b", by: account.user.id },
        { name: "c", by: owner.user.id },
        { name: "d", by: null },
      ]);
    });

    it("SHR-2.3: a guest's joining that is running moves too", async () => {
      const { token } = await newLink();

      const requests = await database.db.transaction(async (tx) => {
        await tx.select().from(lists).where(eq(lists.id, listId)).for("update");
        const joining = guest.inject({
          method: "POST",
          url: "/api/join",
          payload: { token },
        });
        await untilWaiting(database.db, 1);
        const entering = enter();
        await untilWaiting(database.db, 2);
        return [joining, entering] as const;
      });

      const answers = await Promise.all(requests);
      expect(answers.map(({ statusCode }) => statusCode)).toEqual([200, 200]);
      expect(await memberships(guest.user.id)).toEqual([]);
      expect(await memberships(account.user.id)).toMatchObject([{ listId }]);
    });

    it("SHR-3.2: removing the person by the guest's ID is 404, and by the account's takes the list away", async () => {
      await database.db
        .update(users)
        .set({ isAnonymous: false, email: "owner@example.com" })
        .where(eq(users.id, owner.user.id));
      await addMember(database.db, owner, listId, guest, "editor");
      const { cookie } = await enter();
      const remove = async ({ user }: Visitor) => {
        const { statusCode } = await owner.inject({
          method: "DELETE",
          url: `/api/lists/${listId}/people/${user.id}`,
          payload: {},
        });
        return statusCode;
      };

      // The owner's screen still shows the guest.
      expect(await remove(guest)).toBe(404);
      expect((await listOf(cookie)).statusCode).toBe(200);

      expect(await remove(account)).toBe(204);
      expect((await listOf(cookie)).statusCode).toBe(404);
    });
  });

  it("SHR-2.3: declining the import after a login changes none of it", async () => {
    await addMember(database.db, owner, listId, guest, "editor");
    const { account, enter } = await login();
    const { cookie } = await enter();
    const before = await memberships(account.user.id);
    expect(before).toHaveLength(1);

    const declined = await app.inject({
      method: "POST",
      url: "/api/import/discard",
      headers: { ...sameOrigin, cookie },
      payload: {},
    });

    expect(declined.statusCode).toBe(200);
    expect(await memberships(account.user.id)).toEqual(before);
  });

  it("SHR-2.3: a registration that leaves the guest's own lists behind still takes the shared ones", async () => {
    await addMember(database.db, owner, listId, guest, "editor");
    const { account, enter } = await registration(false);

    await enter();

    expect(await memberships(account.user.id)).toMatchObject([
      { listId, role: "editor" },
    ]);
  });

  it("a guest whose address is being confirmed joins nothing any more", async () => {
    const { token } = await newLink();
    const { account, enter } = await registration();

    const requests = await database.db.transaction(async (tx) => {
      // The confirmation has locked the guest and waits for the account.
      await tx
        .select()
        .from(users)
        .where(eq(users.id, account.user.id))
        .for("update");
      const entering = enter();
      await untilWaiting(database.db, 1);
      const joining = guest.inject({
        method: "POST",
        url: "/api/join",
        payload: { token },
      });
      await untilWaiting(database.db, 2);
      return [entering, joining] as const;
    });

    const [entered, joined] = await Promise.all(requests);
    expect(entered.statusCode).toBe(200);
    expect(joined.statusCode).toBe(401);
    expect(joined.json()).toMatchObject({
      error: { code: "guest_converted" },
    });
    expect(await database.db.$count(listMembers)).toBe(0);
  });

  it("a guest who is logging in joins nothing any more", async () => {
    const { token } = await newLink();
    const { account, enter } = await login();

    const requests = await database.db.transaction(async (tx) => {
      // The login has locked the guest and waits for the account. A stronger
      // lock would stop it earlier, at the new session.
      await tx
        .select()
        .from(users)
        .where(eq(users.id, account.user.id))
        .for("no key update");
      const entering = enter();
      await untilWaiting(database.db, 1);
      const joining = guest.inject({
        method: "POST",
        url: "/api/join",
        payload: { token },
      });
      await untilWaiting(database.db, 2);
      return [entering, joining] as const;
    });

    const [entered, joined] = await Promise.all(requests);
    expect(entered.statusCode).toBe(200);
    expect(joined.statusCode).toBe(401);
    expect(joined.json()).toMatchObject({ error: { code: "session_ended" } });
    expect(await database.db.$count(listMembers)).toBe(0);
  });

  const failures = () =>
    log
      .lines()
      .filter(
        ({ msg }) =>
          msg === "Couldn't move the guest's shared lists at sign-in",
      );

  it("SHR-2.3: a login whose move of the lists hits a deadlock moves them at the second try", async () => {
    await addMember(database.db, owner, listId, guest, "editor");
    const { account, enter } = await login();

    const [entering] = await database.db.transaction(async (tx) => {
      await tx.select().from(lists).where(eq(lists.id, listId)).for("update");
      const request = enter();
      await untilWaiting(database.db, 1);
      // The login holds the guest and waits for the list. It has waited longer,
      // so PostgreSQL ends its transaction, not this one.
      await tx
        .select()
        .from(users)
        .where(eq(users.id, guest.user.id))
        .for("update");
      return [request];
    });

    expect((await entering).statusCode).toBe(200);
    expect(await memberships(guest.user.id)).toEqual([]);
    expect(await memberships(account.user.id)).toMatchObject([
      { listId, role: "editor" },
    ]);
    expect(failures()).toEqual([]);
  });

  it("a move that fails twice at a login is logged once, by its code and without the query's parameters, and the login works", async () => {
    await addMember(database.db, owner, listId, guest, "editor");
    const { account, enter } = await login();

    const restore = () =>
      database.db.execute(
        sql`ALTER TABLE IF EXISTS gone RENAME TO list_members`,
      );
    // Not a `finally`: a test that times out never reaches it.
    onTestFinished(async () => {
      await restore();
    });
    await database.db.execute(sql`ALTER TABLE list_members RENAME TO gone`);
    const { statusCode, cookie } = await enter();
    await restore();

    expect(statusCode).toBe(200);
    expect((await listOf(cookie)).statusCode).toBe(404);
    expect(await memberships(account.user.id)).toEqual([]);
    expect(await memberships(guest.user.id)).toHaveLength(1);
    // PostgreSQL's "undefined_table".
    expect(failures()).toMatchObject([
      { level: 50, name: "error", code: "42P01" },
    ]);
    expect(JSON.stringify(log.lines())).not.toContain(guest.user.id);
  });
});
