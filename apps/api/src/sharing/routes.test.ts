// What is tested: sharing a list through the real app: the link to copy, the
// invitations by email, the people, and the limits of the invitations.
//
// Cases:
// - SHR-2.1: a link copied again is the same, with 7 new days
// - SHR-2.4: a link turned off never comes back
// - a link past its date is gone: not listed, and the next one is another
// - SHR-1.1: a guest is told that sharing needs an account, on every route but
//   leaving, for any list's ID; without a session it is 401
// - LNG-2.2: the refusals are in the request's language
// - an ID that is none is 404 and an unknown level 400, on every route
// - SHR-1.3: an invitation answers alike with and without an account
// - SHR-1.4: the email has the sender's language, address and link
// - SHR-1.4: the same address in other letters is the same invitation, sent
//   again with the new level
// - SHR-1.4: the refusals, each before the later ones
// - two invitations to one address at once end as one
// - LIM-4.13: the 21st invitation of a day is 429
// - LIM-4.13: two sendings that both fail, in either order, open and change
//   nothing, and a later one opens the same row
// - LIM-4.13: of two sendings, the one that goes out sets the link and level
// - a resend goes to the invitation it names, and keeps the level that the
//   invitation has when the letter goes out
// - of two letters that go out, the last one sets the level
// - an invitation turned off while its letter is on the way stays off, and one
//   turned off just before its letter sends none and gives the try back
// - LIM-4.13, LIM-4.14: a letter the mail service refuses counts against both
//   limits
// - LIM-4.11: Redis gone after the counting opens and changes nothing; a try
//   that can't be given back is logged, and one never counted gives none
// - LIM-4.14: the log names the app's cap
// - LIM-4.14: past the app's cap it is 503, the account keeps its try, and a
//   registration's email still goes
// - LIM-4.11: without Redis nothing is sent
// - a resend, a change or a removal of what isn't there is 404, and turning
//   off an invitation that isn't there 204
// - an invitation is turned off
// - a list of the same ID in another workspace is never touched
// - an invitation's and a person's ID of another list are not there
// - SHR-3.1, SHR-3.2: the invitations to a removed person's addresses go, and
//   the editor's ones when the person is lowered, none when raised; a guest of
//   a copied link has none
// - SHR-3.1: the owner changes a level
// - SHR-3.1: lowering deletes the copied editor link the person came by only
// - lowering takes the link before the person, as everything else does
// - SHR-3.2: removing deletes that link and leaves the other people
// - SHR-3.2: a person removed while they open another link is off the list
// - SHR-3.1: lowering a guest who is becoming an account is refused
// - SHR-3.3: a member leaves, the owner cannot; it needs a session
// - SHR-3.4: the owner sees each person's address, or none for a guest of a
//   copied link
// - SHR-3.4: the account's address is shown, and the invited one counts too
// - CON-1.2: an invitation saves the contact, and leaves one that is there
// - CON-1.2: a failed sending, and an invitation turned off meanwhile, save no
//   contact
// - LIM-1.10: with no place for a new contact no letter goes out and no try is
//   counted
// - LIM-1.10: a last place taken meanwhile leaves the invitation and logs it,
//   and two letters that go out at once share one place
// - CON-1.2: the last place is taken, and a contact that is there needs none

import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { eq } from "drizzle-orm";
import { sharingResponseSchema, shareLinkSchema } from "@szop/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildApp, type AppDeps } from "../app.ts";
import {
  contacts,
  listLinks,
  listMembers,
  lists,
  users,
  workspaces,
} from "../db/schema.ts";
import type { Email } from "../email/sender.ts";
import { testCatalog } from "../test/catalog.ts";
import { testConfig } from "../test/config.ts";
import { useTestDatabase } from "../test/database.ts";
import { untilWaiting } from "../test/locks.ts";
import { captureLog } from "../test/log.ts";
import { closedPort, testRedis, testRedisAt } from "../test/redis.ts";
import { fakeEmail, registerAndGetLink } from "../test/registration.ts";
import {
  addMember,
  newVisitor,
  twoWorkspaces,
  type Guest,
  type Visitor,
} from "../test/workspaces.ts";
import { moveMemberships } from "./move.ts";
import { readToken } from "./token.ts";

describe("sharing a list", () => {
  const database = useTestDatabase();
  let app: FastifyInstance;
  let owner: Guest;
  let other: Guest;
  let listId: string;
  let sent: Email[];
  let fail: boolean;
  const ownerEmail = "owner@example.com";

  function build(deps: Partial<AppDeps> = {}): FastifyInstance {
    return buildApp({
      config: testConfig(),
      db: database.db,
      catalog: testCatalog,
      redis: testRedis(),
      email: {
        send(message) {
          if (fail) return Promise.reject(new Error("mail service down"));
          sent.push(message);
          return Promise.resolve();
        },
      },
      ...deps,
    });
  }

  // A guest turned into an account with an address.
  async function account(
    { user }: Visitor,
    email: string,
    language: "en" | "pl" = "en",
  ) {
    await database.db
      .update(users)
      .set({ isAnonymous: false, email, name: "Ada", language })
      .where(eq(users.id, user.id));
  }

  async function ownList(archived = false): Promise<string> {
    const id = randomUUID();
    await database.db.insert(lists).values({
      workspaceId: owner.context.workspaceId,
      id,
      name: "Shared",
      archivedAt: archived ? new Date() : null,
    });
    return id;
  }

  beforeEach(async () => {
    sent = [];
    fail = false;
    app = build();
    [owner, other] = await twoWorkspaces(app, database.db, testCatalog);
    // Some tests build the app anew: the owner's requests go to the current one.
    const { cookie } = owner;
    owner.inject = (options) =>
      app.inject({
        ...options,
        headers: {
          "sec-fetch-site": "same-origin",
          cookie,
          ...options.headers,
        },
      });
    await account(owner, ownerEmail);
    listId = await ownList();
  });

  afterEach(async () => {
    await app.close();
  });

  const url = (path: string, id = listId) => `/api/lists/${id}${path}`;
  const links = () => database.db.select().from(listLinks);
  const members = () => database.db.select().from(listMembers);

  const putLink = async (role = "editor") => {
    const response = await owner.inject({
      method: "PUT",
      url: url(`/links/${role}`),
      payload: {},
    });
    expect(response.statusCode).toBe(200);
    return shareLinkSchema.parse(response.json());
  };
  const linkId = (shareUrl: string): string => {
    const token = new URL(shareUrl).searchParams.get("token") ?? "";
    return readToken(testConfig().betterAuthSecret, token) ?? "no link";
  };
  const invite = (email: string, role = "editor", id = listId) =>
    owner.inject({
      method: "POST",
      url: url("/invitations", id),
      payload: { email, role },
    });
  const sharing = async () => {
    const response = await owner.inject({
      method: "GET",
      url: url("/sharing"),
    });
    expect(response.statusCode).toBe(200);
    return sharingResponseSchema.parse(response.json());
  };
  const resend = (id: string) =>
    owner.inject({
      method: "POST",
      url: url(`/invitations/${id}/resend`),
      payload: {},
    });
  const days = (date: string | Date) =>
    Math.round((new Date(date).getTime() - Date.now()) / 86_400_000);
  const code = (response: { json(): unknown }) =>
    (response.json() as { error: { code: string } }).error.code;

  it("SHR-2.1: a link copied again is the same, with 7 new days", async () => {
    const first = await putLink();
    await database.db
      .update(listLinks)
      .set({ expiresAt: new Date(Date.now() + 1000) });
    const second = await putLink();

    expect(second.url).toBe(first.url);
    expect(second.url).toMatch(/^http:\/\/localhost\/join\?token=/);
    expect(days(second.expiresAt)).toBe(7);
    expect((await sharing()).links).toEqual([second]);
    expect((await putLink("shopper")).url).not.toBe(first.url);
  });

  it("SHR-2.4: a link turned off never comes back", async () => {
    const first = await putLink();
    const off = () =>
      owner.inject({
        method: "DELETE",
        url: url("/links/editor"),
        payload: {},
      });

    expect((await off()).statusCode).toBe(204);
    expect((await off()).statusCode).toBe(204);
    expect((await sharing()).links).toEqual([]);
    expect((await putLink()).url).not.toBe(first.url);
  });

  it("a link past its date is gone: not listed, and the next one is another", async () => {
    const first = await putLink();
    const invitation = (await invite("kuba@example.com")).json<{
      id: string;
    }>();
    await database.db.update(listLinks).set({ expiresAt: new Date() });

    expect(await sharing()).toMatchObject({ links: [], invitations: [] });
    expect((await resend(invitation.id)).statusCode).toBe(404);
    expect((await putLink()).url).not.toBe(first.url);
    const again = (await invite("kuba@example.com")).json<{ id: string }>();
    expect(again.id).not.toBe(invitation.id);
    expect(await links()).toHaveLength(2);
  });

  it("SHR-1.1: a guest is told that sharing needs an account, on every route but leaving", async () => {
    const id = randomUUID();
    const routes = [
      ["GET", "/sharing"],
      ["PUT", "/links/editor"],
      ["DELETE", "/links/editor"],
      ["POST", "/invitations"],
      ["POST", `/invitations/${id}/resend`],
      ["DELETE", `/invitations/${id}`],
      ["PATCH", `/people/${id}`],
      ["DELETE", `/people/${id}`],
    ] as const;
    const body = { email: "kuba@example.com", role: "editor" };

    for (const [method, path] of routes) {
      for (const list of [listId, randomUUID(), "nonsense"]) {
        const request = {
          method,
          url: url(path, list),
          ...(method !== "GET" && { payload: body }),
        };
        const response = await other.inject(request);
        expect(response.statusCode, `${method} ${path}`).toBe(403);
        expect(code(response)).toBe("account_required");

        const anonymous = await app.inject({
          ...request,
          headers: { "sec-fetch-site": "same-origin" },
        });
        expect(anonymous.statusCode, `${method} ${path}`).toBe(401);
        expect(anonymous.json()).toMatchObject({
          error: { code: "unauthorized", message: "Sign-in required" },
        });
      }
    }
    expect(await links()).toEqual([]);
    expect(sent).toEqual([]);
  });

  it("LNG-2.2: the refusals are in the request's language", async () => {
    const refusal = async (who: Visitor, email: string) => {
      const response = await who.inject({
        method: "POST",
        url: url("/invitations"),
        headers: { "accept-language": "pl" },
        payload: { email, role: "editor" },
      });
      return response.json<{ error: { message: string } }>().error.message;
    };
    expect(await refusal(other, "kuba@example.com")).toBe(
      "Udostępnianie wymaga konta.",
    );
    await app.close();
    app = build({
      config: testConfig({
        limits: { invitationsPerAccount: { max: 1, seconds: 3600 } },
      }),
    });
    await account(other, "member@example.com");
    await addMember(database.db, owner, listId, other, "editor");

    expect(await refusal(owner, ownerEmail)).toBe(
      "To twój adres. Wpisz adres innej osoby.",
    );
    expect(await refusal(owner, "member@example.com")).toBe(
      "Ta osoba ma już dostęp do tej listy.",
    );
    fail = true;
    expect(await refusal(owner, "kuba@example.com")).toBe(
      "Nie udało się wysłać zaproszenia. Spróbuj ponownie albo skopiuj link.",
    );
    expect(await refusal(owner, "kuba@example.com")).toBe(
      "Dziś nie wyślesz już więcej zaproszeń. Możesz skopiować link.",
    );
  });

  it("an ID that is none is 404, and an unknown level is 400", async () => {
    const id = randomUUID();
    const answer = async (
      method: "GET" | "PUT" | "POST" | "PATCH" | "DELETE",
      path: string,
      list = listId,
      role = "editor",
    ) => {
      const response = await owner.inject({
        method,
        url: url(path, list),
        ...(method !== "GET" && {
          payload: { email: "kuba@example.com", role },
        }),
      });
      return [response.statusCode, response.json<object>()] as const;
    };

    for (const [method, path] of [
      ["GET", "/sharing"],
      ["PUT", "/links/editor"],
      ["DELETE", "/links/editor"],
      ["POST", "/invitations"],
      ["POST", `/invitations/${id}/resend`],
      ["DELETE", `/invitations/${id}`],
      ["PATCH", `/people/${id}`],
      ["DELETE", `/people/${id}`],
      ["DELETE", "/people/me"],
    ] as const) {
      expect(await answer(method, path, "nonsense"), path).toMatchObject([
        404,
        { error: { code: "not_found", message: "Not found" } },
      ]);
    }
    await addMember(database.db, owner, listId, other, "shopper");
    for (const [method, path] of [
      ["PUT", "/links/owner"],
      ["DELETE", "/links/owner"],
      ["PATCH", `/people/${other.user.id}`],
    ] as const) {
      const [status] = await answer(method, path, listId, "owner");
      expect(status, `${method} ${path}`).toBe(400);
    }
    expect(await links()).toEqual([]);
    expect((await members()).map(({ role }) => role)).toEqual(["shopper"]);
  });

  it("SHR-1.3: an invitation answers alike with and without an account", async () => {
    await account(other, "kuba@example.com");

    const known = await invite("kuba@example.com");
    const unknown = await invite("nobody@example.com");

    expect(known.statusCode).toBe(201);
    expect(unknown.statusCode).toBe(201);
    expect(Object.keys(known.json())).toEqual(["id"]);
    expect(Object.keys(unknown.json())).toEqual(["id"]);
    expect(sent.map((email) => email.to)).toEqual([
      "kuba@example.com",
      "nobody@example.com",
    ]);
  });

  it("SHR-1.4: the email has the sender's language, address and link", async () => {
    await account(owner, "o'<b>@example.com", "pl");

    const response = await invite("kuba@example.com");

    const { id } = response.json<{ id: string }>();
    const [email] = sent;
    expect(email?.subject).toBe("Zaproszenie do listy w Szopie");
    expect(email?.text).toContain(
      "o'<b>@example.com udostępnia ci listę zakupów w Szopie:",
    );
    expect(email?.html).toContain("o'&lt;b&gt;@example.com");
    expect(email?.html).not.toContain("<b>@");
    const link = /http:\/\/localhost\/join\?token=\S+/.exec(email?.text ?? "");
    expect(linkId(link?.[0] ?? "")).toBe(id);
    expect(email?.text).not.toContain("Shared");
  });

  it("SHR-1.4: the same address in other letters is the same invitation, sent again with the new level", async () => {
    const first = await invite("Ada@Example.com ");
    await database.db
      .update(listLinks)
      .set({ expiresAt: new Date(Date.now() + 1000) });
    const second = await invite("ada@example.com", "shopper");

    expect(second.statusCode).toBe(201);
    expect(second.json()).toEqual(first.json());
    expect(sent.map((email) => email.to)).toEqual([
      "ada@example.com",
      "ada@example.com",
    ]);
    const { invitations } = await sharing();
    expect(invitations).toEqual([
      {
        ...first.json<{ id: string }>(),
        email: "ada@example.com",
        name: null,
        role: "shopper",
        expiresAt: expect.any(String) as string,
      },
    ]);
    expect(days(invitations[0]?.expiresAt ?? "")).toBe(7);

    await database.db.insert(contacts).values({
      workspaceId: owner.context.workspaceId,
      id: randomUUID(),
      email: "ada@example.com",
      name: "Ada",
    });
    const again = await resend(invitations[0]?.id ?? "");
    expect(again.statusCode).toBe(200);
    expect(again.json()).toEqual(first.json());
    expect(sent).toHaveLength(3);
    expect((await sharing()).invitations[0]?.name).toBe("Ada");
  });

  it("SHR-1.4: the refusals, each before the later ones", async () => {
    // One place, taken, and no tries left: every later refusal holds too.
    await app.close();
    app = build({
      config: testConfig({
        limits: {
          peoplePerList: 1,
          invitationsPerAccount: { max: 1, seconds: 3600 },
        },
      }),
    });
    const first = await newVisitor(app);
    await account(first, "member@example.com");
    expect((await invite("spent@example.com")).statusCode).toBe(201);
    await addMember(database.db, owner, listId, first, "editor");
    const archived = await ownList(true);

    const foreign = await invite(ownerEmail, "editor", randomUUID());
    expect(foreign.statusCode).toBe(404);
    const closed = await invite(ownerEmail, "editor", archived);
    expect([closed.statusCode, code(closed)]).toEqual([409, "list_archived"]);
    const own = await invite(ownerEmail.toUpperCase());
    expect([own.statusCode, code(own)]).toEqual([400, "own_address"]);
    const already = await invite("Member@Example.com");
    expect([already.statusCode, code(already)]).toEqual([
      409,
      "already_member",
    ]);
    const full = await invite("new@example.com");
    expect([full.statusCode, code(full)]).toEqual([409, "list_full"]);
    const [invitation] = (await sharing()).invitations;
    const fullAgain = await resend(invitation?.id ?? "");
    expect([fullAgain.statusCode, code(fullAgain)]).toEqual([409, "list_full"]);
    await database.db.delete(listMembers);
    const spent = await invite("new@example.com");
    expect([spent.statusCode, code(spent)]).toEqual([429, "too_many_requests"]);
    expect(sent).toHaveLength(1);
  });

  it("two invitations to one address at once end as one", async () => {
    const answers = await Promise.all([
      invite("kuba@example.com"),
      invite("kuba@example.com"),
    ]);

    expect(answers.map((answer) => answer.statusCode)).toEqual([201, 201]);
    expect(await links()).toHaveLength(1);
  });

  it("LIM-4.13: the 21st invitation of a day is 429", async () => {
    for (let n = 1; n <= 20; n++) {
      expect((await invite(`p${String(n)}@example.com`)).statusCode).toBe(201);
    }
    const [{ id } = { id: "" }] = (await sharing()).invitations;

    for (const response of [
      await invite("p21@example.com"),
      await resend(id),
    ]) {
      expect(response.statusCode).toBe(429);
      expect(response.headers["retry-after"]).toBeDefined();
    }
    expect(sent).toHaveLength(20);
    expect(await links()).toHaveLength(20);
  });

  // A letter on its way: the test says when it goes out, and when it fails.
  interface Letter {
    email: Email;
    go(): void;
    fail(): void;
  }
  async function holdLetters(): Promise<Letter[]> {
    const letters: Letter[] = [];
    await app.close();
    app = build({
      email: {
        send: (email) =>
          new Promise((resolve, reject) => {
            letters.push({
              email,
              go: resolve,
              fail: () => {
                reject(new Error("mail service down"));
              },
            });
          }),
      },
    });
    return letters;
  }
  // Starts a request, and waits until its letter is on its way.
  async function onItsWay(
    letters: Letter[],
    request: () => ReturnType<typeof invite>,
  ) {
    const before = letters.length;
    const answer = request().then((response) => response);
    await vi.waitFor(() => {
      expect(letters).toHaveLength(before + 1);
    });
    const letter = letters[before];
    if (!letter) throw new Error("No letter");
    return { ...letter, answer };
  }
  const linkIn = (email: Email): string =>
    linkId(/http:\/\/localhost\/join\?token=\S+/.exec(email.text)?.[0] ?? "");
  const invitationsOpen = async () => (await sharing()).invitations;

  const bothOrders = [
    ["the first", 0, 1],
    ["the second", 1, 0],
  ] as const;

  it.each(bothOrders)(
    "LIM-4.13: two sendings that both fail, %s first, leave no open invitation, and a later one opens the same row",
    async (_, one, two) => {
      const letters = await holdLetters();
      const both = [
        await onItsWay(letters, () => invite("kuba@example.com")),
        await onItsWay(letters, () => invite("kuba@example.com", "shopper")),
      ] as const;
      expect(await invitationsOpen()).toEqual([]);

      for (const letter of [both[one], both[two]]) {
        letter.fail();
        expect((await letter.answer).statusCode).toBe(503);
      }

      expect(await invitationsOpen()).toEqual([]);
      const [row] = await links();
      const later = await onItsWay(letters, () => invite("kuba@example.com"));
      later.go();
      expect((await later.answer).statusCode).toBe(201);
      expect(await invitationsOpen()).toMatchObject([
        { id: row?.id, role: "editor" },
      ]);
    },
  );

  it.each(bothOrders)(
    "LIM-4.13: two sendings that both fail, %s first, leave an open invitation as it was",
    async (_, one, two) => {
      expect((await invite("kuba@example.com")).statusCode).toBe(201);
      const before = await invitationsOpen();
      const letters = await holdLetters();
      const both = [
        await onItsWay(letters, () => invite("kuba@example.com", "shopper")),
        await onItsWay(letters, () => resend(before[0]?.id ?? "")),
      ] as const;
      expect(await invitationsOpen()).toEqual(before);

      for (const letter of [both[one], both[two]]) {
        letter.fail();
        expect((await letter.answer).statusCode).toBe(503);
      }

      expect(await invitationsOpen()).toEqual(before);
    },
  );

  it.each(bothOrders)(
    "LIM-4.13: of two sendings, when only %s goes out, its link works with its level",
    async (_, out, failed) => {
      const roles = ["editor", "shopper"] as const;
      for (const order of [
        [out, failed],
        [failed, out],
      ]) {
        const address = `p${String(order[0])}@example.com`;
        const letters = await holdLetters();
        const both = [
          await onItsWay(letters, () => invite(address, roles[0])),
          await onItsWay(letters, () => invite(address, roles[1])),
        ] as const;

        for (const n of order) {
          both[n][n === out ? "go" : "fail"]();
          await both[n].answer;
        }

        const open = (await invitationsOpen()).filter(
          (invitation) => invitation.email === address,
        );
        expect(open).toMatchObject([
          { id: linkIn(both[out].email), role: roles[out] },
        ]);
      }
    },
  );

  it.each(bothOrders)(
    "of two letters that go out, %s first, the last one sets the level",
    async (_, one, two) => {
      const roles = ["editor", "shopper"] as const;
      const letters = await holdLetters();
      const both = [
        await onItsWay(letters, () => invite("kuba@example.com", roles[0])),
        await onItsWay(letters, () => invite("kuba@example.com", roles[1])),
      ] as const;

      for (const letter of [both[one], both[two]]) {
        letter.go();
        expect((await letter.answer).statusCode).toBe(201);
      }

      expect(await invitationsOpen()).toMatchObject([{ role: roles[two] }]);
    },
  );

  it("a resend goes to the invitation it names, with its own level", async () => {
    await invite("kuba@example.com", "editor");
    await invite("ola@example.com", "shopper");

    for (const [email, role] of [
      ["kuba@example.com", "editor"],
      ["ola@example.com", "shopper"],
    ] as const) {
      await database.db
        .update(listLinks)
        .set({ expiresAt: new Date(Date.now() + 86_400_000) });
      const named = (await invitationsOpen()).find((i) => i.email === email);
      expect((await resend(named?.id ?? "")).statusCode).toBe(200);

      expect(sent.at(-1)?.to).toBe(email);
      const open = await invitationsOpen();
      expect(open.find((i) => i.email === email)?.role).toBe(role);
      expect(
        open.filter((i) => days(i.expiresAt) === 7).map((i) => i.email),
      ).toEqual([email]);
    }
  });

  it("a resend keeps the level that another letter set meanwhile", async () => {
    const { id } = (await invite("kuba@example.com")).json<{ id: string }>();
    const letters = await holdLetters();
    const again = await onItsWay(letters, () => resend(id));
    const lower = await onItsWay(letters, () =>
      invite("kuba@example.com", "shopper"),
    );

    for (const letter of [lower, again]) {
      letter.go();
      await letter.answer;
    }

    expect(await invitationsOpen()).toMatchObject([{ id, role: "shopper" }]);
  });

  it("an invitation turned off just before its letter sends none and gives the try back", async () => {
    await app.close();
    app = build({
      config: testConfig({
        limits: { invitationsPerAccount: { max: 2, seconds: 3600 } },
      }),
    });
    const { id } = (await invite("kuba@example.com")).json<{ id: string }>();

    const [resending] = await database.db.transaction(async (tx) => {
      await tx.delete(listLinks);
      const request = resend(id);
      await untilWaiting(database.db, 1);
      return [request];
    });

    expect((await resending).statusCode).toBe(404);
    expect(sent).toHaveLength(1);
    expect(await links()).toEqual([]);
    expect((await invite("kuba@example.com")).statusCode).toBe(201);
  });

  it("an invitation turned off while its letter is on the way stays off", async () => {
    const { id } = (await invite("kuba@example.com")).json<{ id: string }>();
    const letters = await holdLetters();

    for (const request of [() => resend(id), () => invite("new@example.com")]) {
      const letter = await onItsWay(letters, request);
      await database.db.delete(listLinks);
      letter.go();
      expect((await letter.answer).statusCode).toBe(404);
      expect(await links()).toEqual([]);
    }
  });

  it("LIM-4.13: a letter the mail service refuses counts against the account's limit", async () => {
    await app.close();
    app = build({
      config: testConfig({
        limits: { invitationsPerAccount: { max: 1, seconds: 3600 } },
      }),
    });
    fail = true;
    expect((await invite("kuba@example.com")).statusCode).toBe(503);
    fail = false;

    expect((await invite("kuba@example.com")).statusCode).toBe(429);
  });

  it("LIM-4.14: a letter the mail service refuses counts against the app's limit", async () => {
    await app.close();
    app = build({
      config: testConfig({
        limits: { invitationEmails: { max: 1, seconds: 3600 } },
      }),
    });
    fail = true;
    expect((await invite("kuba@example.com")).statusCode).toBe(503);
    fail = false;

    expect((await invite("kuba@example.com")).statusCode).toBe(503);
    expect(sent).toEqual([]);
  });

  // A Redis that stops answering at the count of all emails, which comes after
  // the row is written; or when the test says so. With `once` it only misses
  // that one count.
  function fadingRedis() {
    const state = { gone: false, at: "limit:emails", once: false };
    const real = testRedis();
    const redis = new Proxy(real, {
      get(target, property) {
        if (property === "eval") {
          return (...args: Parameters<typeof real.eval>) => {
            const here = String(args[1]?.keys?.[0]).endsWith(state.at);
            if (here && state.once) state.at = "no key";
            else if (here) state.gone = true;
            return here || state.gone
              ? Promise.reject(new Error("Redis is gone"))
              : real.eval(...args);
          };
        }
        const value: unknown = Reflect.get(target, property);
        return typeof value === "function"
          ? (value.bind(target) as unknown)
          : value;
      },
    });
    return { redis, state };
  }

  it("LIM-4.11: when Redis goes away after the counting, nothing opens or changes", async () => {
    expect((await invite("kuba@example.com")).statusCode).toBe(201);
    const before = await invitationsOpen();

    for (const email of ["kuba@example.com", "new@example.com"]) {
      await app.close();
      app = build({ redis: fadingRedis().redis });
      expect((await invite(email, "shopper")).statusCode).toBe(503);
      expect(await invitationsOpen()).toEqual(before);
    }
    expect(sent).toHaveLength(1);
  });

  it("LIM-4.11: when the mail service fails and Redis is gone at once, nothing opens", async () => {
    const { redis, state } = fadingRedis();
    state.at = "no key";
    await app.close();
    app = build({
      redis,
      email: {
        send: () => {
          state.gone = true;
          return Promise.reject(new Error("mail service down"));
        },
      },
    });

    expect((await invite("kuba@example.com")).statusCode).toBe(503);
    state.gone = false;
    expect(await invitationsOpen()).toEqual([]);
  });

  it("LIM-4.11: a try that Redis can't take back is logged", async () => {
    const { redis, state } = fadingRedis();
    state.at = "limit:invitationEmails:app";
    const log = captureLog();
    await app.close();
    app = build({
      redis,
      config: testConfig({ logLevel: "warn" }),
      logStream: log.stream,
    });

    expect((await invite("kuba@example.com")).statusCode).toBe(503);
    expect(log.lines()).toContainEqual(
      expect.objectContaining({
        msg: "Invitation try not given back",
        err: expect.objectContaining({ message: "Redis is gone" }) as object,
      }),
    );
  });

  it("LIM-4.13: a try that was not counted gives none back", async () => {
    const { redis, state } = fadingRedis();
    await app.close();
    app = build({
      redis,
      config: testConfig({
        limits: { invitationsPerAccount: { max: 2, seconds: 3600 } },
      }),
    });
    state.at = "no key";
    const statuses = [(await invite("a@example.com")).statusCode];
    state.at = `limit:invitationsPerAccount:${owner.user.id}`;
    state.once = true;
    for (const email of ["b@example.com", "c@example.com", "d@example.com"]) {
      statuses.push((await invite(email)).statusCode);
    }

    expect(statuses).toEqual([201, 503, 201, 429]);
  });

  it("LIM-4.14: the log names the app's cap", async () => {
    const log = captureLog();
    await app.close();
    app = build({
      config: testConfig({
        logLevel: "warn",
        limits: { invitationEmails: { max: 1, seconds: 3600 } },
      }),
      logStream: log.stream,
    });
    await invite("a@example.com");

    expect((await invite("b@example.com")).statusCode).toBe(503);
    expect(log.lines()).toContainEqual(
      expect.objectContaining({
        msg: "invitation not sent",
        errorName: "InvitationCapReached",
      }),
    );
  });

  it("LIM-4.14: past the app's cap it is 503, the account keeps its try, and a registration's email still goes", async () => {
    await app.close();
    const config = testConfig({
      limits: {
        invitationsPerAccount: { max: 2, seconds: 3600 },
        invitationEmails: { max: 1, seconds: 3600 },
      },
    });
    app = build({ config });
    expect((await invite("a@example.com")).statusCode).toBe(201);

    // Twice: a try that was not given back would make the second a 429.
    for (let n = 0; n < 2; n++) {
      const refused = await invite("b@example.com");
      expect([refused.statusCode, code(refused)]).toEqual([
        503,
        "invitation_not_sent",
      ]);
    }
    expect(await links()).toHaveLength(1);
    const fake = fakeEmail();
    fake.sent = sent;
    await registerAndGetLink(app, fake, {
      name: "New",
      email: "new@example.com",
      password: "correct horse battery",
    });
    expect(sent.at(-1)?.to).toBe("new@example.com");
  });

  it("LIM-4.11: without Redis nothing is sent", async () => {
    const redis = testRedisAt({ port: await closedPort() });
    await app.close();
    app = build({ redis });

    const response = await invite("kuba@example.com");

    expect([response.statusCode, code(response)]).toEqual([
      503,
      "invitation_not_sent",
    ]);
    expect(sent).toEqual([]);
    expect(await links()).toEqual([]);
    redis.destroy();
  });

  it("a resend, a change or a removal of what isn't there is 404, and turning off an invitation that isn't there 204", async () => {
    const copied = linkId((await putLink()).url);
    const send = (method: "PATCH" | "DELETE", path: string) =>
      owner.inject({ method, url: url(path), payload: { role: "shopper" } });

    for (const id of [randomUUID(), "nonsense", copied]) {
      expect((await resend(id)).statusCode).toBe(404);
      expect((await send("DELETE", `/invitations/${id}`)).statusCode).toBe(204);
    }
    for (const id of [randomUUID(), "nonsense", owner.user.id]) {
      expect((await send("PATCH", `/people/${id}`)).statusCode).toBe(404);
      expect((await send("DELETE", `/people/${id}`)).statusCode).toBe(404);
    }
    expect(await links()).toHaveLength(1);
  });

  it("an invitation is turned off", async () => {
    const { id } = (await invite("kuba@example.com")).json<{ id: string }>();

    const response = await owner.inject({
      method: "DELETE",
      url: url(`/invitations/${id}`),
      payload: {},
    });

    expect(response.statusCode).toBe(204);
    expect(await links()).toEqual([]);
  });

  // Two people who came by the copied links, one by each.
  async function joined() {
    const editorLink = linkId((await putLink("editor")).url);
    const shopperLink = linkId((await putLink("shopper")).url);
    const [first, second] = [await newVisitor(app), await newVisitor(app)];
    await addMember(database.db, owner, listId, first, "editor", {
      linkId: editorLink,
    });
    await addMember(database.db, owner, listId, second, "shopper", {
      linkId: shopperLink,
    });
    return { first, second, editorLink, shopperLink };
  }
  const change = (who: Visitor, role: string) =>
    owner.inject({
      method: "PATCH",
      url: url(`/people/${who.user.id}`),
      payload: { role },
    });
  const roles = async () =>
    Object.fromEntries((await members()).map((m) => [m.userId, m.role]));
  const linkIds = async () => (await links()).map((link) => link.id).sort();

  it("SHR-3.1: the owner changes a level, and lowering deletes the copied editor link the person came by only", async () => {
    const { first, second, editorLink, shopperLink } = await joined();

    expect((await change(second, "editor")).statusCode).toBe(204);
    expect(await linkIds()).toEqual([editorLink, shopperLink].sort());
    expect((await change(second, "shopper")).statusCode).toBe(204);
    // Came by the shopper's link: nothing to delete.
    expect(await linkIds()).toEqual([editorLink, shopperLink].sort());

    expect((await change(first, "shopper")).statusCode).toBe(204);
    expect(await linkIds()).toEqual([shopperLink]);
    expect(await roles()).toEqual({
      [first.user.id]: "shopper",
      [second.user.id]: "shopper",
    });
  });

  it("lowering takes the link before the person, as everything else does", async () => {
    const { first, editorLink } = await joined();

    const [lowering] = await database.db.transaction(async (tx) => {
      await tx
        .select()
        .from(listLinks)
        .where(eq(listLinks.id, editorLink))
        .for("update");
      const request = change(first, "shopper");
      await untilWaiting(database.db, 1);
      // Fails if the lowering holds the person already.
      await tx
        .select()
        .from(listMembers)
        .where(eq(listMembers.userId, first.user.id))
        .for("update", { noWait: true });
      return [request];
    });

    expect((await lowering).statusCode).toBe(204);
  });

  it("SHR-3.2: removing deletes that link and leaves the other people", async () => {
    const { first, second, shopperLink } = await joined();

    const response = await owner.inject({
      method: "DELETE",
      url: url(`/people/${first.user.id}`),
      payload: {},
    });

    expect(response.statusCode).toBe(204);
    expect(await linkIds()).toEqual([shopperLink]);
    expect(await roles()).toEqual({ [second.user.id]: "shopper" });
  });

  it("SHR-3.2: a person removed while they open another link is off the list", async () => {
    const { second, editorLink } = await joined();
    const { url: shareUrl } = await putLink("editor");
    const token = new URL(shareUrl).searchParams.get("token");

    const requests = await database.db.transaction(async (tx) => {
      // The joining stops here, after its lock of the list.
      await tx
        .select()
        .from(listLinks)
        .where(eq(listLinks.id, editorLink))
        .for("update");
      const joining = second.inject({
        method: "POST",
        url: "/api/join",
        payload: { token },
      });
      await untilWaiting(database.db, 1);
      const removing = owner.inject({
        method: "DELETE",
        url: url(`/people/${second.user.id}`),
        payload: {},
      });
      await untilWaiting(database.db, 2);
      return [joining, removing];
    });

    const answers = await Promise.all(requests);
    expect(answers.map(({ statusCode }) => statusCode)).toEqual([200, 204]);
    expect(Object.keys(await roles())).not.toContain(second.user.id);
  });

  it("SHR-3.1: lowering a guest who is becoming an account is refused", async () => {
    const { first, second } = await joined();

    const requests = await database.db.transaction(async (tx) => {
      // The move stops here, after its lock of the list.
      await tx
        .select()
        .from(listMembers)
        .where(eq(listMembers.userId, second.user.id))
        .for("update");
      const moving = database.db.transaction((moved) =>
        moveMemberships(moved, first.user.id, second.user.id),
      );
      await untilWaiting(database.db, 1);
      const lowering = change(first, "shopper");
      await untilWaiting(database.db, 2);
      return [lowering, moving] as const;
    });

    const [lowered] = await Promise.all(requests);
    expect(lowered.statusCode).toBe(404);
    expect(await roles()).toEqual({ [second.user.id]: "editor" });
  });

  async function invitationRow(
    email: string,
    role: "editor" | "shopper",
  ): Promise<string> {
    const [row] = await database.db
      .insert(listLinks)
      .values({
        workspaceId: owner.context.workspaceId,
        listId,
        email,
        role,
        expiresAt: new Date(Date.now() + 86_400_000),
      })
      .returning({ id: listLinks.id });
    return row?.id ?? "";
  }
  const addresses = async () =>
    (await links()).map((link) => link.email).sort();

  it("SHR-3.1, SHR-3.2: lowering turns off the editor's invitations to the person's addresses, removal all of them", async () => {
    await account(other, "account@example.com");
    await addMember(database.db, owner, listId, other, "editor", {
      invitedEmail: "invited@example.com",
    });
    await invitationRow("account@example.com", "editor");
    await invitationRow("invited@example.com", "shopper");
    await invitationRow("kuba@example.com", "editor");

    expect((await change(other, "shopper")).statusCode).toBe(204);
    expect(await addresses()).toEqual([
      "invited@example.com",
      "kuba@example.com",
    ]);
    await invitationRow("account@example.com", "shopper");
    const response = await owner.inject({
      method: "DELETE",
      url: url(`/people/${other.user.id}`),
      payload: {},
    });
    expect(response.statusCode).toBe(204);
    expect(await addresses()).toEqual(["kuba@example.com"]);
  });

  it("SHR-3.1: raising a level leaves the person's invitations and link", async () => {
    const link = linkId((await putLink("editor")).url);
    await account(other, "account@example.com");
    await addMember(database.db, owner, listId, other, "shopper", {
      linkId: link,
    });
    const invitation = await invitationRow("account@example.com", "editor");

    expect((await change(other, "editor")).statusCode).toBe(204);

    expect(await linkIds()).toEqual([link, invitation].sort());
  });

  it("SHR-3.2: removing a guest of a copied link leaves the invitations", async () => {
    const { first } = await joined();
    await invitationRow("kuba@example.com", "editor");

    await change(first, "shopper");
    await owner.inject({
      method: "DELETE",
      url: url(`/people/${first.user.id}`),
      payload: {},
    });

    expect(await addresses()).toContain("kuba@example.com");
  });

  const remove = async (path: string) =>
    (await owner.inject({ method: "DELETE", url: url(path), payload: {} }))
      .statusCode;

  it("a list of the same ID in another workspace is never touched", async () => {
    await account(other, "other@example.com");
    const { workspaceId } = other.context;
    await database.db
      .insert(lists)
      .values({ workspaceId, id: listId, name: "Theirs" });
    const [theirs] = await database.db
      .insert(listLinks)
      .values({
        workspaceId,
        listId,
        role: "editor",
        expiresAt: new Date(Date.now() + 86_400_000),
      })
      .returning({ id: listLinks.id });
    const guest = await newVisitor(app);
    await addMember(database.db, other, listId, guest, "editor", {
      linkId: theirs?.id,
    });

    expect(await sharing()).toMatchObject({
      people: [{ id: owner.user.id }],
      links: [],
    });
    expect(linkId((await putLink()).url)).not.toBe(theirs?.id);
    expect((await change(guest, "shopper")).statusCode).toBe(404);
    expect(await remove("/links/editor")).toBe(204);
    expect(await remove(`/people/${guest.user.id}`)).toBe(404);

    expect(await linkIds()).toEqual([theirs?.id]);
    expect(await roles()).toEqual({ [guest.user.id]: "editor" });
  });

  it("an invitation's and a person's ID of another list are not there", async () => {
    const first = listId;
    listId = await ownList();
    const id = await invitationRow("kuba@example.com", "editor");
    const guest = await newVisitor(app);
    await addMember(database.db, owner, listId, guest, "editor");
    listId = first;

    expect((await resend(id)).statusCode).toBe(404);
    expect((await change(guest, "shopper")).statusCode).toBe(404);
    expect(await remove(`/invitations/${id}`)).toBe(204);
    expect(await remove(`/people/${guest.user.id}`)).toBe(404);
    expect(await linkIds()).toEqual([id]);
    expect(await roles()).toEqual({ [guest.user.id]: "editor" });
  });

  it("SHR-3.3: a member leaves, the owner cannot", async () => {
    const { first, second, editorLink, shopperLink } = await joined();
    const leave = (who: Visitor) =>
      who.inject({ method: "DELETE", url: url("/people/me"), payload: {} });

    expect((await leave(owner)).statusCode).toBe(403);
    expect((await leave(first)).statusCode).toBe(204);
    expect(await roles()).toEqual({ [second.user.id]: "shopper" });
    const anonymous = await app.inject({
      method: "DELETE",
      url: url("/people/me"),
      headers: { "sec-fetch-site": "same-origin" },
    });
    expect(anonymous.statusCode).toBe(401);
    expect(anonymous.json()).toMatchObject({
      error: { code: "unauthorized", message: "Sign-in required" },
    });
    // Leaving is not being removed: the link stays.
    expect(await linkIds()).toEqual([editorLink, shopperLink].sort());
  });

  it("SHR-3.4: the owner sees each person's address, or none for a guest of a copied link", async () => {
    const [byAccount, byLetter, byLink] = [
      await newVisitor(app),
      await newVisitor(app),
      await newVisitor(app),
    ];
    await account(byAccount, "account@example.com");
    await addMember(database.db, owner, listId, byAccount, "editor");
    await addMember(database.db, owner, listId, byLetter, "editor", {
      invitedEmail: "letter@example.com",
    });
    await addMember(database.db, owner, listId, byLink, "shopper");

    const { people } = await sharing();

    expect(Object.fromEntries(people.map((p) => [p.id, p.address]))).toEqual({
      [owner.user.id]: ownerEmail,
      [byAccount.user.id]: "account@example.com",
      [byLetter.user.id]: "letter@example.com",
      [byLink.user.id]: null,
    });
    expect(people[0]).toMatchObject({ id: owner.user.id, you: true });
    // Every one but the two accounts typed their own name (CON-1.2).
    expect(people.filter((p) => p.guest).map((p) => p.id)).toEqual(
      people
        .map((p) => p.id)
        .filter((id) => id === byLetter.user.id || id === byLink.user.id),
    );
  });

  it("SHR-3.4: the account's address is shown, and the invited one counts too", async () => {
    await account(other, "account@example.com");
    await addMember(database.db, owner, listId, other, "editor", {
      invitedEmail: "invited@example.com",
    });

    expect((await sharing()).people[1]?.address).toBe("account@example.com");
    for (const email of ["account@example.com", "invited@example.com"]) {
      const response = await invite(email);
      expect([response.statusCode, code(response)]).toEqual([
        409,
        "already_member",
      ]);
    }
  });

  const withContact = (email: string, name: string | null = "Kuba") =>
    owner.inject({
      method: "POST",
      url: url("/invitations"),
      payload: {
        email,
        role: "editor",
        contact: { id: randomUUID(), name },
      },
    });
  const saved = async () =>
    (await database.db.select().from(contacts))
      .map(({ email, name }) => [email, name])
      .sort();
  const fillContacts = (count: number) =>
    database.db.insert(contacts).values(
      Array.from({ length: count }, (_, i) => ({
        workspaceId: owner.context.workspaceId,
        id: randomUUID(),
        email: `p${i.toString()}@example.com`,
      })),
    );
  // An app whose letters run `meanwhile` while they are on their way.
  async function sendingWith(
    meanwhile: () => Promise<unknown>,
    deps: Partial<AppDeps> = {},
  ) {
    await app.close();
    app = build({
      ...deps,
      email: {
        async send(message) {
          await meanwhile();
          sent.push(message);
        },
      },
    });
  }

  it("CON-1.2: an invitation saves the contact, and leaves one that is there", async () => {
    expect((await withContact("Kuba@Example.com")).statusCode).toBe(201);
    expect((await withContact("ola@example.com", " ")).statusCode).toBe(201);
    expect((await withContact("kuba@example.com", "Jakub")).statusCode).toBe(
      201,
    );
    expect((await invite("ela@example.com")).statusCode).toBe(201);

    expect(await saved()).toEqual([
      ["kuba@example.com", "Kuba"],
      ["ola@example.com", null],
    ]);
  });

  it("CON-1.2: a failed sending, and an invitation turned off meanwhile, save no contact", async () => {
    fail = true;
    expect((await withContact("kuba@example.com")).statusCode).toBe(503);
    expect(await saved()).toEqual([]);

    await sendingWith(() => database.db.delete(listLinks));
    expect((await withContact("kuba@example.com")).statusCode).toBe(404);
    expect(await saved()).toEqual([]);
  });

  it("LIM-1.10: with no place for a new contact no letter goes out and no try is counted", async () => {
    await app.close();
    app = build({
      config: testConfig({
        limits: { invitationsPerAccount: { max: 2, seconds: 3600 } },
      }),
    });
    await fillContacts(200);

    const response = await withContact("kuba@example.com");
    expect(response.statusCode).toBe(409);
    expect(code(response)).toBe("quota_exceeded");
    expect(sent).toHaveLength(0);
    expect(await links()).toHaveLength(0);

    // Without the contact, and to an address that is one, it goes: both tries
    // are still there.
    expect((await invite("kuba@example.com")).statusCode).toBe(201);
    expect((await withContact("p0@example.com")).statusCode).toBe(201);
    expect(await saved()).toHaveLength(200);
  });

  it("LIM-1.10: a last place taken meanwhile leaves the invitation and logs it", async () => {
    await fillContacts(199);
    const log = captureLog();
    await sendingWith(
      () =>
        database.db.insert(contacts).values({
          workspaceId: owner.context.workspaceId,
          id: randomUUID(),
          email: "last@example.com",
        }),
      { logStream: log.stream, config: { ...testConfig(), logLevel: "info" } },
    );

    expect((await withContact("kuba@example.com")).statusCode).toBe(201);

    expect(await saved()).toHaveLength(200);
    expect((await sharing()).invitations).toHaveLength(1);
    expect(
      log.lines().filter((line) => line.msg === "contact not saved"),
    ).toHaveLength(1);
  });

  it("LIM-1.10: two letters that go out at once share the last place", async () => {
    await fillContacts(199);
    const letters = await holdLetters();
    const both = [
      await onItsWay(letters, () => withContact("kuba@example.com")),
      await onItsWay(letters, () => withContact("ola@example.com")),
    ] as const;

    const answers = await database.db.transaction(async (tx) => {
      await tx
        .select()
        .from(workspaces)
        .where(eq(workspaces.id, owner.context.workspaceId))
        .for("update");
      for (const letter of both) letter.go();
      await untilWaiting(database.db, 2);
      return both.map(({ answer }) => answer);
    });

    for (const answer of answers) expect((await answer).statusCode).toBe(201);
    expect(await saved()).toHaveLength(200);
  });

  it("CON-1.2: the last place is taken, and a contact that is there needs none", async () => {
    await fillContacts(199);
    const log = captureLog();
    await app.close();
    app = build({
      logStream: log.stream,
      config: testConfig({ logLevel: "info" }),
    });

    expect((await withContact("kuba@example.com")).statusCode).toBe(201);
    expect((await withContact("p0@example.com")).statusCode).toBe(201);

    expect(await saved()).toHaveLength(200);
    expect(log.lines().map((line) => line.msg)).not.toContain(
      "contact not saved",
    );
  });
});
