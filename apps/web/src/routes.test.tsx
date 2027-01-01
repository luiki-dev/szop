// What is tested: the routes' loaders and skeletons: what shows while a page
// waits for its data.
//
// Cases:
// - route loaders:
//   - NFR-3.4: the first load's skeleton on the real path (fake timers):
//     - data at 299 ms: no skeleton ever
//     - data at exactly 300 ms: the skeleton stays until 800 ms
//     - data at 800 or 1000 ms: the list is drawn at once, nothing waits
//     - data at 350 ms: the skeleton shows from 300 ms and stays until 800 ms
//     - the request fails at 400 ms (a 500 [Internal Server Error], or no
//       answer): the skeleton stays, with no gap, until the page's own request
//       is answered
//     - the request fails at 100 ms: the skeleton shows from 300 ms and the page
//       opens at 800 ms
//     - a 404 [Not Found] at 100 ms: the page opens at once
//     - the page's file comes at 350 ms: the skeleton stays until 800 ms
//     - the page's file fails at 350 ms: the skeleton stays until 800 ms, then
//       the error shows
//     - the session comes at 400 ms on /join: "Opening the invitation…" takes
//       the skeleton's place at 800 ms, with no gap
//     - a later move whose data or file comes at 350 ms opens at once
//   - NFR-3.4: a direct load of a list draws the frame and the list header at
//     once, the skeleton past 300 ms, then the list
//   - NFR-3.4: a move keeps the old page until the next one's data is in
//   - NFR-3.4: a failed loader request still opens the page with its load error
//   - NFR-3.4: the second of two moves wins
//   - NFR-3.4: Back to a page in the cache draws at once
//   - NFR-3.4: Back after a change on the list draws Lists at once, and then
//     its new counts
//   - OP-161: a move to Lists and to a list makes one request each
//   - NFR-3.4: a move after a first load on a page with no loader waits too
//   - NFR-3.4: a move from one list to another keeps the first list until the
//     second's data is in
//   - NFR-3.4: a move to /import keeps the old page until the answer is in
//   - NET-1.1: offline, a move opens the page at once with its skeleton, and
//     its data comes when the connection is back
//   - NET-1.1: offline, a list and a template never opened show their skeleton
//     under the header, and their items when the connection is back
//   - APP-2.1: /register/resend and /verify have their titles in the tab

import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { delay, http, HttpResponse } from "msw";
import { createMemoryRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createRoutes } from "./routes.tsx";
import { bananas, listWith } from "./test/items.ts";
import { threeLists } from "./test/lists.ts";
import { clearJoin, saveJoin } from "./sharing/join-token.ts";
import { desktopQuery } from "./shell/use-media-query.ts";
import { stubMatchMedia } from "./test/match-media.ts";
import { smallCatalog } from "./test/catalog.ts";
import { server } from "./test/server.ts";

const first = threeLists[0] as (typeof threeLists)[number];
const second = threeLists[1] as (typeof threeLists)[number];
const detail = (id: string, name: string) => ({
  id,
  name,
  sortByCategory: true,
  createdAt: "2026-10-30T12:00:00.000Z",
  archivedAt: null,
  templateName: null,
  categoryOrderId: null,
  currency: "EUR",
  itemCount: 0,
  checkedCount: 0,
  role: "owner",
  members: [],
  openLinks: false,
  items: [],
  categoryOrder: null,
  people: [],
  catalog: null,
  note: null,
});

function start(path = "/") {
  const client = new QueryClient();
  const router = createMemoryRouter(createRoutes(client), {
    initialEntries: [path],
  });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

const row = (name: string) => screen.findByRole("link", { name });

const realSetTimeout = globalThis.setTimeout;
// Lets the network answer and React draw, without moving the fake clock.
const settle = () =>
  act(async () => {
    await new Promise((resolve) => realSetTimeout(resolve, 150));
  });

// Waits in real time, never moving the fake clock, until `done` holds. One
// act() per look: React draws what came in only when an act() ends.
const until = async (done: () => boolean) => {
  for (let waited = 0; !done() && waited < 5000; waited += 20) {
    await act(async () => {
      await new Promise((resolve) => realSetTimeout(resolve, 20));
    });
  }
};

describe("route loaders", () => {
  describe("NFR-3.4: the first load's skeleton on the real path (fake timers)", () => {
    afterEach(() => {
      vi.useRealTimers();
      vi.doUnmock("./units/units-page.tsx");
      vi.doUnmock("./contacts/contacts-page.tsx");
      clearJoin();
    });

    // The list's request answers when `release` is called, at a fake time. A
    // later one, the page's own after a failure, gets `later`.
    async function load(
      answerAt: number,
      answer = () => HttpResponse.json(detail(first.id, first.name)),
      later: () => Response | Promise<Response> = answer,
    ) {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
      let release = () => {};
      let sent = false;
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      server.use(
        http.get("/api/lists", () => HttpResponse.json({ lists: threeLists })),
        http.get("/api/catalog", () => HttpResponse.json(smallCatalog)),
        http.get(`/api/lists/${first.id}`, async () => {
          if (sent) return later();
          await gate;
          sent = true;
          return answer();
        }),
      );
      start(`/lists/${first.id}`);
      const advance = (ms: number) =>
        act(async () => {
          await vi.advanceTimersByTimeAsync(ms);
        });
      await advance(answerAt);
      release();
      // The answer has left the server, and React has had time to draw it.
      await until(() => sent);
      await settle();
      return advance;
    }
    const skeleton = () => screen.queryAllByTestId("skeleton-card").length;
    const field = () => screen.queryByRole("textbox", { name: "List name" });

    it("data at 299 ms: no skeleton ever", async () => {
      const advance = await load(299);
      await until(() => field() !== null);
      expect(skeleton()).toBe(0);
      expect(field()).toBeInTheDocument();
      await advance(1000);
      expect(skeleton()).toBe(0);
    });

    it("data at exactly 300 ms: the skeleton stays until 800 ms", async () => {
      const advance = await load(300);
      expect(skeleton()).toBe(3);
      expect(field()).not.toBeInTheDocument();
      await advance(500);
      await until(() => field() !== null);
      expect(skeleton()).toBe(0);
      expect(field()).toBeInTheDocument();
    });

    it.each([800, 1000])(
      "data at %i ms: the list is drawn at once, nothing waits",
      async (answerAt) => {
        await load(answerAt);
        await until(() => field() !== null);
        expect(field()).toBeInTheDocument();
      },
    );

    it("data at 350 ms: the skeleton shows from 300 ms and stays until 800 ms", async () => {
      const advance = await load(350);
      // load() ran the clock to 350 ms: the data is in, the skeleton stays.
      expect(skeleton()).toBe(3);
      expect(field()).not.toBeInTheDocument();
      await advance(449);
      expect(skeleton()).toBe(3);
      await advance(2);
      await until(() => field() !== null);
      expect(skeleton()).toBe(0);
      expect(field()).toBeInTheDocument();
    });

    // As `until`, for what an open page draws: TanStack Query tells it of an
    // answer in a timer of 0 ms, which runs here without moving the clock.
    const drawn = (done: () => boolean) =>
      until(() => {
        vi.advanceTimersByTime(0);
        return done();
      });
    const found = () => HttpResponse.json(detail(first.id, first.name));
    const broken = () =>
      HttpResponse.json(
        { error: { code: "internal_error", message: "Boom" } },
        { status: 500 },
      );

    it.each([
      ["a 500", broken],
      ["no answer", () => HttpResponse.error()],
    ])(
      "the request fails at 400 ms with %s: the skeleton stays, with no gap, until the page's own request is answered",
      async (_, answer) => {
        let release = () => {};
        const gate = new Promise<void>((resolve) => {
          release = resolve;
        });
        const advance = await load(400, answer, async () => {
          await gate;
          return found();
        });
        expect(skeleton()).toBe(3);
        await advance(399);
        expect(skeleton()).toBe(3);
        await advance(1);
        await settle();
        // The page has taken over: its own request is on its way.
        expect(skeleton()).toBe(3);
        release();
        await drawn(() => field() !== null);
        expect(skeleton()).toBe(0);
        expect(field()).toBeInTheDocument();
      },
    );

    it("the request fails at 100 ms: the skeleton shows from 300 ms and the page opens at 800 ms", async () => {
      const advance = await load(100, broken, found);
      await advance(199);
      expect(skeleton()).toBe(0);
      await advance(1);
      expect(skeleton()).toBe(3);
      await advance(499);
      await settle();
      expect(skeleton()).toBe(3);
      expect(field()).not.toBeInTheDocument();
      await advance(1);
      await drawn(() => field() !== null);
      expect(field()).toBeInTheDocument();
    });

    it("a 404 at 100 ms: the page opens at once", async () => {
      await load(100, () =>
        HttpResponse.json(
          { error: { code: "not_found", message: "Not found" } },
          { status: 404 },
        ),
      );
      const noAccess = () =>
        screen.queryByText("You no longer have access to this list");
      await drawn(() => noAccess() !== null);
      expect(noAccess()).toBeInTheDocument();
    });

    // The page's file arrives, or fails to, at 350 ms.
    async function loadFile(path: string, file: () => object) {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
      let release = () => {};
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      const get = async () => {
        await gate;
        return file();
      };
      vi.doMock("./units/units-page.tsx", get);
      vi.doMock("./contacts/contacts-page.tsx", get);
      server.use(
        http.get("/api/catalog", () => HttpResponse.json(smallCatalog)),
      );
      start(path);
      const advance = (ms: number) =>
        act(async () => {
          await vi.advanceTimersByTimeAsync(ms);
        });
      await settle();
      await advance(350);
      release();
      await settle();
      expect(skeleton()).not.toBe(0);
      await advance(449);
      await settle();
      expect(skeleton()).not.toBe(0);
      await advance(1);
    }

    it("the page's file comes at 350 ms: the skeleton stays until 800 ms", async () => {
      await loadFile("/units", () => ({ UnitsPage: () => <p>The units</p> }));
      await until(() => screen.queryByText("The units") !== null);
      expect(screen.getByText("The units")).toBeInTheDocument();
      expect(skeleton()).toBe(0);
    });

    it("the page's file fails at 350 ms: the skeleton stays until 800 ms, then the error shows", async () => {
      const logged = vi.spyOn(console, "error").mockImplementation(() => {});
      await loadFile("/contacts", () => {
        throw new Error("No file");
      });
      await until(() => skeleton() === 0);
      expect(screen.getByRole("alert")).toBeInTheDocument();
      logged.mockRestore();
    });

    it('the session comes at 400 ms on /join: "Opening the invitation…" takes the skeleton\'s place at 800 ms, with no gap', async () => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
      let release = () => {};
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      server.use(
        http.get("/api/auth/get-session", async () => {
          await gate;
          return HttpResponse.json(null);
        }),
        http.get("/api/join", () => delay("infinite")),
      );
      saveJoin("token");
      start("/join");
      const advance = (ms: number) =>
        act(async () => {
          await vi.advanceTimersByTimeAsync(ms);
        });
      await settle();
      await advance(400);
      release();
      await settle();
      await advance(399);
      expect(skeleton()).toBe(1);
      await advance(1);
      await until(() => skeleton() === 0);
      expect(screen.getByText("Opening the invitation…")).toBeInTheDocument();
    });

    it.each([
      ["data", `/lists/${first.id}`, () => field() !== null],
      ["file", "/units", () => screen.queryByText("The units") !== null],
    ])(
      "a later move whose %s comes at 350 ms opens at once",
      async (_, path, open) => {
        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
        let release = () => {};
        const gate = new Promise<void>((resolve) => {
          release = resolve;
        });
        vi.doMock("./units/units-page.tsx", async () => {
          await gate;
          return { UnitsPage: () => <p>The units</p> };
        });
        server.use(
          http.get("/api/lists", () =>
            HttpResponse.json({ lists: threeLists }),
          ),
          http.get("/api/catalog", () => HttpResponse.json(smallCatalog)),
          http.get(`/api/lists/${first.id}`, async () => {
            await gate;
            return found();
          }),
        );
        const router = start();
        await drawn(
          () => screen.queryByRole("link", { name: first.name }) !== null,
        );
        await act(async () => {
          void router.navigate(path);
          await vi.advanceTimersByTimeAsync(350);
        });
        expect(open()).toBe(false);
        release();
        await until(open);
        expect(open()).toBe(true);
      },
    );
  });

  it("NFR-3.4: a direct load of a list draws the frame and the list header at once, the skeleton past 300 ms, then the list", async () => {
    let release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.get("/api/catalog", () => HttpResponse.json(smallCatalog)),
      http.get(`/api/lists/${first.id}`, async () => {
        await gate;
        return HttpResponse.json(detail(first.id, first.name));
      }),
    );
    start(`/lists/${first.id}`);

    expect(await screen.findByRole("main")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Back to lists" }),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("skeleton-card")).not.toBeInTheDocument();
    expect((await screen.findAllByTestId("skeleton-card")).length).toBe(3);

    release();
    expect(
      await screen.findByRole("textbox", { name: "List name" }),
    ).toHaveValue(first.name);
    expect(screen.queryByTestId("skeleton-card")).not.toBeInTheDocument();
  });

  it("NFR-3.4: a move keeps the old page until the next one's data is in", async () => {
    let release = () => {};
    server.use(
      http.get("/api/lists", () => HttpResponse.json({ lists: threeLists })),
      http.get("/api/catalog", () => HttpResponse.json(smallCatalog)),
      http.get(`/api/lists/${first.id}`, async () => {
        await new Promise<void>((resolve) => {
          release = resolve;
        });
        return HttpResponse.json(detail(first.id, first.name));
      }),
    );
    start();
    const link = await row(first.name);
    fireEvent.click(link);

    await waitFor(() => {
      expect(link).toHaveAttribute("aria-busy", "true");
    });
    expect(link.parentElement).toHaveClass("bg-hover");
    expect(screen.getByRole("heading", { name: "Lists" })).toBeVisible();

    release();
    expect(
      await screen.findByRole("textbox", { name: "List name" }),
    ).toHaveValue(first.name);
  });

  it("NFR-3.4: a failed loader request still opens the page with its load error", async () => {
    server.use(
      http.get("/api/lists", () => HttpResponse.json({ lists: threeLists })),
      http.get("/api/catalog", () => HttpResponse.json(smallCatalog)),
      http.get(`/api/lists/${first.id}`, () =>
        HttpResponse.json(
          { error: { code: "internal_error", message: "Boom" } },
          { status: 500 },
        ),
      ),
    );
    start();
    fireEvent.click(await row(first.name));

    expect(
      await screen.findByText("The list could not be loaded."),
    ).toBeVisible();
    expect(document.querySelector("[aria-busy=true]")).toBeNull();
  });

  it("NFR-3.4: the second of two moves wins", async () => {
    let releaseFirst = () => {};
    let releaseSecond = () => {};
    server.use(
      http.get("/api/lists", () => HttpResponse.json({ lists: threeLists })),
      http.get("/api/catalog", () => HttpResponse.json(smallCatalog)),
      http.get(`/api/lists/${first.id}`, async () => {
        await new Promise<void>((resolve) => {
          releaseFirst = resolve;
        });
        return HttpResponse.json(detail(first.id, first.name));
      }),
      http.get(`/api/lists/${second.id}`, async () => {
        await new Promise<void>((resolve) => {
          releaseSecond = resolve;
        });
        return HttpResponse.json(detail(second.id, second.name));
      }),
    );
    const router = start();
    const firstRow = await row(first.name);
    const secondRow = await row(second.name);
    fireEvent.click(firstRow);
    await waitFor(() => {
      expect(firstRow).toHaveAttribute("aria-busy", "true");
    });
    fireEvent.click(secondRow);
    await waitFor(() => {
      expect(secondRow).toHaveAttribute("aria-busy", "true");
    });
    expect(firstRow).not.toHaveAttribute("aria-busy");
    expect(firstRow).not.toHaveClass("bg-hover");

    releaseSecond();
    expect(
      await screen.findByRole("textbox", { name: "List name" }),
    ).toHaveValue(second.name);

    // The first request is still held; its move was dropped, never shown.
    releaseFirst();
    await act(() => delay(50));
    expect(router.state.location.pathname).toBe(`/lists/${second.id}`);
    expect(screen.getByRole("textbox", { name: "List name" })).toHaveValue(
      second.name,
    );
  });

  it("NFR-3.4: Back to a page in the cache draws at once", async () => {
    server.use(
      http.get("/api/lists", () => HttpResponse.json({ lists: threeLists })),
      http.get("/api/catalog", () => HttpResponse.json(smallCatalog)),
      http.get(`/api/lists/${first.id}`, () =>
        HttpResponse.json(detail(first.id, first.name)),
      ),
    );
    const router = start();
    fireEvent.click(await row(first.name));
    await screen.findByRole("textbox", { name: "List name" });
    server.use(
      http.get("/api/lists", async () => {
        await delay("infinite");
        return HttpResponse.json({ lists: threeLists });
      }),
    );

    await act(() => router.navigate(-1));

    expect(await row(second.name)).toBeVisible();
    expect(router.state.navigation.state).toBe("idle");
    expect(document.querySelector("[aria-busy=true]")).toBeNull();
  });

  it("NFR-3.4: Back after a change on the list draws Lists at once, and then its new counts", async () => {
    const lists = (checkedCount: number) =>
      HttpResponse.json({
        lists: [{ ...first, itemCount: 1, checkedCount }, second],
      });
    server.use(
      http.get("/api/lists", () => lists(0)),
      http.get(`/api/lists/${first.id}`, () =>
        HttpResponse.json(listWith(bananas)),
      ),
      http.patch(`/api/lists/${first.id}/items/${bananas.id}`, () =>
        HttpResponse.json({
          ...bananas,
          checkedAt: "2026-10-30T12:00:00.000Z",
        }),
      ),
    );
    const router = start();
    fireEvent.click(await row(first.name));
    fireEvent.click(await screen.findByRole("checkbox", { name: "Bananas" }));
    let answer = () => {};
    server.use(
      http.get("/api/lists", async () => {
        await new Promise<void>((resolve) => {
          answer = resolve;
        });
        return lists(1);
      }),
    );
    await act(() => delay(50));

    await act(() => router.navigate(-1));
    expect(await row(first.name)).toBeVisible();
    expect(router.state.navigation.state).toBe("idle");
    expect(screen.queryByText("1 item · 1 checked")).toBeNull();

    answer();
    expect(await screen.findByText("1 item · 1 checked")).toBeVisible();
  });

  it("OP-161: a move to Lists and to a list makes one request each", async () => {
    const asked: string[] = [];
    server.use(
      http.get("/api/lists", () => {
        asked.push("lists");
        return HttpResponse.json({ lists: threeLists });
      }),
      http.get(`/api/lists/${first.id}`, () => {
        asked.push("list");
        return HttpResponse.json(detail(first.id, first.name));
      }),
    );
    stubMatchMedia({ [desktopQuery]: true });
    start("/design");
    await screen.findByRole("heading", { name: "Colors" });
    // The guest's panel asked too, on the first load only.
    asked.length = 0;

    fireEvent.click(screen.getByRole("link", { name: "Lists" }));
    const link = await row(first.name);
    await act(() => delay(50));
    expect(asked).toEqual(["lists"]);

    fireEvent.click(link);
    await screen.findByRole("textbox", { name: "List name" });
    await act(() => delay(50));
    expect(asked).toEqual(["lists", "list"]);
  });

  it("NFR-3.4: a move after a first load on a page with no loader waits too", async () => {
    let release = () => {};
    // The first ask is the shell's, for the guest's panel; the page's is held.
    let asked = 0;
    server.use(
      http.get("/api/lists", async () => {
        asked += 1;
        if (asked === 1) return HttpResponse.json({ lists: [] });
        await new Promise<void>((resolve) => {
          release = resolve;
        });
        return HttpResponse.json({ lists: threeLists });
      }),
    );
    stubMatchMedia({ [desktopQuery]: true });
    const router = start("/design");
    // The page, so the first load is over: its fallback has the same links, and
    // React replaces them with the shell's.
    await screen.findByRole("heading", { name: "Colors" });
    const link = screen.getByRole("link", { name: "Lists" });
    fireEvent.click(link);

    await waitFor(() => {
      expect(link).toHaveAttribute("aria-busy", "true");
    });
    // Only the link that started the move is busy, and it shows a spinner.
    expect(link.querySelector("svg.lucide-loader-circle")).not.toBeNull();
    const other = screen.getByRole("link", { name: "Catalog" });
    expect(other).not.toHaveAttribute("aria-busy");
    expect(other.querySelector("svg.lucide-loader-circle")).toBeNull();
    expect(router.state.location.pathname).toBe("/design");
    expect(screen.queryByTestId("skeleton-card")).toBeNull();

    release();
    expect(await row(first.name)).toBeVisible();
  });

  it("NFR-3.4: a move from one list to another keeps the first list until the second's data is in", async () => {
    let release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.get("/api/lists", () => HttpResponse.json({ lists: threeLists })),
      http.get("/api/catalog", () => HttpResponse.json(smallCatalog)),
      http.get(`/api/lists/${first.id}`, () =>
        HttpResponse.json(detail(first.id, first.name)),
      ),
      http.get(`/api/lists/${second.id}`, async () => {
        await gate;
        return HttpResponse.json(detail(second.id, second.name));
      }),
    );
    const router = start(`/lists/${first.id}`);
    expect(
      await screen.findByRole("textbox", { name: "List name" }),
    ).toHaveValue(first.name);

    void router.navigate(`/lists/${second.id}`);
    await settle();
    expect(screen.getByRole("textbox", { name: "List name" })).toHaveValue(
      first.name,
    );

    release();
    await waitFor(() => {
      expect(screen.getByRole("textbox", { name: "List name" })).toHaveValue(
        second.name,
      );
    });
  });

  it("NFR-3.4: a move to /import keeps the old page until the answer is in", async () => {
    let release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.get("/api/lists", () => HttpResponse.json({ lists: threeLists })),
      http.get("/api/lists/:id", ({ params }) =>
        HttpResponse.json(detail(String(params.id), "A list")),
      ),
      http.get("/api/import", async () => {
        await gate;
        return HttpResponse.json({
          lists: [{ id: first.id, name: "Guest list", itemCount: 1 }],
          ownProductCount: 0,
          ownCategoryCount: 0,
          ownUnitCount: 0,
          templates: [],
          ownOrderCount: 0,
        });
      }),
    );
    const router = start();
    await row(first.name);

    void router.navigate("/import");
    await settle();
    expect(screen.getByRole("heading", { name: "Lists" })).toBeVisible();
    expect(router.state.location.pathname).toBe("/");

    release();
    expect(await screen.findByText("Guest list")).toBeVisible();
  });

  it("NET-1.1: offline, a move opens the page at once with its skeleton, and its data comes when the connection is back", async () => {
    const breakfast = {
      id: "0198c000-0000-7000-8000-000000000001",
      name: "Breakfast",
      sortByCategory: true,
      categoryOrderId: null,
      currency: "EUR",
      itemCount: 3,
      createdAt: "2026-12-18T12:00:00.000Z",
    };
    server.use(
      http.get("/api/lists", () => HttpResponse.json({ lists: threeLists })),
      http.get("/api/templates", () =>
        HttpResponse.json({ templates: [breakfast] }),
      ),
    );
    const router = start();
    await row(first.name);
    act(() => {
      onlineManager.setOnline(false);
    });

    try {
      await act(() => router.navigate("/templates"));

      expect(router.state.location.pathname).toBe("/templates");
      expect(screen.getByRole("heading", { name: "Templates" })).toBeVisible();
      expect(await screen.findAllByTestId("skeleton-card")).not.toHaveLength(0);
      expect(screen.queryByText(breakfast.name)).toBeNull();
    } finally {
      act(() => {
        onlineManager.setOnline(true);
      });
    }

    expect(await screen.findByText(breakfast.name)).toBeVisible();
  });

  it.each([
    ["list", "/lists", "List name"],
    ["template", "/templates", "Template name"],
  ])(
    "NET-1.1: offline, a %s never opened shows its skeleton under the header, and its items when the connection is back",
    async (_, path, field) => {
      server.use(
        http.get("/api/lists", () => HttpResponse.json({ lists: threeLists })),
        http.get(`/api/lists/${first.id}`, () =>
          HttpResponse.json({ ...listWith(bananas), id: first.id }),
        ),
        http.get(`/api/templates/${first.id}`, () =>
          HttpResponse.json({
            ...listWith(bananas),
            id: first.id,
            createdAt: "2026-12-18T12:00:00.000Z",
          }),
        ),
      );
      const router = start();
      await row(first.name);
      act(() => {
        onlineManager.setOnline(false);
      });

      try {
        await act(() => router.navigate(`${path}/${first.id}`));

        expect(screen.getByRole("link", { name: /^Back to/ })).toBeVisible();
        expect(await screen.findAllByTestId("skeleton-card")).not.toHaveLength(
          0,
        );
      } finally {
        act(() => {
          onlineManager.setOnline(true);
        });
      }

      expect(await screen.findByText(bananas.name)).toBeVisible();
      expect(screen.getByRole("textbox", { name: field })).toBeVisible();
      expect(screen.queryByTestId("skeleton-card")).toBeNull();
    },
  );

  it.each([
    ["/register/resend", "Send a new link · Szop"],
    ["/verify", "Confirm your address · Szop"],
  ])("APP-2.1: %s has its title in the tab", async (path, title) => {
    start(path);

    await waitFor(() => {
      expect(document.title).toBe(title);
    });
  });
});
