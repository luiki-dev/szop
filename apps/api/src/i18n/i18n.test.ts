// What is tested: the language of the server's answers (i18n.ts), through the
// real app.
//
// Cases:
// - LNG-2.2: a refused quota, a taken name, an archived list and a name the
//   shared rules refuse answer in the request's language, whatever its weights
//   and region
// - LNG-2.2: two requests at once in two languages do not mix
// - LNG-2.2: without the header, or with a language Szop lacks, the answer is
//   in English
// - LNG-2.2: a body that comes after its headers keeps the language, which
//   `inject` does not show
// - LNG-2.2: a request refused before its route answers in its language
// - LNG-2.3: an email sent after a request comes in the request's language

import { randomUUID } from "node:crypto";
import { request } from "node:http";
import { text } from "node:stream/consumers";
import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../app.ts";
import { nextIp, sameOrigin, signIn } from "../test/auth.ts";
import { testCatalog } from "../test/catalog.ts";
import { testConfig } from "../test/config.ts";
import { useTestDatabase } from "../test/database.ts";
import { testRedis } from "../test/redis.ts";
import { fakeEmail, registerAndGetLink } from "../test/registration.ts";

describe("the language of a request", () => {
  const database = useTestDatabase();
  const fake = fakeEmail();
  let app: FastifyInstance;
  let cookie: string;

  const build = (limits = {}) =>
    buildApp({
      config: testConfig({ limits: { lists: 1, ...limits } }),
      db: database.db,
      catalog: testCatalog,
      email: fake.sender,
      redis: testRedis(),
    });

  beforeEach(async () => {
    app = build();
    cookie = await signIn(app);
  });

  afterEach(async () => {
    await app.close();
  });

  const send = async (
    method: "POST" | "PATCH",
    url: string,
    payload: object,
    language?: string,
  ) => {
    const response = await app.inject({
      method,
      url: `/api${url}`,
      headers: {
        ...sameOrigin,
        cookie,
        ...(language === undefined ? {} : { "accept-language": language }),
      },
      payload,
    });
    return response.json<{ error?: { message: string } }>().error?.message;
  };
  const newList = (language?: string) =>
    send("POST", "/lists", { id: randomUUID(), name: "Weekly" }, language);

  it("LNG-2.2: a quota, a taken name, an archived list and a shared rule answer in the request's language", async () => {
    const id = randomUUID();
    await send("POST", "/lists", { id, name: "Weekly" });

    expect(await newList("pl-PL,pl;q=0.9,en;q=0.8")).toBe(
      "Osiągnięto limit 1 list. Usuń kilka, aby zrobić miejsce.",
    );

    const unit = { name: "sack", step: 1 };
    await send("POST", "/catalog/units", { id: randomUUID(), ...unit });
    expect(
      await send(
        "POST",
        "/catalog/units",
        { id: randomUUID(), ...unit },
        "uk-UA",
      ),
    ).toBe("Одиниця «sack» уже існує.");

    await send("PATCH", `/lists/${id}`, { archived: true });
    expect(await send("PATCH", `/lists/${id}`, { name: "New" }, "pl")).toBe(
      "Ta lista jest w archiwum. Przywróć ją, aby ją zmienić.",
    );

    expect(
      await send(
        "POST",
        "/lists",
        { id: randomUUID(), name: "x".repeat(101) },
        "pl",
      ),
    ).toContain("Nazwa jest za długa (najwyżej 100 znaków)");
  });

  it("LNG-2.2: two requests at once in two languages do not mix", async () => {
    await newList();

    const answers = await Promise.all(
      ["pl", "uk", "en", "pl", "uk", "en"].map(newList),
    );

    const [polish, ukrainian, english] = answers;
    expect(polish).toMatch(/^Osiągnięto limit/);
    expect(ukrainian).toMatch(/^Досягнуто ліміту/);
    expect(english).toMatch(/^You've reached the limit/);
    expect(answers.slice(3)).toEqual(answers.slice(0, 3));
  });

  it("LNG-2.2: without the header, or with a language Szop lacks, the answer is in English", async () => {
    await newList();

    const english =
      "You've reached the limit of 1 lists. Delete some to make room.";
    expect(await newList()).toBe(english);
    expect(await newList("de-DE,de;q=0.9")).toBe(english);
  });

  it("LNG-2.2: a body that comes after its headers keeps the language", async () => {
    await newList();
    const address = await app.listen({ host: "127.0.0.1", port: 0 });
    const body = JSON.stringify({ id: randomUUID(), name: "Weekly" });

    const answer = await new Promise<string>((resolve, reject) => {
      const sent = request(
        `${address}/api/lists`,
        {
          method: "POST",
          headers: {
            ...sameOrigin,
            cookie,
            "accept-language": "pl",
            "content-type": "application/json",
            "content-length": Buffer.byteLength(body),
          },
        },
        (response) => {
          text(response).then(resolve, reject);
        },
      );
      sent.on("error", reject);
      sent.write(body.slice(0, 5));
      setTimeout(() => sent.end(body.slice(5)), 50);
    });

    expect(answer).toContain("Osiągnięto limit 1 list.");
  });

  it("LNG-2.2: a request refused before its route answers in its language", async () => {
    await app.close();
    app = build({ requests: { max: 1, seconds: 60 } });
    cookie = await signIn(app);
    await newList();

    expect(await newList("pl")).toBe(
      "Za dużo zmian naraz. Spróbuj ponownie za minutę.",
    );
  });

  it("LNG-2.3: an email sent after a request comes in the request's language", async () => {
    const before = fake.sent.length;
    await registerAndGetLink(
      app,
      fake,
      {
        name: "Ania",
        email: `${randomUUID()}@example.com`,
        password: "correct horse battery",
      },
      { ip: nextIp(), language: "pl" },
    );

    expect(fake.sent[before]?.subject).toBe(
      "Potwierdź swój adres e-mail w Szopie",
    );
  });
});
