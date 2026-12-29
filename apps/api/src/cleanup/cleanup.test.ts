// What is tested: the cleanup of guests, unconfirmed accounts, ended sessions
// and expired links (cleanup.ts), on a real database. The clock is the `now`
// it is given and rows with moved dates; only the hourly timer is a fake.
//
// Cases:
// - cleanUp:
//   - ACC-7.2: a guest whose session ended goes with everything in the
//     workspace, and another guest's stays
//   - ACC-7.2: a converted guest goes too, and the account keeps the lists
//   - ACC-7.2: a guest of eight days with a session stays, and so does one
//     created a minute ago without any
//   - ACC-7.2: a guest that an account's session remembers stays until that
//     one has ended too; the account stays
//   - ACC-7.2: a guest who opened the app two days or 23 hours after the
//     sign-in stays for 30 days and goes after 31
//   - ACC-7.2: a guest whose session is being renewed at that moment stays
//   - ACC-8.1: an unconfirmed account goes after 7 days; a younger and a
//     confirmed one stay, and so does a user of an unknown kind
//   - ACC-8.1: an account being confirmed at that moment stays
//   - ended sessions and expired verifications go, valid ones stay
//   - SHR-2.4: a list's link past its date goes; an open one stays, and one
//     written less than an hour ago
//   - ACC-7.2: a guest who goes leaves the lists shared with them
//   - ADR 0036, decision 9: deletes nothing while another one holds the lock
//   - ADR 0036, decision 9: of two at once only one counts the rows
// - startCleanup:
//   - runs at once and after each hour, and logs the counts
//   - ACC-7.2: without a clock of its own it cleans by the real time
//   - ADR 0036, decision 9: logs no counts while another one holds the lock
//   - logs a failed run by its code, without the message, and runs again
//     after an hour
//   - logs the message of a failure without a code: a lost connection
//   - starts no second run beside a slow one, and the stop waits for it and
//     ends the schedule

import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  onTestFinished,
} from "vitest";
import type { Executor } from "../access/workspace.ts";
import { buildApp } from "../app.ts";
import {
  listLinks,
  listMembers,
  lists,
  sessions,
  users,
  verifications,
  workspaces,
} from "../db/schema.ts";
import { sameOrigin, signIn } from "../test/auth.ts";
import { testCatalog } from "../test/catalog.ts";
import { testConfig } from "../test/config.ts";
import { useTestDatabase } from "../test/database.ts";
import { guestThenAccount } from "../test/guest-then-account.ts";
import { testRedis } from "../test/redis.ts";
import { fakeEmail, verifiedAccount } from "../test/registration.ts";
import { cleanUp, cleanupLockKey, startCleanup } from "./cleanup.ts";

const minute = 60 * 1000;
const hour = 60 * minute;
const day = 24 * hour;
const nothing = {
  guests: 0,
  accounts: 0,
  sessions: 0,
  links: 0,
  shareLinks: 0,
};

// The date this many milliseconds from now; a negative number is the past.
const at = (ms: number) => new Date(Date.now() + ms);

const database = useTestDatabase();

async function addUser(
  values: Partial<typeof users.$inferInsert> = {},
): Promise<string> {
  const [row] = await database.db
    .insert(users)
    .values({ name: "Ania", email: `${randomUUID()}@example.com`, ...values })
    .returning({ id: users.id });
  return row?.id ?? "";
}

const addGuest = (age: number) =>
  addUser({ isAnonymous: true, createdAt: at(-age) });

async function addSession(
  userId: string,
  endsIn: number,
  guestUserId?: string,
): Promise<string> {
  const token = randomUUID();
  await database.db
    .insert(sessions)
    .values({ userId, guestUserId, token, expiresAt: at(endsIn) });
  return token;
}

const userIds = async () =>
  (await database.db.select({ id: users.id }).from(users))
    .map(({ id }) => id)
    .sort();

// Not vi.waitFor: with fake timers it moves the clock at every check.
async function until(check: () => boolean | Promise<boolean>): Promise<void> {
  while (!(await check())) await new Promise((next) => setTimeout(next, 10));
}

const aQueryWaitsForALock = async () =>
  (
    await database.db.execute(
      sql`SELECT 1 FROM pg_stat_activity
        WHERE wait_event_type = 'Lock' AND datname = current_database()`,
    )
  ).rows.length > 0;

// What the cleanup answers when it meets a change that is not yet committed.
async function cleanUpDuring(change: (tx: Executor) => Promise<unknown>) {
  let cleaning: ReturnType<typeof cleanUp> | undefined;
  await database.db.transaction(async (tx) => {
    await change(tx);
    cleaning = cleanUp(database.db, new Date());
    await until(aQueryWaitsForALock);
  });
  return cleaning;
}

describe("cleanUp", () => {
  let app: FastifyInstance;
  let fake: ReturnType<typeof fakeEmail>;

  beforeEach(() => {
    fake = fakeEmail();
    app = buildApp({
      config: testConfig(),
      db: database.db,
      catalog: testCatalog,
      email: fake.sender,
      breachFetch: () => Promise.resolve(new Response("")),
      redis: testRedis(),
    });
  });

  afterEach(async () => {
    await app.close();
  });

  // A guest with a row in every table that hangs on a workspace.
  async function guestWithData() {
    const cookie = await signIn(app);
    const listId = randomUUID();
    const steps: [string, object][] = [
      ["/api/lists", { id: listId, name: "Groceries" }],
      [`/api/lists/${listId}/items`, { id: randomUUID(), name: "Bread" }],
      [
        "/api/templates",
        { id: randomUUID(), name: "Weekly", sourceListId: listId },
      ],
      ["/api/catalog/orders", { id: randomUUID(), name: "Corner shop" }],
    ];
    for (const [url, payload] of steps) {
      const response = await app.inject({
        method: "POST",
        url,
        headers: { ...sameOrigin, cookie },
        payload,
      });
      expect(response.statusCode).toBe(201);
    }
    const [owner] = await database.db
      .select({ userId: workspaces.userId, workspaceId: workspaces.id })
      .from(lists)
      .innerJoin(workspaces, eq(workspaces.id, lists.workspaceId))
      .where(eq(lists.id, listId));
    if (!owner) throw new Error("The guest has no workspace");
    return { cookie, listId, ...owner };
  }

  // How many rows each table with a workspace_id has for the workspace. The
  // tables are read from the database, so a later one is here too.
  async function rowsOf(workspaceId: string): Promise<Record<string, number>> {
    const tables = await database.db.execute<{ name: string }>(
      sql`SELECT table_name AS name FROM information_schema.columns
        WHERE table_schema = 'public' AND column_name = 'workspace_id'`,
    );
    const found: Record<string, number> = {};
    for (const { name } of tables.rows) {
      const { rows } = await database.db.execute<{ n: number }>(
        sql`SELECT count(*)::int AS n FROM ${sql.identifier(name)}
          WHERE workspace_id = ${workspaceId}`,
      );
      found[name] = rows[0]?.n ?? 0;
    }
    return found;
  }

  const endSessionsOf = (userId: string) =>
    database.db
      .update(sessions)
      .set({ expiresAt: at(-minute) })
      .where(eq(sessions.userId, userId));

  const makeOld = (userId: string) =>
    database.db
      .update(users)
      .set({ createdAt: at(-40 * day) })
      .where(eq(users.id, userId));

  it("ACC-7.2: a guest whose session ended goes with everything in the workspace, and another guest's stays", async () => {
    const gone = await guestWithData();
    const kept = await guestWithData();
    await makeOld(gone.userId);
    await makeOld(kept.userId);
    await endSessionsOf(gone.userId);
    const before = await rowsOf(gone.workspaceId);
    expect(before).toMatchObject({
      lists: 1,
      list_items: 1,
      templates: 1,
      template_items: 1,
      category_orders: 1,
    });
    const keptBefore = await rowsOf(kept.workspaceId);

    expect(await cleanUp(database.db, new Date())).toEqual({
      ...nothing,
      guests: 1,
      sessions: 1,
    });

    expect(await userIds()).toEqual([kept.userId]);
    expect(await rowsOf(gone.workspaceId)).toEqual(
      Object.fromEntries(Object.keys(before).map((name) => [name, 0])),
    );
    expect(await rowsOf(kept.workspaceId)).toEqual(keptBefore);
    expect(await database.db.$count(workspaces)).toBe(1);
  });

  it("ACC-7.2: a converted guest goes too, and the account keeps the lists", async () => {
    const { cookie, listId, userId: guest } = await guestWithData();
    const { email } = await verifiedAccount(app, fake, { cookie });
    const [account] = await database.db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email));
    // What the confirmation does when the registration asked for the lists.
    await database.db
      .update(workspaces)
      .set({ userId: account?.id })
      .where(eq(workspaces.userId, guest));
    const [converted] = await database.db
      .select({ at: users.convertedAt })
      .from(users)
      .where(eq(users.id, guest));
    expect(converted?.at).toBeInstanceOf(Date);
    await makeOld(guest);
    await endSessionsOf(guest);

    expect(await cleanUp(database.db, new Date())).toMatchObject({ guests: 1 });

    expect(await userIds()).toEqual([account?.id]);
    expect(await database.db.select({ id: lists.id }).from(lists)).toEqual([
      { id: listId },
    ]);
  });

  it("ACC-7.2: a guest of eight days with a session stays, and so does one created a minute ago without any", async () => {
    const guest = await addGuest(8 * day);
    await addSession(guest, hour);
    const fresh = await addGuest(minute);

    expect(await cleanUp(database.db, new Date())).toEqual(nothing);

    expect(await userIds()).toEqual([guest, fresh].sort());
  });

  it("ACC-7.2: a guest that an account's session remembers stays until that one has ended too; the account stays", async () => {
    const { guest, account } = await guestThenAccount(app, database.db, fake);
    await makeOld(guest.userId);
    await endSessionsOf(guest.userId);

    expect(await cleanUp(database.db, new Date())).toEqual({
      ...nothing,
      sessions: 1,
    });
    expect(await database.db.$count(lists)).toBe(guest.listIds.length);

    await database.db.update(sessions).set({ expiresAt: at(-minute) });
    expect(await cleanUp(database.db, new Date())).toMatchObject({ guests: 1 });
    expect(await database.db.$count(lists)).toBe(0);
    expect(
      await database.db.select({ email: users.email }).from(users),
    ).toEqual([{ email: account.email }]);
  });

  // Better Auth renews a session at most once a day, so an opening on the same
  // day leaves the date where it was.
  it.each([
    { when: "two days", age: 2 * day, endsIn: 31 * day },
    { when: "23 hours", age: 23 * hour, endsIn: 30 * day + hour },
  ])(
    "ACC-7.2: a guest who opened the app $when after the sign-in stays for 30 days and goes after 31",
    async ({ age, endsIn }) => {
      const { cookie, userId } = await guestWithData();
      await database.db.update(sessions).set({
        expiresAt: sql`${sessions.expiresAt} - ${age} * interval '1 ms'`,
      });

      const opened = await app.inject({
        method: "GET",
        url: "/api/lists",
        headers: { cookie },
      });

      expect(opened.statusCode).toBe(200);
      const [session] = await database.db.select().from(sessions);
      expect(
        Math.abs((session?.expiresAt.getTime() ?? 0) - at(endsIn).getTime()),
      ).toBeLessThan(minute);
      expect(await cleanUp(database.db, at(30 * day))).toEqual(nothing);
      expect(await userIds()).toEqual([userId]);
      expect(await cleanUp(database.db, at(31 * day + minute))).toEqual({
        ...nothing,
        guests: 1,
        sessions: 1,
      });
      expect(await userIds()).toEqual([]);
    },
  );

  it("ACC-7.2: a guest whose session is being renewed at that moment stays", async () => {
    const guest = await addGuest(40 * day);
    await addSession(guest, -minute);

    const cleaned = await cleanUpDuring((tx) =>
      tx.update(sessions).set({ expiresAt: at(31 * day) }),
    );

    expect(cleaned).toEqual(nothing);
    expect(await userIds()).toEqual([guest]);
  });

  it("ACC-8.1: an unconfirmed account goes after 7 days; a younger and a confirmed one stay, and so does a user of an unknown kind", async () => {
    await addUser({ createdAt: at(-7 * day - minute) });
    const kept = [
      await addUser({ createdAt: at(-6 * day) }),
      await addUser({ createdAt: at(-40 * day), emailVerified: true }),
      await addUser({ createdAt: at(-40 * day), isAnonymous: null }),
    ];

    expect(await cleanUp(database.db, new Date())).toEqual({
      ...nothing,
      accounts: 1,
    });

    expect(await userIds()).toEqual(kept.sort());
  });

  it("ACC-8.1: an account being confirmed at that moment stays", async () => {
    const account = await addUser({ createdAt: at(-8 * day) });

    const cleaned = await cleanUpDuring((tx) =>
      tx.update(users).set({ emailVerified: true }),
    );

    expect(cleaned).toEqual(nothing);
    expect(await userIds()).toEqual([account]);
  });

  it("ended sessions and expired verifications go, valid ones stay", async () => {
    const account = await addUser({ emailVerified: true });
    await addSession(account, -minute);
    const token = await addSession(account, minute);
    await database.db.insert(verifications).values([
      { identifier: "expired", value: account, expiresAt: at(-minute) },
      { identifier: "valid", value: account, expiresAt: at(minute) },
    ]);

    expect(await cleanUp(database.db, new Date())).toEqual({
      ...nothing,
      sessions: 1,
      links: 1,
    });

    expect(
      await database.db.select({ token: sessions.token }).from(sessions),
    ).toEqual([{ token }]);
    expect(
      await database.db
        .select({ identifier: verifications.identifier })
        .from(verifications),
    ).toEqual([{ identifier: "valid" }]);
  });

  it("SHR-2.4: a list's link past its date goes; an open one stays, and one written less than an hour ago", async () => {
    const { workspaceId, listId } = await guestWithData();
    const link = (email: string, expiresAt: Date, updatedAt: Date) => ({
      workspaceId,
      listId,
      role: "editor" as const,
      email,
      createdAt: updatedAt,
      expiresAt,
      updatedAt,
    });
    const long = at(-hour - minute);
    const lately = at(-hour + minute);
    await database.db
      .insert(listLinks)
      .values([
        link("ended@example.com", at(-minute), long),
        link("never-opened@example.com", long, long),
        link("open@example.com", at(minute), long),
        link("being-sent@example.com", lately, lately),
      ]);

    expect(await cleanUp(database.db, new Date())).toEqual({
      ...nothing,
      shareLinks: 2,
    });

    const left = await database.db
      .select({ email: listLinks.email })
      .from(listLinks);
    expect(left.map(({ email }) => email).sort()).toEqual([
      "being-sent@example.com",
      "open@example.com",
    ]);
  });

  it("ACC-7.2: a guest who goes leaves the lists shared with them", async () => {
    const { workspaceId, listId } = await guestWithData();
    const gone = await addGuest(40 * day);
    const kept = await addGuest(40 * day);
    await addSession(kept, hour);
    for (const userId of [gone, kept]) {
      await database.db
        .insert(listMembers)
        .values({ userId, workspaceId, listId, role: "editor" });
    }

    expect(await cleanUp(database.db, new Date())).toEqual({
      ...nothing,
      guests: 1,
    });

    expect(
      await database.db
        .select({ userId: listMembers.userId })
        .from(listMembers),
    ).toEqual([{ userId: kept }]);
  });

  it("ADR 0036, decision 9: deletes nothing while another one holds the lock", async () => {
    await addGuest(40 * day);
    await database.db.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT pg_advisory_xact_lock(${cleanupLockKey.toString()})`,
      );

      expect(await cleanUp(database.db, new Date())).toBeNull();
      expect(await userIds()).toHaveLength(1);
    });

    expect(await cleanUp(database.db, new Date())).toMatchObject({ guests: 1 });
  });

  it("ADR 0036, decision 9: of two at once only one counts the rows", async () => {
    await addGuest(40 * day);
    await addGuest(40 * day);

    const cleaned = await Promise.all([
      cleanUp(database.db, new Date()),
      cleanUp(database.db, new Date()),
    ]);

    expect(cleaned.map((one) => one?.guests ?? 0).sort()).toEqual([0, 2]);
    expect(await userIds()).toEqual([]);
  });
});

describe("startCleanup", () => {
  const now = vi.fn(() => new Date());
  const log = { info: vi.fn(), warn: vi.fn() };
  let stop: () => Promise<void>;

  const start = () => {
    stop = startCleanup({ db: database.db, log, now });
  };
  const logged = (line: "info" | "warn", times: number) =>
    until(() => log[line].mock.calls.length === times);

  beforeEach(() => {
    vi.clearAllMocks();
    // Only the schedule: the database's client needs the other timers.
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
  });

  afterEach(async () => {
    await stop();
    vi.useRealTimers();
  });

  it("runs at once and after each hour, and logs the counts", async () => {
    await addGuest(40 * day);

    start();
    await logged("info", 1);
    vi.advanceTimersByTime(hour - 1);
    expect(now).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    await logged("info", 2);
    vi.advanceTimersByTime(hour);
    await logged("info", 3);

    expect(now).toHaveBeenCalledTimes(3);
    expect(log.info.mock.calls).toEqual([
      [{ ...nothing, guests: 1 }, "cleanup done"],
      [nothing, "cleanup done"],
      [nothing, "cleanup done"],
    ]);
    expect(log.warn).not.toHaveBeenCalled();
  });

  it("ACC-7.2: without a clock of its own it cleans by the real time", async () => {
    await addGuest(40 * day);

    stop = startCleanup({ db: database.db, log });
    await logged("info", 1);

    expect(await userIds()).toEqual([]);
  });

  it("ADR 0036, decision 9: logs no counts while another one holds the lock", async () => {
    await database.db.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT pg_advisory_xact_lock(${cleanupLockKey.toString()})`,
      );
      start();
      // Waits for the run in progress.
      await stop();
    });

    expect(log.info).not.toHaveBeenCalled();
    expect(log.warn).not.toHaveBeenCalled();
  });

  it("logs a failed run by its code, without the message, and runs again after an hour", async () => {
    // Not a `finally`: a test that times out never reaches it.
    onTestFinished(async () => {
      await database.db.execute(
        sql`ALTER TABLE IF EXISTS gone RENAME TO sessions`,
      );
    });
    await database.db.execute(sql`ALTER TABLE sessions RENAME TO gone`);
    start();
    await logged("warn", 1);
    await database.db.execute(sql`ALTER TABLE gone RENAME TO sessions`);
    // PostgreSQL's "undefined_table".
    expect(log.warn.mock.calls).toEqual([
      [{ name: "error", code: "42P01" }, "cleanup failed"],
    ]);
    expect(log.info).not.toHaveBeenCalled();

    vi.advanceTimersByTime(hour);
    await logged("info", 1);
    expect(log.warn).toHaveBeenCalledTimes(1);
  });

  it("logs the message of a failure without a code: a lost connection", async () => {
    await addSession(await addUser({ emailVerified: true }), -minute);

    await database.db.transaction(async (tx) => {
      await tx.select().from(sessions).for("update");
      start();
      await until(aQueryWaitsForALock);
      await tx.execute(
        sql`SELECT pg_terminate_backend(pid) FROM pg_stat_activity
          WHERE wait_event_type = 'Lock' AND datname = current_database()`,
      );
      await logged("warn", 1);
    });

    // The driver has two texts for it, by whether the rollback was sent.
    expect(log.warn.mock.calls).toEqual([
      [
        {
          name: "Error",
          reason: expect.stringMatching(/connection/i) as string,
        },
        "cleanup failed",
      ],
    ]);
  });

  it("starts no second run beside a slow one, and the stop waits for it and ends the schedule", async () => {
    await addSession(await addUser({ emailVerified: true }), -minute);
    const ends: string[] = [];
    log.info.mockImplementationOnce(() => ends.push("run"));
    let stopping: Promise<unknown> | undefined;

    await database.db.transaction(async (tx) => {
      await tx.select().from(sessions).for("update");
      start();
      await until(aQueryWaitsForALock);
      vi.advanceTimersByTime(2 * hour);
      stopping = stop().then(() => ends.push("stop"));
    });
    await stopping;
    vi.advanceTimersByTime(2 * hour);

    expect(ends).toEqual(["run", "stop"]);
    expect(now).toHaveBeenCalledTimes(1);
  });
});
