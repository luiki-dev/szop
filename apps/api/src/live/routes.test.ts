// What is tested: GET /api/changes (routes.ts) over real connections, and who
// gets which event when lists change, on a real database and Redis.
//
// Cases:
// - SYN-1.1: a check through one instance reaches the owner's and the editor's
//   streams at another, and not a stranger's; the event holds the list's ID
// - answers 401 without a session, and has no HEAD twin
// - carries the security headers, no-store and no buffering, and pings at once
// - pings every 25 seconds and ends after 15 minutes
// - ends within a second when the app closes, also one that waits for Redis
//   then, and one asked for at that moment
// - answers 429 to a user's 11th stream, in their language; a closed one frees
//   its place, and only its own
// - one that ended by itself frees one place too
// - writes nothing more to a closed one
// - frees the place of a client that leaves before the first ping
// - cuts off a reader that is too slow and frees its place
// - SYN-1.4, SHR-3.2: a removed person gets the removal and nothing after it
// - SHR-3.2: a person who leaves gets that event and nothing after it
// - tells each person of a deleted list, also of several
// - ACC-6.3: after the owner deletes their account, its lists are 404 for
//   their people, who get the event null
// - a refused or rolled-back change announces nothing
// - with Redis away: a check answers as usual, this instance's streams get the
//   event, and one line is logged

import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { PassThrough } from "node:stream";
import type { FastifyInstance } from "fastify";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildApp, type AppDeps } from "../app.ts";
import { users } from "../db/schema.ts";
import { createRedis } from "../redis/redis.ts";
import { testCatalog } from "../test/catalog.ts";
import { openChanges, type ChangeStream } from "../test/changes.ts";
import { testConfig } from "../test/config.ts";
import { useTestDatabase } from "../test/database.ts";
import { captureLog } from "../test/log.ts";
import { redisProxy } from "../test/redis-proxy.ts";
import {
  fakeEmail,
  signInRequest,
  verifiedAccount,
} from "../test/registration.ts";
import { testRedis } from "../test/redis.ts";
import {
  addMember,
  newVisitor,
  twoWorkspaces,
  type Guest,
  type Visitor,
} from "../test/workspaces.ts";

describe("the stream of changes", () => {
  const database = useTestDatabase();
  const apps: FastifyInstance[] = [];
  let config = testConfig();
  let app: FastifyInstance;
  let ada: Guest;
  let eve: Guest;
  let bob: Visitor;
  let listId: string;
  let itemId: string;

  function start(more: Partial<AppDeps> = {}): FastifyInstance {
    const built = buildApp({
      config,
      db: database.db,
      catalog: testCatalog,
      redis: testRedis(),
      ...more,
    });
    apps.push(built);
    return built;
  }

  async function newList(name: string): Promise<string> {
    const id = randomUUID();
    const response = await ada.inject({
      method: "POST",
      url: "/api/lists",
      payload: { id, name },
    });
    expect(response.statusCode).toBe(201);
    return id;
  }

  beforeEach(async () => {
    config = testConfig();
    app = start();
    [ada, eve] = await twoWorkspaces(app, database.db, testCatalog);
    await database.db
      .update(users)
      .set({ name: "Ada", isAnonymous: false, email: "ada@live.example" })
      .where(eq(users.id, ada.user.id));
    bob = await newVisitor(app);
    listId = await newList("Party");
    await addMember(database.db, ada, listId, bob, "editor");
    itemId = randomUUID();
    await ada.inject({
      method: "POST",
      url: `/api/lists/${listId}/items`,
      payload: { id: itemId, name: "Milk" },
    });
  });

  afterEach(async () => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    for (const built of apps.splice(0)) await built.close();
  });

  const check = (who: Visitor) =>
    who.inject({
      method: "PATCH",
      url: `/api/lists/${listId}/items/${itemId}`,
      payload: { checked: true },
    });

  const rename = (id: string, name: string) =>
    ada.inject({ method: "PATCH", url: `/api/lists/${id}`, payload: { name } });

  const got = (stream: ChangeStream, expected: (string | null)[]) =>
    vi.waitFor(() => {
      expect(stream.changes()).toEqual(expected);
    });

  it("SYN-1.1: reaches the owner's and the editor's streams at another instance, not a stranger's", async () => {
    const other = start();
    const owner = await openChanges(other, ada.cookie);
    const editor = await openChanges(other, bob.cookie);
    const stranger = await openChanges(other, eve.cookie);

    expect((await check(ada)).statusCode).toBe(200);

    await got(owner, [listId]);
    await got(editor, [listId]);
    expect(owner.events.at(-1)).toEqual({
      event: "change",
      data: { list: listId },
    });
    expect(stranger.changes()).toEqual([]);
  });

  it("answers 401 without a session, and has no HEAD twin", async () => {
    const { response } = await openChanges(app);
    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({
      error: { code: "unauthorized", message: "Sign-in required" },
    });
    const head = await ada.inject({ method: "HEAD", url: "/api/changes" });
    expect(head.statusCode).toBe(404);
  });

  it("carries the security headers, no-store and no buffering, and pings at once", async () => {
    const stream = await openChanges(app, ada.cookie);

    const { headers, status } = stream.response;
    expect(status).toBe(200);
    expect(headers.get("content-type")).toBe("text/event-stream");
    expect(headers.get("cache-control")).toBe("no-store");
    expect(headers.get("connection")).toBe("close");
    expect(headers.get("x-accel-buffering")).toBe("no");
    expect(headers.get("content-security-policy")).toContain(
      "default-src 'self'",
    );
    expect(headers.get("strict-transport-security")).toContain("max-age=");
    await vi.waitFor(() => {
      expect(stream.events).toEqual([{ event: "ping", data: {} }]);
    });
  });

  it("pings every 25 seconds and ends after 15 minutes", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    const stream = await openChanges(app, ada.cookie);
    // Not vi.waitFor: it would move the faked interval on by itself.
    const pings = async (count: number) => {
      while (stream.events.length < count) {
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
      expect(stream.events).toHaveLength(count);
    };
    let over = false;
    void stream.ended.then(() => (over = true));

    await pings(1);
    await vi.advanceTimersByTimeAsync(24_999);
    expect(stream.events).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    await pings(2);
    await vi.advanceTimersByTimeAsync(15 * 60_000 - 25_000 - 1);
    await pings(36);
    expect(over).toBe(false);
    await vi.advanceTimersByTimeAsync(1);

    await stream.ended;
    expect(vi.getTimerCount()).toBe(0);
  });

  it("ends within a second when the app closes", async () => {
    const stream = await openChanges(app, ada.cookie);
    const started = Date.now();

    await app.close();
    await stream.ended;

    expect(Date.now() - started).toBeLessThan(1000);
  });

  it("ends when the app closes while it waits for Redis", async () => {
    const { alone, redis } = await withoutRedis();
    const opening = openChanges(alone, ada.cookie);
    await new Promise((done) => setTimeout(done, 200));

    await alone.close();
    const { response, ended } = await opening;
    expect(response.status).toBe(200);
    await ended;

    redis.destroy();
  });

  it("ends when it was asked for as the app began to close", async () => {
    const alone = start();
    const arrived = Promise.withResolvers<undefined>();
    const closing = Promise.withResolvers<undefined>();
    alone.addHook("onRequest", async () => {
      arrived.resolve(undefined);
      await closing.promise;
    });
    alone.addHook("preClose", (done) => {
      closing.resolve(undefined);
      done();
    });
    const opening = openChanges(alone, ada.cookie);
    await arrived.promise;

    // An open stream would hold it.
    await alone.close();
    await (
      await opening
    ).ended;
  });

  it("answers 429 to a user's 11th stream, and a closed one frees its own place only", async () => {
    const streams = [];
    for (let i = 0; i < 10; i++) {
      streams.push(await openChanges(app, ada.cookie));
    }

    const eleventh = await openChanges(app, ada.cookie, {
      "accept-language": "pl",
    });
    expect(eleventh.response.status).toBe(429);
    expect(eleventh.response.headers.get("retry-after")).not.toBeNull();
    expect(await eleventh.response.json()).toEqual({
      error: {
        code: "too_many_requests",
        message: "Za dużo zmian naraz. Spróbuj ponownie za minutę.",
      },
    });
    expect((await openChanges(app, bob.cookie)).response.status).toBe(200);

    streams[0]?.close();
    await vi.waitFor(async () => {
      expect((await openChanges(app, ada.cookie)).response.status).toBe(200);
    });
    expect((await openChanges(app, ada.cookie)).response.status).toBe(429);
  });

  it("frees one place when a stream ends by itself", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    const first = await openChanges(app, ada.cookie);
    await vi.advanceTimersByTimeAsync(60_000);
    for (let i = 0; i < 9; i++) await openChanges(app, ada.cookie);
    await vi.advanceTimersByTimeAsync(14 * 60_000);
    await first.ended;

    expect((await openChanges(app, ada.cookie)).response.status).toBe(200);
    expect((await openChanges(app, ada.cookie)).response.status).toBe(429);
  });

  it("writes nothing more to a closed stream", async () => {
    const closed = await openChanges(app, ada.cookie);
    const open = await openChanges(app, ada.cookie);
    const write = vi.spyOn(PassThrough.prototype, "write");
    closed.close();

    // Until the server has seen that the client is gone.
    await vi.waitFor(async () => {
      write.mockClear();
      open.events.length = 0;
      await check(ada);
      await got(open, [listId]);
      const changes = write.mock.calls.filter(([text]) =>
        String(text).startsWith("event: change"),
      );
      expect(changes).toHaveLength(1);
    });
  });

  // An app whose Redis has just gone: each stream waits 500 ms for its
  // subscription.
  async function withoutRedis() {
    const proxy = await redisProxy();
    const redis = createRedis(
      { ...config.redis, port: proxy.port },
      { info: () => undefined, warn: () => undefined },
    );
    await once(redis, "ready");
    const alone = start({ redis });
    const url = await alone.listen({ port: 0, host: "127.0.0.1" });
    await proxy.cut();
    return { alone, redis, url };
  }

  it("frees the place of a client that leaves before the first ping", async () => {
    const { alone, redis, url } = await withoutRedis();
    const leaving = new AbortController();
    const waiting = Array.from({ length: 10 }, () =>
      fetch(`${url}/api/changes`, {
        headers: { cookie: ada.cookie },
        signal: leaving.signal,
      }).then(
        () => "answered",
        () => "left",
      ),
    );
    await new Promise((done) => setTimeout(done, 200));
    leaving.abort();
    expect(new Set(await Promise.all(waiting))).toEqual(new Set(["left"]));

    // A place not freed would be held for 15 minutes.
    await vi.waitFor(
      async () => {
        const next = await openChanges(alone, ada.cookie);
        expect(next.response.status).toBe(200);
      },
      { timeout: 3000 },
    );
    await alone.close();
    redis.destroy();
  });

  it("cuts off a reader that is too slow and frees its place", async () => {
    for (let i = 0; i < 9; i++) await openChanges(app, ada.cookie);
    const slow = await openChanges(app, ada.cookie);
    await vi.waitFor(() => {
      expect(slow.events).toHaveLength(1);
    });
    // Only the next write to a stream says the reader is behind.
    // eslint-disable-next-line @typescript-eslint/unbound-method -- applied below
    const write = PassThrough.prototype.write;
    let told = false;
    vi.spyOn(PassThrough.prototype, "write").mockImplementation(function (
      this: PassThrough,
      ...args: Parameters<PassThrough["write"]>
    ) {
      const taken = write.apply(this, args);
      if (told || !String(args[0]).startsWith("event: change")) return taken;
      told = true;
      return false;
    });

    await check(ada);

    // One of the ten was cut off, so another may open.
    await vi.waitFor(async () => {
      expect((await openChanges(app, ada.cookie)).response.status).toBe(200);
    });
  });

  it("SYN-1.4, SHR-3.2: a removed person gets the removal and nothing after it", async () => {
    const owner = await openChanges(app, ada.cookie);
    const removed = await openChanges(app, bob.cookie);

    const response = await ada.inject({
      method: "DELETE",
      url: `/api/lists/${listId}/people/${bob.user.id}`,
      payload: {},
    });
    expect(response.statusCode).toBe(204);
    await got(removed, [listId]);
    await rename(listId, "After");

    await got(owner, [listId, listId]);
    expect(removed.changes()).toEqual([listId]);
  });

  it("SHR-3.2: a person who leaves gets that event and nothing after it", async () => {
    const owner = await openChanges(app, ada.cookie);
    const leaver = await openChanges(app, bob.cookie);

    const response = await bob.inject({
      method: "DELETE",
      url: `/api/lists/${listId}/people/me`,
      payload: {},
    });
    expect(response.statusCode).toBe(204);
    await got(leaver, [listId]);
    await rename(listId, "After");

    await got(owner, [listId, listId]);
    expect(leaver.changes()).toEqual([listId]);
  });

  it.each([
    [
      "one",
      () => ({
        method: "DELETE" as const,
        url: `/api/lists/${listId}`,
        payload: {},
      }),
    ],
    [
      "several",
      (second: string) => ({
        method: "POST" as const,
        url: "/api/lists/delete",
        payload: { ids: [listId, second] },
      }),
    ],
  ])("tells each person of a deleted list: %s", async (how, request) => {
    const second = await newList("Trip");
    const cat = await newVisitor(app);
    await addMember(database.db, ada, second, cat, "shopper");
    const owner = await openChanges(app, ada.cookie);
    const member = await openChanges(app, bob.cookie);
    const onSecond = await openChanges(app, cat.cookie);

    expect((await ada.inject(request(second))).statusCode).toBe(204);

    const list = how === "one" ? listId : null;
    await got(owner, [list]);
    await got(member, [list]);
    if (how === "several") await got(onSecond, [null]);
    else expect(onSecond.changes()).toEqual([]);
  });

  it("ACC-6.3: after the owner's account is deleted its lists are 404 for their people, who get null", async () => {
    const fake = fakeEmail();
    const mail = start({
      email: fake.sender,
      breachFetch: () => Promise.resolve(new Response("")),
    });
    const account = await verifiedAccount(mail, fake);
    const signedIn = await signInRequest(mail, account);
    const cookie = signedIn.cookies
      .map((c) => `${c.name}=${c.value}`)
      .join("; ");
    const send = (method: "POST" | "PUT", url: string, payload: object) =>
      mail.inject({
        method,
        url,
        payload,
        headers: {
          cookie,
          origin: config.appOrigin,
          "sec-fetch-site": "same-origin",
        },
      });
    const owned = randomUUID();
    await send("POST", "/api/lists", { id: owned, name: "Theirs" });
    const link = await send("PUT", `/api/lists/${owned}/links/editor`, {});
    const token = new URL(link.json<{ url: string }>().url).searchParams.get(
      "token",
    );
    await bob.inject({
      method: "POST",
      url: "/api/join",
      payload: { token, name: "Bob" },
    });
    const member = await openChanges(mail, bob.cookie);

    const response = await send("POST", "/api/account/delete", {
      password: account.password,
    });

    expect(response.statusCode).toBe(204);
    await got(member, [null]);
    const list = await bob.inject({
      method: "GET",
      url: `/api/lists/${owned}`,
    });
    expect(list.statusCode).toBe(404);
  });

  it("announces nothing for a refused or rolled-back change", async () => {
    const limited = start({
      config: { ...config, limits: { ...config.limits, itemsPerList: 2 } },
    });
    const owner = await openChanges(limited, ada.cookie);
    const through =
      (who: Visitor) => (options: Parameters<Visitor["inject"]>[0]) =>
        limited.inject({
          ...(options as object),
          headers: {
            cookie: who.cookie,
            origin: config.appOrigin,
            "sec-fetch-site": "same-origin",
          },
        });

    const refused = [
      // Over the quota: the transaction rolls back.
      await through(ada)({
        method: "POST",
        url: `/api/lists/${listId}/items/batch`,
        payload: {
          items: [
            { id: randomUUID(), name: "Bread" },
            { id: randomUUID(), name: "Eggs" },
          ],
        },
      }),
      await through(ada)({
        method: "PUT",
        url: `/api/lists/${listId}/note`,
        payload: { note: "Mine", base: "another" },
      }),
      await through(ada)({
        method: "DELETE",
        url: `/api/lists/${listId}/people/${eve.user.id}`,
      }),
      await through(eve)({ method: "DELETE", url: `/api/lists/${listId}` }),
      await through(ada)({
        method: "POST",
        url: "/api/lists/category-order",
        payload: { ids: [listId], categoryOrderId: randomUUID() },
      }),
    ];
    expect(refused.map((response) => response.statusCode)).toEqual([
      409, 409, 404, 404, 404,
    ]);
    const marker = await newList("Marker");

    await got(owner, [marker]);
  });

  it("with Redis away: a check answers as usual, this instance's streams get the event, one line is logged", async () => {
    const proxy = await redisProxy();
    const redis = createRedis(
      { ...config.redis, port: proxy.port },
      { info: () => undefined, warn: () => undefined },
    );
    await once(redis, "ready");
    const log = captureLog();
    const alone = start({
      redis,
      config: { ...config, logLevel: "info" },
      logStream: log.stream,
    });
    const owner = await openChanges(alone, ada.cookie);
    await proxy.cut();

    const started = Date.now();
    for (let i = 0; i < 2; i++) {
      const response = await alone.inject({
        method: "PATCH",
        url: `/api/lists/${listId}/items/${itemId}`,
        headers: {
          cookie: ada.cookie,
          origin: config.appOrigin,
          "sec-fetch-site": "same-origin",
        },
        payload: { checked: i === 0 },
      });
      expect(response.statusCode).toBe(200);
    }

    expect(Date.now() - started).toBeLessThan(3000);
    await got(owner, [listId, listId]);
    expect(
      log.lines().filter((line) => line.msg === "Change not published"),
    ).toHaveLength(1);
    await alone.close();
    redis.destroy();
  });
});
