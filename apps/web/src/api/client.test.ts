// What is tested: the other calls to the API (client.ts): guest sign-in, the
// time limit and errors. The API is faked.
//
// Cases:
// - getHealth:
//   - names the status it did not expect
// - APP-5.2: IDs in a path:
//   - are encoded, so no caller can reach another API path
// - getCatalog:
//   - returns the catalog
//   - names the status when an error body is not an API error
//   - says so when a 200 is not a catalog
// - lists:
//   - OP-116: a write with a session sends one request
//   - OP-116: a 401 signs in once and sends the write once more
//   - signs in when the session answer is not JSON
//   - signs in when get-session fails with a JSON body
//   - OP-116: a second 401 is an error with no third try
//   - fails when the anonymous sign-in is refused
//   - with locks:
//     - ACC-1.6: two sign-ins that meet make one sign-in request
//     - ACC-1.6: the sign-in lock is named szop-guest-sign-in and carries the
//       signal
//     - a failed sign-in releases the lock for the next change
//   - NET-1.4: the time limit:
//     - NET-1.4: a read with no answer fails after the limit
//     - NET-1.4: getHealth and getCatalog with no answer fail after the limit
//     - NET-1.4: the limit covers a session check with no answer
//     - NET-1.4: the limit covers the wait for another tab's sign-in lock
//     - NET-1.4: the limit covers the whole change
//     - NET-1.4: the import question with no answer fails after the limit
//   - NET-1.2: offline a write fails at once and is not sent; a read is
//   - renames a list with a session
//   - gets the lists in the server's order
//   - answers a missing list with an ApiRequestError of status 404
//   - names the status when an error body is not an API error
//   - says so when a 200 is not a list
//   - says so when a 200 is not the lists
//   - names the request method and path when a failure has no API error body
//   - deletes one list with a DELETE that carries no body or JSON type
//   - deletes several lists with POST /api/lists/delete and their IDs
//   - rejects a failed delete with ApiRequestError
//   - names the method and path of a failed delete
//   - names a failed request's error ApiRequestError
//   - ITM-5.3: createItems posts the batch and returns the answered items
//   - ITM-5.3: createItems fails on a refusal and on an answer of another shape
// - notSaved:
//   - NET-1.7: is false only for a refusal with its own message
// - LIM-4.8: refusalText:
//   - too_many_requests and quota_exceeded: the server's text;
//     service_unavailable: the screen's text; forbidden: what a person whose
//     level on a shared list is too low reads; list_archived: that the list
//     is archived
//   - too_many_requests and quota_exceeded with an empty message: null, so the
//     screen's own text shows
//   - any other error: null
// - the item requests:
//   - ITM-1.1: gets the list with its items
//   - ITM-1.1: sends an item and each change as the API reads them
//   - an item already gone (404) is a removed item
//   - any other refusal of a remove is an error
//   - says so when an item answer is not an item
// - the product requests:
//   - a 401 signs in as a guest and sends the write once more
//   - sends a product and each change as the API reads them
//   - a product already gone (404) is a removed product
//   - says so when a product answer is not a product
// - ApiRequestError.code:
//   - is read from the app's error shape and from Better Auth's
// - ACC-2.11: a converted guest:
//   - from a write and from a read goes to /login?confirmed and signs in no
//     guest
//   - does not go to /login again when it is there already
// - ACC-3.8: a session that ended:
//   - with the marker, a read, a write (also a 401 without a code) and two
//     requests at once open /login?ended; no guest, no repeat
//   - with the marker, a failure that is not a 401 opens no page
//   - without the marker, or with a localStorage that throws, a read is
//     repeated once and a write signs in as a guest
//   - every read is repeated once, never in a loop
// - the import calls:
//   - getImportSummary answers null on 204 and the summary on 200
//   - getImportSummary rejects a failure, and a body of another shape
//   - importLists sends the list and template IDs and answers the count
//   - discardGuestLists sends an empty object and answers the count
//   - a 409 is an ApiRequestError with the code nothing_to_import
//   - a failure of a write with no body names the request and the status
//   - a success whose body is not a count is an error
// - which answers the client acts on:
//   - a read answered a 401 with another code, or a 403 with session_ended, is
//     not repeated
//   - a 401 without the API's error shape is a failed request
//   - ACC-2.11: only a 401 with guest_converted goes to /login
//   - NET-1.4: a repeated read with no answer fails after the limit
// - a template in the place of a list:
//   - a renamed template comes back in a list's shape
//   - an added item comes back unchecked
// - a success in a shape this page does not know:
//   - every read and write with its own check is an error
// - a failure with no error body names the request:
//   - each call, by its method and path

import { onlineManager } from "@tanstack/react-query";
import { delay, http, HttpResponse, type JsonBodyType } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { smallCatalog } from "../test/catalog.ts";
import { server } from "../test/server.ts";
import { bananas, listId, listWith } from "../test/items.ts";
import { threeLists } from "../test/lists.ts";
import {
  ApiRequestError,
  createItem,
  createItems,
  createProduct,
  createList,
  deleteItem,
  deleteProduct,
  deleteList,
  deleteLists,
  discardGuestLists,
  getCatalog,
  getCategoryOrder,
  getCategoryOrders,
  getCategoryUsage,
  getHealth,
  getImportSummary,
  getList,
  getLists,
  getTemplates,
  importLists,
  notSaved,
  refusalText,
  renameList,
  updateItem,
  updateProduct,
  updateList,
  timeLimit,
  archiveLists,
  checkItems,
  createCategory,
  createCategoryOrder,
  createTemplate,
  createUnit,
  deleteCategory,
  deleteCategoryOrder,
  deleteTemplates,
  deleteUnit,
  increaseItem,
  orderCategories,
  putCategoryPositions,
  setListsCategoryOrder,
  templateOwner,
  unarchiveLists,
  updateCategory,
  updateCategoryOrder,
  updateUnit,
  updateWorkspace,
  timeoutMessage,
} from "./client.ts";

function stubLocation(pathname = "/") {
  const assign = vi.fn();
  vi.stubGlobal("location", {
    href: window.location.href,
    pathname,
    assign,
  });
  return assign;
}

// Here, not in a test's last lines, which a failed assertion skips.
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("getHealth", () => {
  it("names the status it did not expect", async () => {
    server.use(
      http.get("/api/health", () => new HttpResponse(null, { status: 500 })),
    );

    await expect(getHealth()).rejects.toThrow("GET /api/health answered 500");
  });
});

describe("APP-5.2: IDs in a path", () => {
  it("are encoded, so no caller can reach another API path", async () => {
    const paths: string[] = [];
    server.use(
      http.get("/api/auth/get-session", () => HttpResponse.json({ ok: true })),
      http.all("/api/lists/*", ({ request }) => {
        paths.push(`${request.method} ${new URL(request.url).pathname}`);
        return new HttpResponse(null, { status: 404 });
      }),
    );

    await getList("a/b").catch(() => undefined);
    await renameList("../x", "N").catch(() => undefined);
    await deleteList("a?b").catch(() => undefined);

    expect(paths).toEqual([
      "GET /api/lists/a%2Fb",
      "PATCH /api/lists/..%2Fx",
      "DELETE /api/lists/a%3Fb",
    ]);
  });
});

describe("getCatalog", () => {
  it("returns the catalog", async () => {
    server.use(http.get("/api/catalog", () => HttpResponse.json(smallCatalog)));

    await expect(getCatalog()).resolves.toEqual(smallCatalog);
  });

  it("names the status when an error body is not an API error", async () => {
    server.use(
      http.get(
        "/api/catalog",
        () => new HttpResponse("<html>", { status: 502 }),
      ),
    );

    await expect(getCatalog()).rejects.toThrow("GET /api/catalog answered 502");
  });

  it("says so when a 200 is not a catalog", async () => {
    server.use(
      http.get("/api/catalog", () => HttpResponse.json({ units: [] })),
    );

    await expect(getCatalog()).rejects.toThrow(
      "The catalog came in a shape this page does not know",
    );
  });
});

describe("lists", () => {
  const [party] = threeLists;
  const newList = { id: party?.id ?? "", name: "Party" };
  // Records each request as "METHOD /path" and answers the session and the
  // sign-in; `session` is what get-session answers, `postStatuses` what each
  // POST /api/lists answers in turn (the last one repeats).
  function stubApi(session: JsonBodyType, postStatuses: number[] = [201]) {
    const calls: string[] = [];
    let posts = 0;
    server.use(
      http.get("/api/auth/get-session", () => {
        calls.push("GET /api/auth/get-session");
        return HttpResponse.json(session);
      }),
      http.post("/api/auth/sign-in/anonymous", async ({ request }) => {
        calls.push("POST /api/auth/sign-in/anonymous");
        expect(request.headers.get("content-type")).toBe("application/json");
        expect(await request.json()).toEqual({});
        return HttpResponse.json({ ok: true });
      }),
      http.post("/api/lists", ({ request }) => {
        calls.push("POST /api/lists");
        expect(request.headers.get("content-type")).toBe("application/json");
        const status =
          postStatuses[Math.min(posts++, postStatuses.length - 1)] ?? 201;
        return status === 201
          ? HttpResponse.json(party, { status })
          : HttpResponse.json(
              { error: { code: "unauthorized", message: "Sign in" } },
              { status },
            );
      }),
    );
    return calls;
  }

  it("NET-1.2: offline a write fails at once and is not sent; a read is", async () => {
    const calls = stubApi({ session: { id: "s" } });
    server.use(
      http.get("/api/lists", () => {
        calls.push("GET /api/lists");
        return HttpResponse.json({ lists: [] });
      }),
    );
    onlineManager.setOnline(false);

    try {
      await expect(createList(newList)).rejects.toThrow(
        "There is no connection.",
      );
      await expect(getLists()).resolves.toEqual([]);
    } finally {
      onlineManager.setOnline(true);
    }

    expect(calls).toEqual(["GET /api/lists"]);
  });

  it("OP-116: a write with a session sends one request", async () => {
    const calls = stubApi({ session: { id: "s" } });

    await expect(createList(newList)).resolves.toEqual(party);

    expect(calls).toEqual(["POST /api/lists"]);
  });

  it("OP-116: a 401 signs in once and sends the write once more", async () => {
    const calls = stubApi(null, [401, 201]);

    await expect(createList(newList)).resolves.toEqual(party);

    expect(calls).toEqual([
      "POST /api/lists",
      "GET /api/auth/get-session",
      "POST /api/auth/sign-in/anonymous",
      "POST /api/lists",
    ]);
  });

  it("signs in when the session answer is not JSON", async () => {
    const calls = stubApi(null, [401, 201]);
    server.use(
      http.get("/api/auth/get-session", () => {
        calls.push("GET /api/auth/get-session");
        return new HttpResponse("<html>", { status: 200 });
      }),
    );

    await createList(newList);

    expect(calls).toEqual([
      "POST /api/lists",
      "GET /api/auth/get-session",
      "POST /api/auth/sign-in/anonymous",
      "POST /api/lists",
    ]);
  });

  it("signs in when get-session fails with a JSON body", async () => {
    const calls = stubApi(null, [401, 201]);
    server.use(
      http.get("/api/auth/get-session", () => {
        calls.push("GET /api/auth/get-session");
        return HttpResponse.json(
          { message: "Too many requests" },
          { status: 429 },
        );
      }),
    );

    await createList(newList);

    expect(calls).toEqual([
      "POST /api/lists",
      "GET /api/auth/get-session",
      "POST /api/auth/sign-in/anonymous",
      "POST /api/lists",
    ]);
  });

  it("OP-116: a second 401 is an error with no third try", async () => {
    const calls = stubApi(null, [401]);

    await expect(createList(newList)).rejects.toMatchObject({
      status: 401,
      message: "Sign in",
    });

    expect(calls.filter((call) => call === "POST /api/lists")).toHaveLength(2);
  });

  it("fails when the anonymous sign-in is refused", async () => {
    stubApi(null, [401]);
    server.use(
      http.post(
        "/api/auth/sign-in/anonymous",
        () => new HttpResponse(null, { status: 429 }),
      ),
    );

    await expect(createList(newList)).rejects.toThrow(
      "POST /api/auth/sign-in/anonymous answered 429",
    );
  });

  describe("with locks", () => {
    // A navigator.locks that runs the callbacks one after another.
    let chain: Promise<unknown> = Promise.resolve();
    beforeEach(() => {
      chain = Promise.resolve();
      Object.defineProperty(navigator, "locks", {
        configurable: true,
        value: {
          request: (
            _name: string,
            _options: unknown,
            callback: () => Promise<unknown>,
          ) => {
            const run = chain.then(callback);
            chain = run.catch(() => undefined);
            return run;
          },
        },
      });
    });
    afterEach(() => {
      Reflect.deleteProperty(navigator, "locks");
    });

    it("ACC-1.6: two sign-ins that meet make one sign-in request", async () => {
      const calls: string[] = [];
      let signedIn = false;
      server.use(
        http.get("/api/auth/get-session", () =>
          HttpResponse.json(signedIn ? { session: {} } : null),
        ),
        http.post("/api/auth/sign-in/anonymous", () => {
          calls.push("POST /api/auth/sign-in/anonymous");
          signedIn = true;
          return HttpResponse.json({ ok: true });
        }),
        http.post("/api/lists", () =>
          signedIn
            ? HttpResponse.json(party, { status: 201 })
            : HttpResponse.json(
                { error: { code: "unauthorized", message: "Sign in" } },
                { status: 401 },
              ),
        ),
      );

      await expect(
        Promise.all([
          createList(newList),
          createList({ ...newList, id: "other-id" }),
        ]),
      ).resolves.toHaveLength(2);

      expect(calls).toEqual(["POST /api/auth/sign-in/anonymous"]);
    });

    it("ACC-1.6: the sign-in lock is named szop-guest-sign-in and carries the signal", async () => {
      const requests: { name: string; options: unknown }[] = [];
      Object.defineProperty(navigator, "locks", {
        configurable: true,
        value: {
          request: (
            name: string,
            options: unknown,
            callback: () => Promise<unknown>,
          ) => {
            requests.push({ name, options });
            return callback();
          },
        },
      });
      stubApi(null, [401, 201]);

      await createList(newList);

      expect(requests).toEqual([
        {
          name: "szop-guest-sign-in",
          options: { signal: expect.any(AbortSignal) as AbortSignal },
        },
      ]);
    });

    it("a failed sign-in releases the lock for the next change", async () => {
      let signIns = 0;
      server.use(
        http.get("/api/auth/get-session", () => HttpResponse.json(null)),
        http.post("/api/auth/sign-in/anonymous", () =>
          ++signIns === 1
            ? new HttpResponse(null, { status: 500 })
            : HttpResponse.json({ ok: true }),
        ),
        http.post("/api/lists", () =>
          signIns < 2
            ? HttpResponse.json(
                { error: { code: "unauthorized", message: "Sign in" } },
                { status: 401 },
              )
            : HttpResponse.json(party, { status: 201 }),
        ),
      );

      await expect(createList(newList)).rejects.toThrow(
        "POST /api/auth/sign-in/anonymous answered 500",
      );
      await expect(createList(newList)).resolves.toEqual(party);
    });
  });

  describe("NET-1.4: the time limit", () => {
    beforeEach(() => {
      // Only the timers: real time must not move the clock, or the limit could fire before the check just under it.
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    });
    afterEach(() => {
      vi.useRealTimers();
      Reflect.deleteProperty(navigator, "locks");
    });

    it("NET-1.4: a read with no answer fails after the limit", async () => {
      server.use(http.get("/api/lists", () => delay("infinite")));
      const result = getLists().catch((error: unknown) => error);
      let settled = false;
      void result.then(() => (settled = true));

      await vi.advanceTimersByTimeAsync(timeLimit - 1);
      expect(settled).toBe(false);
      await vi.advanceTimersByTimeAsync(1);

      expect(await result).toEqual(new Error(timeoutMessage()));
    });

    it.each([
      ["getHealth", "/api/health", getHealth],
      ["getCatalog", "/api/catalog", getCatalog],
    ])(
      "NET-1.4: %s with no answer fails after the limit",
      async (_, path, read) => {
        server.use(http.get(path, () => delay("infinite")));
        const result = read().catch((error: unknown) => error);

        await vi.advanceTimersByTimeAsync(timeLimit);

        expect(await result).toEqual(new Error(timeoutMessage()));
      },
    );

    it("NET-1.4: the limit covers a session check with no answer", async () => {
      const calls = stubApi(null, [401]);
      server.use(http.get("/api/auth/get-session", () => delay("infinite")));
      const result = createList(newList).catch((error: unknown) => error);

      await vi.advanceTimersByTimeAsync(timeLimit);

      expect(await result).toEqual(new Error(timeoutMessage()));
      expect(calls).toEqual(["POST /api/lists"]);
    });

    it("NET-1.4: the limit covers the wait for another tab's sign-in lock", async () => {
      Object.defineProperty(navigator, "locks", {
        configurable: true,
        value: {
          // Never grants the lock; gives up when the signal aborts, as the real one does.
          request: (_name: string, options: { signal: AbortSignal }) =>
            new Promise((_, reject) => {
              options.signal.addEventListener("abort", () => {
                reject(options.signal.reason as Error);
              });
            }),
        },
      });
      stubApi(null, [401]);
      const result = createList(newList).catch((error: unknown) => error);

      await vi.advanceTimersByTimeAsync(timeLimit);

      expect(await result).toEqual(new Error(timeoutMessage()));
    });

    it("NET-1.4: the limit covers the whole change", async () => {
      server.use(
        http.post("/api/lists", async () => {
          await delay(6_000);
          return HttpResponse.json(
            { error: { code: "unauthorized", message: "Sign in" } },
            { status: 401 },
          );
        }),
        http.get("/api/auth/get-session", () => HttpResponse.json(null)),
        http.post("/api/auth/sign-in/anonymous", () => delay("infinite")),
      );
      const result = createList(newList).catch((error: unknown) => error);

      await vi.advanceTimersByTimeAsync(timeLimit);

      expect(await result).toEqual(new Error(timeoutMessage()));
    });

    it("NET-1.4: the import question with no answer fails after the limit", async () => {
      server.use(http.get("/api/import", () => delay("infinite")));
      const result = getImportSummary().catch((error: unknown) => error);

      await vi.advanceTimersByTimeAsync(timeLimit);

      expect(await result).toEqual(new Error(timeoutMessage()));
    });
  });

  it("renames a list with a session", async () => {
    let body: unknown;
    server.use(
      http.patch(`/api/lists/${party?.id ?? ""}`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ ...party, name: "Bash" });
      }),
    );

    await expect(renameList(party?.id ?? "", "Bash")).resolves.toMatchObject({
      name: "Bash",
    });
    expect(body).toEqual({ name: "Bash" });
  });

  it("gets the lists in the server's order", async () => {
    server.use(
      http.get("/api/lists", () => HttpResponse.json({ lists: threeLists })),
    );

    await expect(getLists()).resolves.toEqual(threeLists);
  });

  it("answers a missing list with an ApiRequestError of status 404", async () => {
    server.use(
      http.get(`/api/lists/${party?.id ?? ""}`, () =>
        HttpResponse.json(
          { error: { code: "not_found", message: "Not found" } },
          { status: 404 },
        ),
      ),
    );

    const error: unknown = await getList(party?.id ?? "").catch(
      (caught: unknown) => caught,
    );
    expect(error).toBeInstanceOf(ApiRequestError);
    expect(error).toMatchObject({ status: 404, message: "Not found" });
  });

  it("names the status when an error body is not an API error", async () => {
    server.use(
      http.get("/api/lists", () => new HttpResponse("<html>", { status: 502 })),
    );

    await expect(getLists()).rejects.toThrow("GET /api/lists answered 502");
  });

  it("says so when a 200 is not a list", async () => {
    server.use(
      http.get(`/api/lists/${party?.id ?? ""}`, () =>
        HttpResponse.json({ nope: true }),
      ),
    );

    await expect(getList(party?.id ?? "")).rejects.toThrow(
      "The list came in a shape this page does not know",
    );
  });

  it("says so when a 200 is not the lists", async () => {
    server.use(
      http.get("/api/lists", () => HttpResponse.json({ lists: [{}] })),
    );

    await expect(getLists()).rejects.toThrow(
      "The lists came in a shape this page does not know",
    );
  });

  it("names the request method and path when a failure has no API error body", async () => {
    server.use(
      http.get(
        `/api/lists/${party?.id ?? ""}`,
        () => new HttpResponse("<html>", { status: 502 }),
      ),
      http.get("/api/auth/get-session", () => HttpResponse.json({ s: 1 })),
      http.post(
        "/api/lists",
        () => new HttpResponse("<html>", { status: 500 }),
      ),
      http.patch(
        `/api/lists/${party?.id ?? ""}`,
        () => new HttpResponse("<html>", { status: 503 }),
      ),
    );
    const id = party?.id ?? "";

    await expect(getList(id)).rejects.toThrow(
      `GET /api/lists/${id} answered 502`,
    );
    await expect(createList(newList)).rejects.toThrow(
      "POST /api/lists answered 500",
    );
    await expect(renameList(id, "X")).rejects.toThrow(
      `PATCH /api/lists/${id} answered 503`,
    );
  });

  it("deletes one list with a DELETE that carries no body or JSON type", async () => {
    const seen: (string | null)[] = [];
    server.use(
      http.get("/api/auth/get-session", () => HttpResponse.json({ ok: true })),
      http.delete(`/api/lists/${party?.id ?? ""}`, ({ request }) => {
        seen.push(request.headers.get("content-type"));
        return new HttpResponse(null, { status: 204 });
      }),
    );

    await expect(deleteList(party?.id ?? "")).resolves.toBeUndefined();
    expect(seen).toEqual([null]);
  });

  it("deletes several lists with POST /api/lists/delete and their IDs", async () => {
    let body: unknown;
    server.use(
      http.get("/api/auth/get-session", () => HttpResponse.json({ ok: true })),
      http.post("/api/lists/delete", async ({ request }) => {
        body = await request.json();
        return new HttpResponse(null, { status: 204 });
      }),
    );

    await expect(deleteLists(["a", "b"])).resolves.toBeUndefined();
    expect(body).toEqual({ ids: ["a", "b"] });
  });

  it("rejects a failed delete with ApiRequestError", async () => {
    server.use(
      http.get("/api/auth/get-session", () => HttpResponse.json({ ok: true })),
      http.delete(
        "/api/lists/x",
        () => new HttpResponse(null, { status: 500 }),
      ),
    );

    await expect(deleteList("x")).rejects.toBeInstanceOf(ApiRequestError);
  });

  it("names the method and path of a failed delete", async () => {
    server.use(
      http.get("/api/auth/get-session", () => HttpResponse.json({ ok: true })),
      http.delete(
        "/api/lists/x",
        () => new HttpResponse(null, { status: 500 }),
      ),
      http.post(
        "/api/lists/delete",
        () => new HttpResponse(null, { status: 500 }),
      ),
    );

    await expect(deleteList("x")).rejects.toThrow(
      "DELETE /api/lists/x answered 500",
    );
    await expect(deleteLists(["a"])).rejects.toThrow(
      "POST /api/lists/delete answered 500",
    );
  });

  it("names a failed request's error ApiRequestError", async () => {
    server.use(
      http.get("/api/lists", () => new HttpResponse("<html>", { status: 502 })),
    );

    await expect(getLists()).rejects.toMatchObject({ name: "ApiRequestError" });
  });
});

describe("notSaved", () => {
  it("NET-1.7: is false only for a refusal with its own message", () => {
    for (const status of [400, 404, 429]) {
      expect(notSaved(new ApiRequestError("No", status))).toBe(false);
    }
    for (const error of [
      new ApiRequestError("Sign in", 401),
      new ApiRequestError("Boom", 500),
      new Error(timeoutMessage()),
      new TypeError("Failed to fetch"),
    ]) {
      expect(notSaved(error)).toBe(true);
    }
  });
});

describe("LIM-4.8: refusalText", () => {
  const refusal = (status: number, code: string) =>
    new ApiRequestError("The server's text.", status, code);

  it.each([
    ["too_many_requests", 429, "The server's text."],
    ["quota_exceeded", 409, "The server's text."],
    ["service_unavailable", 503, "The screen's text."],
    ["forbidden", 403, "Your access to this list doesn't allow it."],
    ["list_archived", 409, "This list is archived, so it can't be changed."],
  ])("%s: the right text", (code, status, text) => {
    expect(refusalText(refusal(status, code), "The screen's text.")).toBe(text);
  });

  it.each(["too_many_requests", "quota_exceeded"])(
    "%s with an empty message: null, so the screen's own text shows",
    (code) => {
      expect(
        refusalText(new ApiRequestError("", 429, code), "The screen's text."),
      ).toBeNull();
    },
  );

  it.each([
    ["nothing_to_import", refusal(409, "nothing_to_import")],
    ["an error with no code", new ApiRequestError("x", 500)],
    ["a network failure", new TypeError("Failed to fetch")],
    ["a thrown string", "no"],
  ])("%s: null", (_, error) => {
    expect(refusalText(error, "The screen's text.")).toBeNull();
  });
});

describe("the item requests", () => {
  const withSession = http.get("/api/auth/get-session", () =>
    HttpResponse.json({ ok: true }),
  );

  it("ITM-1.1: gets the list with its items", async () => {
    server.use(
      http.get(`/api/lists/${listId}`, () =>
        HttpResponse.json(listWith(bananas)),
      ),
    );

    await expect(getList(listId)).resolves.toEqual(listWith(bananas));
  });

  it("ITM-1.1: sends an item and each change as the API reads them", async () => {
    const sent: string[] = [];
    server.use(
      withSession,
      http.all(`/api/lists/${listId}/*`, async ({ request }) => {
        const text = await request.text();
        sent.push(`${request.method} ${new URL(request.url).pathname} ${text}`);
        return request.method === "DELETE"
          ? new HttpResponse(null, { status: 204 })
          : HttpResponse.json(bananas, { status: 201 });
      }),
      http.patch(`/api/lists/${listId}`, async ({ request }) => {
        sent.push(`PATCH list ${await request.text()}`);
        return HttpResponse.json(listWith());
      }),
    );

    await createItem(listId, { id: bananas.id, name: "Bananas" });
    await updateItem(listId, bananas.id, { checked: true });
    await deleteItem(listId, bananas.id);
    await updateList(listId, { sortByCategory: false });

    expect(sent).toEqual([
      `POST /api/lists/${listId}/items {"id":"${bananas.id}","name":"Bananas"}`,
      `PATCH /api/lists/${listId}/items/${bananas.id} {"checked":true}`,
      `DELETE /api/lists/${listId}/items/${bananas.id} `,
      'PATCH list {"sortByCategory":false}',
    ]);
  });

  it("ITM-5.3: createItems posts the batch and returns the answered items", async () => {
    const sent: unknown[] = [];
    server.use(
      withSession,
      http.post(`/api/lists/${listId}/items/batch`, async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json({ items: [bananas] }, { status: 201 });
      }),
    );

    const made = await createItems(listId, {
      items: [{ id: bananas.id, name: "Bananas" }],
    });

    expect(sent).toEqual([{ items: [{ id: bananas.id, name: "Bananas" }] }]);
    expect(made.map((item) => item.name)).toEqual(["Bananas"]);
  });

  it("ITM-5.3: createItems fails on a refusal and on an answer of another shape", async () => {
    server.use(
      withSession,
      http.post(`/api/lists/${listId}/items/batch`, () =>
        HttpResponse.json({ items: "no" }, { status: 201 }),
      ),
    );
    await expect(
      createItems(listId, { items: [{ id: bananas.id, name: "Bananas" }] }),
    ).rejects.toThrow("The items came in a shape this page does not know");

    server.use(
      http.post(`/api/lists/${listId}/items/batch`, () =>
        HttpResponse.json(
          { error: { code: "quota_exceeded", message: "Full" } },
          { status: 409 },
        ),
      ),
    );
    await expect(
      createItems(listId, { items: [{ id: bananas.id, name: "Bananas" }] }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it("an item already gone (404) is a removed item", async () => {
    server.use(
      withSession,
      http.delete(`/api/lists/${listId}/items/${bananas.id}`, () =>
        HttpResponse.json(
          { error: { code: "not_found", message: "Not found" } },
          { status: 404 },
        ),
      ),
    );

    await expect(deleteItem(listId, bananas.id)).resolves.toBeUndefined();
  });

  it("any other refusal of a remove is an error", async () => {
    server.use(
      withSession,
      http.delete(
        `/api/lists/${listId}/items/${bananas.id}`,
        () => new HttpResponse(null, { status: 500 }),
      ),
    );

    await expect(deleteItem(listId, bananas.id)).rejects.toThrow(
      "answered 500",
    );
  });

  it("says so when an item answer is not an item", async () => {
    server.use(
      withSession,
      http.post(`/api/lists/${listId}/items`, () =>
        HttpResponse.json({ nope: true }),
      ),
    );

    await expect(
      createItem(listId, { id: bananas.id, name: "Bananas" }),
    ).rejects.toThrow("The item came in a shape this page does not know");
  });
});

describe("the product requests", () => {
  const product = {
    id: "00000000-0000-4000-8000-000000000002",
    name: "Eggs",
    categoryId: null,
    unitId: null,
    price: null,
  };
  const sentBody = product;
  const withSession = http.get("/api/auth/get-session", () =>
    HttpResponse.json({ ok: true }),
  );

  it("a 401 signs in as a guest and sends the write once more", async () => {
    const calls: string[] = [];
    let posts = 0;
    server.use(
      http.get("/api/auth/get-session", () => {
        calls.push("get-session");
        return HttpResponse.json(null);
      }),
      http.post("/api/auth/sign-in/anonymous", () => {
        calls.push("sign-in");
        return HttpResponse.json({ ok: true });
      }),
      http.post("/api/catalog/products", () => {
        calls.push("POST");
        return posts++ === 0
          ? HttpResponse.json(
              { error: { code: "unauthorized", message: "Sign in" } },
              { status: 401 },
            )
          : HttpResponse.json(product, { status: 201 });
      }),
    );

    await expect(createProduct(sentBody)).resolves.toEqual(product);

    expect(calls).toEqual(["POST", "get-session", "sign-in", "POST"]);
  });

  it("sends a product and each change as the API reads them", async () => {
    const sent: string[] = [];
    server.use(
      withSession,
      http.all("/api/catalog/products/*", async ({ request }) => {
        sent.push(
          `${request.method} ${new URL(request.url).pathname} ${await request.text()}`,
        );
        return request.method === "DELETE"
          ? new HttpResponse(null, { status: 204 })
          : HttpResponse.json(product);
      }),
      http.post("/api/catalog/products", async ({ request }) => {
        sent.push(`POST ${await request.text()}`);
        return HttpResponse.json(product, { status: 201 });
      }),
    );

    await createProduct({ ...sentBody, name: "A" });
    await updateProduct(product.id, { price: 5 });
    await deleteProduct(product.id);

    expect(sent).toEqual([
      expect.stringMatching(/^POST \{"id":".*"name":"A"/),
      `PATCH /api/catalog/products/${product.id} {"price":5}`,
      `DELETE /api/catalog/products/${product.id} `,
    ]);
  });

  it("a product already gone (404) is a removed product", async () => {
    server.use(
      withSession,
      http.delete(`/api/catalog/products/${product.id}`, () =>
        HttpResponse.json(
          { error: { code: "not_found", message: "Not found" } },
          { status: 404 },
        ),
      ),
    );

    await expect(deleteProduct(product.id)).resolves.toBeUndefined();
  });

  it("says so when a product answer is not a product", async () => {
    server.use(
      withSession,
      http.post("/api/catalog/products", () =>
        HttpResponse.json({ nope: true }),
      ),
    );

    await expect(createProduct(sentBody)).rejects.toThrow(
      "The product came in a shape this page does not know",
    );
  });
});

describe("ApiRequestError.code", () => {
  it("is read from the app's error shape and from Better Auth's", async () => {
    server.use(
      http.get("/api/lists", () =>
        HttpResponse.json(
          { error: { code: "guest_converted", message: "Converted." } },
          { status: 401 },
        ),
      ),
    );
    await expect(getLists()).rejects.toMatchObject({
      status: 401,
      code: "guest_converted",
      message: "Converted.",
    });

    server.use(
      http.get("/api/lists", () =>
        HttpResponse.json(
          { code: "INVALID_TOKEN", message: "Bad." },
          { status: 400 },
        ),
      ),
    );
    await expect(getLists()).rejects.toMatchObject({ code: "INVALID_TOKEN" });

    server.use(
      http.get("/api/lists", () => new HttpResponse(null, { status: 500 })),
    );
    await expect(getLists()).rejects.toMatchObject({ code: undefined });
  });
});

describe("ACC-2.11: a converted guest", () => {
  const converted = () =>
    HttpResponse.json(
      { error: { code: "guest_converted", message: "Confirmed elsewhere" } },
      { status: 401 },
    );

  it("from a write and from a read goes to /login?confirmed and signs in no guest", async () => {
    const assign = stubLocation();
    let signIns = 0;
    server.use(
      http.post("/api/lists", converted),
      http.get("/api/lists", converted),
      http.get("/api/lists/:id", converted),
      http.get("/api/catalog", converted),
      http.post("/api/auth/sign-in/anonymous", () => {
        signIns += 1;
        return HttpResponse.json({});
      }),
    );

    await expect(createList({ id: listId, name: "X" })).rejects.toMatchObject({
      code: "guest_converted",
    });
    expect(assign).toHaveBeenCalledWith("/login?confirmed");
    assign.mockClear();
    await expect(getLists()).rejects.toMatchObject({ code: "guest_converted" });
    expect(assign).toHaveBeenCalledWith("/login?confirmed");
    await expect(getList("x")).rejects.toMatchObject({
      code: "guest_converted",
    });
    assign.mockClear();
    await expect(getCatalog()).rejects.toMatchObject({
      code: "guest_converted",
    });
    expect(assign).toHaveBeenCalledWith("/login?confirmed");
    expect(signIns).toBe(0);
  });

  it("does not go to /login again when it is there already", async () => {
    const assign = stubLocation("/login");
    server.use(http.get("/api/lists", converted));

    await expect(getLists()).rejects.toMatchObject({ code: "guest_converted" });

    expect(assign).not.toHaveBeenCalled();
  });
});

describe("the import calls", () => {
  const summary = {
    lists: [
      {
        id: "0198a000-0000-7000-8000-000000000003",
        name: "Party",
        itemCount: 2,
      },
    ],
    ownProductCount: 0,
    ownCategoryCount: 0,
    ownUnitCount: 0,
    templates: [],
    ownOrderCount: 0,
  };

  it("getImportSummary answers null on 204 and the summary on 200", async () => {
    server.use(
      http.get("/api/import", () => new HttpResponse(null, { status: 204 })),
    );
    await expect(getImportSummary()).resolves.toBeNull();

    server.use(http.get("/api/import", () => HttpResponse.json(summary)));
    await expect(getImportSummary()).resolves.toEqual(summary);
  });

  it("getImportSummary rejects a failure, and a body of another shape", async () => {
    server.use(
      http.get("/api/import", () => new HttpResponse(null, { status: 404 })),
    );
    await expect(getImportSummary()).rejects.toMatchObject({
      status: 404,
      message: "GET /api/import answered 404",
    });

    server.use(http.get("/api/import", () => HttpResponse.json({ x: 1 })));
    await expect(getImportSummary()).rejects.toThrow(
      "The import came in a shape this page does not know",
    );
  });

  it("importLists sends the list and template IDs and answers the count", async () => {
    let body: unknown;
    server.use(
      http.post("/api/import", async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ imported: 2 });
      }),
    );

    await expect(importLists(["a", "b"], ["t"])).resolves.toBe(2);
    expect(body).toEqual({ listIds: ["a", "b"], templateIds: ["t"] });
  });

  it("discardGuestLists sends an empty object and answers the count", async () => {
    let body: unknown;
    server.use(
      http.post("/api/import/discard", async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ discarded: 3 });
      }),
    );

    await expect(discardGuestLists()).resolves.toBe(3);
    expect(body).toEqual({});
  });

  it("a 409 is an ApiRequestError with the code nothing_to_import", async () => {
    const conflict = () =>
      HttpResponse.json(
        { error: { code: "nothing_to_import", message: "Nothing to import." } },
        { status: 409 },
      );
    server.use(
      http.post("/api/import", conflict),
      http.post("/api/import/discard", conflict),
    );

    await expect(importLists(["a"], [])).rejects.toMatchObject({
      status: 409,
      code: "nothing_to_import",
    });
    await expect(discardGuestLists()).rejects.toMatchObject({
      status: 409,
      code: "nothing_to_import",
    });
  });

  it("a failure of a write with no body names the request and the status", async () => {
    server.use(
      http.post("/api/import", () => new HttpResponse(null, { status: 500 })),
    );

    await expect(importLists(["a"], [])).rejects.toMatchObject({
      status: 500,
      message: "POST /api/import answered 500",
    });
  });

  it("a success whose body is not a count is an error", async () => {
    server.use(http.post("/api/import", () => HttpResponse.json({})));

    await expect(importLists(["a"], [])).rejects.toThrow(
      "The answer came in a shape this page does not know",
    );
  });
});

describe("ACC-3.8: a session that ended", () => {
  const ended = () =>
    HttpResponse.json(
      { error: { code: "session_ended", message: "You were logged out" } },
      { status: 401 },
    );
  const [party] = threeLists;
  const newList = { id: party?.id ?? "", name: "Party" };

  // POST /api/lists answers `first` once, then 201; every call is recorded.
  function stubWrite(first: () => Response) {
    const calls: string[] = [];
    let posts = 0;
    server.use(
      http.post("/api/lists", () => {
        calls.push("write");
        return posts++ === 0
          ? first()
          : HttpResponse.json(party, { status: 201 });
      }),
      http.get("/api/auth/get-session", () => {
        calls.push("session");
        return HttpResponse.json(null);
      }),
      http.post("/api/auth/sign-in/anonymous", () => {
        calls.push("guest");
        return HttpResponse.json({});
      }),
    );
    return calls;
  }

  const bare = () => new HttpResponse(null, { status: 401 });
  const throwingStorage = () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("SecurityError");
    });
  };

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("with the marker, a read opens /login?ended and is not repeated", async () => {
    localStorage.setItem("szop-account", "1");
    const assign = stubLocation();
    let reads = 0;
    server.use(
      http.get("/api/lists", () => {
        reads++;
        return ended();
      }),
    );

    await expect(getLists()).rejects.toMatchObject({ code: "session_ended" });

    expect(assign).toHaveBeenCalledWith("/login?ended");
    expect(reads).toBe(1);
  });

  it.each([
    ["session_ended", ended],
    ["no code", bare],
  ])(
    "with the marker, a write's 401 with %s opens /login?ended, signs in no guest and is not repeated",
    async (_name, answer) => {
      localStorage.setItem("szop-account", "1");
      const assign = stubLocation();
      const calls = stubWrite(answer);

      await expect(createList(newList)).rejects.toMatchObject({ status: 401 });

      expect(assign).toHaveBeenCalledWith("/login?ended");
      expect(calls).toEqual(["write"]);
    },
  );

  it("with the marker, two requests at once both end at /login?ended", async () => {
    localStorage.setItem("szop-account", "1");
    const assign = stubLocation();
    server.use(http.get("/api/lists", ended), http.get("/api/catalog", ended));

    await Promise.allSettled([getLists(), getCatalog()]);

    expect(assign.mock.calls).toEqual([["/login?ended"], ["/login?ended"]]);
  });

  it("with the marker, a failure that is not a 401 opens no page", async () => {
    localStorage.setItem("szop-account", "1");
    const assign = stubLocation();
    server.use(
      http.get("/api/lists", () => new HttpResponse(null, { status: 500 })),
    );

    await expect(getLists()).rejects.toMatchObject({ status: 500 });

    expect(assign).not.toHaveBeenCalled();
  });

  describe.each([
    ["without the marker", () => undefined],
    ["with a localStorage that throws", throwingStorage],
  ])("%s", (_name, arrange) => {
    it("a read is repeated once and answers as a visitor's", async () => {
      arrange();
      const assign = stubLocation();
      let reads = 0;
      server.use(
        http.get("/api/lists", () =>
          reads++ === 0 ? ended() : HttpResponse.json({ lists: [] }),
        ),
      );

      await expect(getLists()).resolves.toEqual([]);

      expect(reads).toBe(2);
      expect(assign).not.toHaveBeenCalled();
    });

    it("a write signs in as a guest and is sent once more", async () => {
      arrange();
      const assign = stubLocation();
      const calls = stubWrite(ended);

      await expect(createList(newList)).resolves.toEqual(party);

      expect(calls).toEqual(["write", "session", "guest", "write"]);
      expect(assign).not.toHaveBeenCalled();
    });
  });

  it.each([
    ["getCatalog", () => getCatalog()],
    ["getLists", () => getLists()],
    ["getList", () => getList("1")],
    ["getTemplates", () => getTemplates()],
    ["getCategoryOrders", () => getCategoryOrders()],
    ["getCategoryOrder", () => getCategoryOrder("1")],
    ["getCategoryUsage", () => getCategoryUsage("1")],
    ["getImportSummary", () => getImportSummary()],
  ])("%s is repeated once, never in a loop", async (_name, call) => {
    stubLocation();
    let reads = 0;
    server.use(
      http.get("*", () => {
        reads++;
        return ended();
      }),
    );

    await expect(call()).rejects.toMatchObject({ code: "session_ended" });

    expect(reads).toBe(2);
  });
});

describe("which answers the client acts on", () => {
  const answer = (status: number, code: string) => () =>
    HttpResponse.json({ error: { code, message: "No" } }, { status });

  function countReads(response: () => Response) {
    const reads = { count: 0 };
    server.use(
      http.get("/api/lists", () => {
        reads.count++;
        return response();
      }),
    );
    return reads;
  }

  it.each([
    ["a 401 with another code", 401, "unauthorized"],
    ["a 403 with session_ended", 403, "session_ended"],
  ])("a read answered %s is not repeated", async (_, status, code) => {
    const reads = countReads(answer(status, code));

    await expect(getLists()).rejects.toMatchObject({ status, code });

    expect(reads.count).toBe(1);
  });

  it("a 401 without the API's error shape is a failed request", async () => {
    server.use(
      http.get("/api/lists", () => new HttpResponse("<html>", { status: 401 })),
    );

    await expect(getLists()).rejects.toMatchObject({
      name: "ApiRequestError",
      message: "GET /api/lists answered 401",
    });
  });

  it("ACC-2.11: only a 401 with guest_converted goes to /login", async () => {
    const assign = stubLocation();
    countReads(answer(403, "guest_converted"));

    await expect(getLists()).rejects.toMatchObject({ status: 403 });

    expect(assign).not.toHaveBeenCalled();
  });

  it("NET-1.4: a repeated read with no answer fails after the limit", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    let reads = 0;
    server.use(
      http.get("/api/lists", async () => {
        if (reads++ > 0) await delay("infinite");
        return answer(401, "session_ended")();
      }),
    );
    const result = getLists().catch((error: unknown) => error);

    await vi.advanceTimersByTimeAsync(timeLimit);

    expect(await result).toEqual(new Error(timeoutMessage()));
  });
});

describe("a template in the place of a list", () => {
  const id = "0198c000-0000-7000-8000-000000000001";
  const owner = templateOwner(id);
  const template = {
    id,
    name: "Weekly",
    sortByCategory: true,
    categoryOrderId: null,
    currency: "EUR",
    itemCount: 1,
    createdAt: "2026-01-01T00:00:00.000Z",
  };

  it("a renamed template comes back in a list's shape", async () => {
    server.use(
      http.patch(`/api/templates/${id}`, () => HttpResponse.json(template)),
    );

    await expect(renameList(owner, "Weekly")).resolves.toEqual({
      ...template,
      id: owner,
      archivedAt: null,
      templateName: null,
      checkedCount: 0,
      role: "owner",
      members: [],
      openLinks: false,
    });
  });

  it("an added item comes back unchecked", async () => {
    server.use(
      http.post(`/api/templates/${id}/items`, () =>
        // A template's item has no checkedAt and no checkedBy.
        HttpResponse.json({
          ...bananas,
          checkedAt: undefined,
          checkedBy: undefined,
        }),
      ),
    );

    await expect(createItem(owner, bananas)).resolves.toEqual(bananas);
  });
});

describe("a success in a shape this page does not know", () => {
  it.each([
    ["getList of a template", "list", () => getList(templateOwner("1"))],
    ["renameList of a template", "list", () => renameList("template/1", "N")],
    ["renameList", "list", () => renameList("1", "N")],
    ["getCategoryOrders", "saved orders", () => getCategoryOrders()],
    ["getTemplates", "templates", () => getTemplates()],
    ["createTemplate", "template", () => createTemplate({} as never)],
    ["getCategoryUsage", "answer", () => getCategoryUsage("1")],
  ])("%s is an error", async (_, what, call) => {
    server.use(http.all("*", () => HttpResponse.json({})));

    await expect(call()).rejects.toThrow(
      `The ${what} came in a shape this page does not know`,
    );
  });
});

describe("a failure with no error body names the request", () => {
  const body = {} as never;
  const item = "/api/lists/l/items";

  it.each([
    ["POST", item, () => createItem("l", body)],
    ["POST", `${item}/batch`, () => createItems("l", body)],
    ["PATCH", `${item}/i`, () => updateItem("l", "i", body)],
    ["POST", `${item}/i/increase`, () => increaseItem("l", "i", 1)],
    ["PATCH", item, () => checkItems("l", body)],
    ["DELETE", `${item}/i`, () => deleteItem("l", "i")],
    ["PATCH", "/api/workspace", () => updateWorkspace(body)],
    ["POST", "/api/lists/archive", () => archiveLists([])],
    ["POST", "/api/lists/unarchive", () => unarchiveLists([])],
    [
      "POST",
      "/api/lists/category-order",
      () => setListsCategoryOrder([], null),
    ],
    ["GET", "/api/catalog/orders", () => getCategoryOrders()],
    ["GET", "/api/catalog/orders/o", () => getCategoryOrder("o")],
    ["POST", "/api/catalog/orders", () => createCategoryOrder(body)],
    ["PATCH", "/api/catalog/orders/o", () => updateCategoryOrder("o", body)],
    ["DELETE", "/api/catalog/orders/o", () => deleteCategoryOrder("o")],
    [
      "PUT",
      "/api/catalog/categories/positions",
      () => putCategoryPositions(body),
    ],
    ["GET", "/api/templates", () => getTemplates()],
    ["POST", "/api/templates", () => createTemplate(body)],
    ["POST", "/api/templates/delete", () => deleteTemplates([])],
    ["POST", "/api/catalog/products", () => createProduct(body)],
    ["PATCH", "/api/catalog/products/p", () => updateProduct("p", body)],
    ["DELETE", "/api/catalog/products/p", () => deleteProduct("p")],
    ["POST", "/api/catalog/categories", () => createCategory(body)],
    ["PATCH", "/api/catalog/categories/c", () => updateCategory("c", body)],
    ["PUT", "/api/catalog/categories/order", () => orderCategories(body)],
    ["DELETE", "/api/catalog/categories/c", () => deleteCategory("c")],
    ["GET", "/api/catalog/categories/c/usage", () => getCategoryUsage("c")],
    ["POST", "/api/catalog/units", () => createUnit(body)],
    ["PATCH", "/api/catalog/units/u", () => updateUnit("u", body)],
    ["DELETE", "/api/catalog/units/u", () => deleteUnit("u")],
  ])("%s %s", async (method, path, call) => {
    server.use(http.all("*", () => new HttpResponse(null, { status: 500 })));

    await expect(call()).rejects.toThrow(`${method} ${path} answered 500`);
  });
});
