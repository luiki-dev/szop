// What is tested: the language of a user: how a new one gets it, PUT
// /api/language, and the emails that follow it.
//
// Cases:
// - LNG-1.6: a guest is created with the request's language, and the session
//   says it
// - LNG-1.7: an account is created with the request's language, not its guest's
// - LNG-1.6: a choice is stored for its user alone, and an unknown one refused
// - LNG-1.6: without a session a choice answers 204 and creates nobody
// - LNG-1.7: a sign-up body cannot set the language
// - ACC-2.5: a new, an existing and a racing address answer the same language
// - LNG-2.3: the emails come in the account's language, whatever the request's,
//   and in the request's when the account has none

import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../app.ts";
import { users } from "../db/schema.ts";
import { nextIp, sameOrigin, signIn } from "../test/auth.ts";
import { testCatalog } from "../test/catalog.ts";
import { testConfig } from "../test/config.ts";
import { useTestDatabase } from "../test/database.ts";
import { testRedis } from "../test/redis.ts";
import {
  fakeEmail,
  registerAndGetLink,
  signInRequest,
  verifiedAccount,
} from "../test/registration.ts";

describe("the language of a user", () => {
  const database = useTestDatabase();
  let fake: ReturnType<typeof fakeEmail>;
  let app: FastifyInstance;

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

  const address = () => `${randomUUID()}@example.com`;
  const signUpBody = (email = address()) => ({
    name: "Ania",
    email,
    password: "correct horse battery",
  });

  const post = (
    url: string,
    payload: object,
    language: string,
    cookie?: string,
  ) =>
    app.inject({
      method: "POST",
      url,
      headers: {
        ...sameOrigin,
        "x-forwarded-for": nextIp(),
        "accept-language": language,
        ...(cookie ? { cookie } : {}),
      },
      payload,
    });

  const choose = (language: unknown, cookie?: string) =>
    app.inject({
      method: "PUT",
      url: "/api/language",
      headers: { ...sameOrigin, ...(cookie ? { cookie } : {}) },
      payload: { language },
    });

  const sessionLanguage = async (cookie: string) => {
    const response = await app.inject({
      url: "/api/auth/get-session",
      headers: { cookie },
    });
    return response.json<{ user: { language: string | null } }>().user.language;
  };

  const stored = async (email: string) => {
    const [user] = await database.db
      .select({ language: users.language })
      .from(users)
      .where(eq(users.email, email));
    return user?.language;
  };

  const cookiesOf = (response: Awaited<ReturnType<typeof post>>) =>
    response.cookies.map((c) => `${c.name}=${c.value}`).join("; ");

  it("LNG-1.6: a guest is created with the request's language, and the session says it", async () => {
    const guest = await post("/api/auth/sign-in/anonymous", {}, "pl-PL");
    expect(await sessionLanguage(cookiesOf(guest))).toBe("pl");
  });

  it("LNG-1.7: an account is created with the request's language, not its guest's", async () => {
    const guest = await signIn(app);
    const body = signUpBody();
    await post("/api/auth/sign-up/email", body, "uk", guest);
    expect(await stored(body.email)).toBe("uk");
  });

  it("LNG-1.6: a choice is stored for its user alone, and an unknown one is refused", async () => {
    const mine = await signIn(app);
    const other = await signIn(app);

    const response = await choose("pl", mine);

    expect(response.statusCode).toBe(204);
    expect(await sessionLanguage(mine)).toBe("pl");
    expect(await sessionLanguage(other)).toBe("en");
    expect((await choose("de", mine)).statusCode).toBe(400);
    expect(await sessionLanguage(mine)).toBe("pl");
  });

  it("LNG-1.6: without a session a choice answers 204 and creates nobody", async () => {
    const before = await database.db.$count(users);
    const response = await choose("pl");
    expect(response.statusCode).toBe(204);
    expect(response.headers["set-cookie"]).toBeUndefined();
    expect(await database.db.$count(users)).toBe(before);
  });

  it("LNG-1.7: a sign-up body cannot set the language", async () => {
    const body = signUpBody();
    const response = await post(
      "/api/auth/sign-up/email",
      { ...body, language: "uk" },
      "pl",
    );
    expect(response.statusCode).toBe(400);
    expect(await stored(body.email)).toBeUndefined();
  });

  it("ACC-2.5: a new, an existing and a racing address answer the same language", async () => {
    const known = await verifiedAccount(app, fake);
    const racing = signUpBody();
    const answers = await Promise.all([
      post("/api/auth/sign-up/email", signUpBody(), "pl"),
      post("/api/auth/sign-up/email", signUpBody(known.email), "pl"),
      post("/api/auth/sign-up/email", racing, "pl"),
      post("/api/auth/sign-up/email", racing, "pl"),
    ]);
    expect(
      answers.map(
        (answer) => answer.json<{ user: { language: string } }>().user.language,
      ),
    ).toEqual(["pl", "pl", "pl", "pl"]);
  });

  // The subject of the email the action sends.
  const subjectAfter = async (action: () => Promise<unknown>) => {
    const before = fake.sent.length;
    await action();
    await vi.waitFor(() => {
      expect(fake.sent.length).toBeGreaterThan(before);
    });
    return fake.sent[before]?.subject;
  };

  it("LNG-2.3: the emails come in the account's language, whatever the request's", async () => {
    const { email, password } = await verifiedAccount(app, fake);
    const cookie = cookiesOf(await signInRequest(app, { email, password }));
    await choose("pl", cookie);

    expect(
      await subjectAfter(() =>
        post("/api/auth/sign-up/email", signUpBody(email), "uk"),
      ),
    ).toBe("Masz już konto w Szopie");
    expect(
      await subjectAfter(() => post("/api/password/forgot", { email }, "uk")),
    ).toBe("Ustaw nowe hasło do Szopa");
    const newPassword = "another horse battery";
    expect(
      await subjectAfter(() =>
        post(
          "/api/account/password",
          { currentPassword: password, newPassword },
          "uk",
          cookie,
        ),
      ),
    ).toBe("Hasło do Szopa zostało zmienione");
    await post("/api/password/forgot", { email }, "uk");
    await vi.waitFor(() => {
      expect(fake.sent.at(-1)?.text).toContain("reset-password?token=");
    });
    const token = decodeURIComponent(
      /reset-password\?token=([^\s&]+)/.exec(
        fake.sent.at(-1)?.text ?? "",
      )?.[1] ?? "",
    );
    expect(
      await subjectAfter(() =>
        post("/api/password/reset", { token, password }, "uk"),
      ),
    ).toBe("Hasło do Szopa zostało zmienione");
  });

  it("LNG-2.3: a link sent again comes in the pending account's language", async () => {
    const body = signUpBody();
    await registerAndGetLink(app, fake, body, { language: "pl" });
    expect(
      await subjectAfter(() =>
        post("/api/registration/resend", { email: body.email }, "uk"),
      ),
    ).toBe("Potwierdź swój adres e-mail w Szopie");
  });

  it("LNG-2.3: an account without a language gets the request's", async () => {
    const { email } = await verifiedAccount(app, fake);
    await database.db
      .update(users)
      .set({ language: null })
      .where(eq(users.email, email));
    expect(
      await subjectAfter(() => post("/api/password/forgot", { email }, "pl")),
    ).toBe("Ustaw nowe hasło do Szopa");
  });
});
