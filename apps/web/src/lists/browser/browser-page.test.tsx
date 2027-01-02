// What is tested: the page at /lists/:id/add and /templates/:id/add, opened
// through the real routes with the API's answers replaced: ticking catalog
// products and adding them to the list or template in one request.
//
// Cases:
// - the catalog browser:
//   - ITM-5.1, ITM-5.2: keeps ticks through a search and a collapse and sends
//     them with their details
//   - ITM-5.3: IDs grow in the order of ticking, a retick goes last, a repeat
//     sends the same IDs and a changed tick new ones
//   - ITM-5.4: marks a name on the list or in the haul and does not let it be
//     ticked
//   - ITM-5.6: 3 ticks leave at once, 4 ask by the arrow and by Back
//   - ITM-5.6: with 4 ticks the arrow asks; Cancel stays and Leave leaves
//   - ITM-5.5: Deselect all clears 3 at once and asks for 4
//   - LIM-1.8: a refusal shows, the ticks stay and the next tick removes it
//   - refuses more ticks than a list holds on the screen and sends nothing
//   - goes back in history after adding, with the products in the list and no
//     question
//   - KEY-1.10: Esc while the products are added does not go back twice
//   - replaces the address with the list's after adding when the page was
//     opened directly
//   - SHR-3.2: a list I can't open, and an address that isn't a list ID, show
//     that I have no access
//   - SHR-5.2, SHR-5.3: on somebody else's list a tick goes as its owner has
//     it, without my price in another currency
//   - SHR-4.1: a shopper lands on the list
//   - SHR-4.1: a level that drops while I tick takes me to the list, without a
//     question
//   - the add bar's catalog button opens the page
//   - after the batch:
//     - LIM-1.8: the next press clears the box while it runs
//     - LIM-1.8: Deselect all clears the box, which is not tied to a press
//     - ITM-5.3: a stored batch whose answer is lost comes back as On the
//       list, and a press sends nothing twice
//     - ITM-5.3: after a lost answer whose batch was stored the page says so,
//       until the next tick
//     - a list deleted while the page was open shows no access after a failed
//       press
//     - ITM-5.3: while the save runs ticks, Deselect all, a second press and
//       the arrow do nothing
//   - ITM-5.1: a product's price goes in the request
//   - a search marks the match in the rows
//   - ITM-5.6: leaving by a link asks with 4 ticks
//   - on a desktop the button is at the bottom of the column, with the box
//     above it
// - the catalog browser from a template:
//   - TPL-2.3: the template's button opens the page, two ticks go in one
//     request and the page returns to the template
//   - TPL-2.3: C opens the page from the template
//   - TPL-2.3: a product already in the template says so and cannot be ticked;
//     opened directly, adding ends at the template's address
//   - TPL-2.3: a full template's refusal shows and the ticks stay
//   - TPL-2.3: the leave question speaks of a template
//   - TPL-2.3: a template that is not there says so, with a way to Templates
//   - TPL-2.3: the way back is to Templates while it loads and when it fails
//   - refuses more ticks than a template holds on the screen and sends nothing
//   - TPL-2.3: a template deleted while the page was open says so after a
//     failed press
//   - ticks don't go along in a jump from one add page to another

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
  within,
  type RenderResult,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { createMemoryRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CreateItem, ListItem, ListWithItems } from "@szop/shared";
import { createRoutes } from "../../routes.tsx";
import { smallCatalog } from "../../test/catalog.ts";
import { bananas, listId, listWith, milk } from "../../test/items.ts";
import { stubMatchMedia } from "../../test/match-media.ts";
import { desktopQuery } from "../../shell/use-media-query.ts";
import { server } from "../../test/server.ts";

const addPath = `/lists/${listId}/add`;

// The API as the page sees it; `answer` replaces the batch's answer.
function setup(
  options: {
    items?: ListItem[];
    entries?: (string | { pathname: string; state: unknown })[];
    answer?: () => Response | undefined;
    missing?: boolean;
    // The batch is stored, and its answer is lost.
    lose?: boolean;
    // The batch waits for this before it answers.
    hold?: () => Promise<void> | undefined;
    catalog?: unknown;
    // How the list differs from mine: its level, catalog and currency.
    list?: Partial<ListWithItems>;
  } = {},
) {
  const state = {
    missing: options.missing ?? false,
    lists: 0,
    list: options.list,
  };
  const posted: CreateItem[][] = [];
  // What the server holds after an accepted batch, as a refetch finds it.
  const stored: ListItem[] = [];
  server.use(
    http.get("/api/auth/get-session", () => HttpResponse.json({ ok: true })),
    http.get(`/api/lists/${listId}`, () => {
      state.lists += 1;
      return state.missing
        ? HttpResponse.json(
            { error: { code: "not_found", message: "Not found" } },
            { status: 404 },
          )
        : HttpResponse.json({
            ...listWith(...(options.items ?? []), ...stored),
            ...state.list,
          });
    }),
    http.get("/api/catalog", () =>
      HttpResponse.json(options.catalog ?? smallCatalog),
    ),
    http.post(`/api/lists/${listId}/items/batch`, async ({ request }) => {
      const { items } = (await request.json()) as { items: CreateItem[] };
      posted.push(items);
      await options.hold?.();
      const refused = options.answer?.();
      if (refused) return refused;
      const made = items.map((item) => ({
        ...item,
        quantity: null,
        // The test catalog's IDs are not UUIDs, which the answer needs.
        unitId: null,
        unitLabel: null,
        price: null,
        categoryId: null,
        note: null,
        checkedAt: null,
        checkedBy: null,
      }));
      stored.push(...made);
      if (options.lose) return HttpResponse.error();
      return HttpResponse.json({ items: made }, { status: 201 });
    }),
  );
  const queryClient = new QueryClient();
  const entries = options.entries ?? [
    `/lists/${listId}`,
    { pathname: addPath, state: { fromList: true } },
  ];
  const router = createMemoryRouter(createRoutes(queryClient), {
    initialEntries: entries,
    initialIndex: entries.length - 1,
  });
  const view: RenderResult = render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { router, posted, queryClient, view, state };
}

const open = (user: ReturnType<typeof userEvent.setup>, name: RegExp) =>
  user.click(screen.getByRole("button", { name }));
// A row's name is the product's, then its unit and price when it has them.
const box = (name: string) =>
  screen.getByRole("checkbox", { name: new RegExp(`^${name}( |$)`) });
const tick = (user: ReturnType<typeof userEvent.setup>, name: string) =>
  user.click(box(name));
const add = async (user: ReturnType<typeof userEvent.setup>, name: RegExp) =>
  user.click(await screen.findByRole("button", { name }));

const shelves = Array.from({ length: 501 }, (_, i) => ({
  id: `q${String(i)}`,
  name: `Shelf${String(Math.floor(i / 25) + 10)} thing ${String(i)}`,
  categoryId: "c5",
  unitId: null,
  price: null,
}));
// A search per 25 products: every click renders all the rows on the page, and
// with 501 of them the test took a minute.
function tickShelves() {
  for (let shelf = 10; shelf <= 30; shelf += 1) {
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: `Shelf${String(shelf)}` },
    });
    for (const one of screen.getAllByRole("checkbox")) fireEvent.click(one);
  }
}

describe("the catalog browser", () => {
  it("ITM-1.3: a product's line is in the workspace's currency", async () => {
    const user = userEvent.setup();
    setup({
      catalog: {
        ...smallCatalog,
        currency: "PLN",
        products: [
          {
            id: "p1",
            name: "Eggs",
            categoryId: null,
            unitId: null,
            price: 129,
          },
        ],
      },
    });
    await screen.findByRole("button", { name: /^No category/ });
    await open(user, /^No category/);

    expect(box("Eggs")).toHaveAccessibleName("Eggs 1.29\u00a0zł");
  });

  it("ITM-5.1, ITM-5.2: keeps ticks through a search and a collapse and sends them with their details", async () => {
    const user = userEvent.setup();
    const { posted } = setup();
    await screen.findByRole("heading", { name: "Add to Party" });
    expect(screen.getByRole("button", { name: "Add items" })).toBeDisabled();

    await open(user, /^Dairy & eggs/);
    await tick(user, "Eggs");
    await open(user, /^Bakery/);
    await tick(user, "Bread");
    await user.click(screen.getByRole("button", { name: /^Dairy & eggs/ }));
    expect(
      screen.getByRole("button", {
        name: "Dairy & eggs, 7 products, 1 selected",
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(/^2 selected$/);

    await user.type(screen.getByRole("searchbox"), "ched");
    expect(screen.getByRole("status")).toHaveTextContent(
      "1 product · 2 selected",
    );
    await user.clear(screen.getByRole("searchbox"));
    expect(screen.getByRole("button", { name: "Add 2 items" })).toBeEnabled();

    await user.click(screen.getByRole("button", { name: "Add 2 items" }));
    await waitFor(() => {
      expect(posted).toHaveLength(1);
    });
    expect(posted[0]?.map((item) => ({ ...item, id: undefined }))).toEqual([
      {
        id: undefined,
        name: "Eggs",
        categoryId: "c1",
        unitId: "u1",
        price: null,
      },
      {
        id: undefined,
        name: "Bread",
        categoryId: "c5",
        unitId: null,
        price: null,
      },
    ]);
  });

  it("ITM-5.3: IDs grow in the order of ticking, a retick goes last, a repeat sends the same IDs and a changed tick new ones", async () => {
    const user = userEvent.setup();
    let fail = true;
    const { posted } = setup({
      answer: () => (fail ? HttpResponse.error() : undefined),
    });
    await screen.findByRole("heading", { name: "Add to Party" });
    await open(user, /^Bakery/);
    await tick(user, "Croissant");
    await tick(user, "Bread");
    await tick(user, "Croissant");
    await tick(user, "Croissant");
    await add(user, /^Add 2 items/);
    await screen.findByText("Not saved. Check your connection and try again.");
    await add(user, /^Add 2 items/);
    await waitFor(() => {
      expect(posted).toHaveLength(2);
    });
    expect(posted[0]?.map((item) => item.name)).toEqual(["Bread", "Croissant"]);
    expect(posted[1]?.map((item) => item.id)).toEqual(
      posted[0]?.map((item) => item.id),
    );
    const [first, second] = posted[0] ?? [];
    expect((first?.id ?? "") < (second?.id ?? "")).toBe(true);

    await tick(user, "Croissant");
    fail = false;
    await add(user, /^Add 1 item/);
    await waitFor(() => {
      expect(posted).toHaveLength(3);
    });
    expect(posted[2]?.[0]?.id).not.toBe(first?.id);
  });

  it("ITM-5.4: marks a name on the list or in the haul and does not let it be ticked", async () => {
    const user = userEvent.setup();
    setup({
      items: [
        { ...milk, name: " MILK " },
        { ...bananas, name: "Bread", checkedAt: "2026-10-30T12:00:00.000Z" },
      ],
    });
    await screen.findByRole("heading", { name: "Add to Party" });
    await open(user, /^Dairy & eggs/);
    await open(user, /^Milk, 3/);
    await open(user, /^Bakery/);
    const row = document.querySelector<HTMLElement>('[data-product-id="p3"]');
    expect(within(row as HTMLElement).getByText("On the list")).toBeVisible();
    expect(screen.queryByRole("checkbox", { name: "Milk" })).toBeNull();
    const bread = document.querySelector<HTMLElement>('[data-product-id="p8"]');
    expect(within(bread as HTMLElement).getByText("In the cart")).toBeVisible();
    expect(screen.queryByRole("checkbox", { name: "Bread" })).toBeNull();
  });

  it("ITM-5.6: 3 ticks leave at once, 4 ask by the arrow and by Back", async () => {
    const user = userEvent.setup();
    const { router } = setup();
    await screen.findByRole("heading", { name: "Add to Party" });
    await open(user, /^Bakery/);
    await tick(user, "Bread");
    await tick(user, "Croissant");
    await tick(user, "Wholegrain seeded rye bread with caraway");
    await user.click(screen.getByRole("button", { name: "Back" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/lists/${listId}`);
    });
  });

  it("ITM-5.6: with 4 ticks the arrow asks; Cancel stays and Leave leaves", async () => {
    const user = userEvent.setup();
    const { router } = setup();
    await screen.findByRole("heading", { name: "Add to Party" });
    await open(user, /^Bakery/);
    await open(user, /^Dairy & eggs/);
    for (const name of ["Bread", "Croissant", "Eggs", "Crème fraîche"])
      await tick(user, name);
    await user.click(screen.getByRole("button", { name: "Back" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(
      within(dialog).getByText("Leave without adding?"),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        "4 products are selected. They won't be added to the list.",
      ),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(router.state.location.pathname).toBe(addPath);
    expect(screen.getByRole("button", { name: "Add 4 items" })).toBeEnabled();

    void router.navigate(-1);
    await user.click(await screen.findByRole("button", { name: "Leave" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/lists/${listId}`);
    });
  });

  it("ITM-5.5: Deselect all clears 3 at once and asks for 4", async () => {
    const user = userEvent.setup();
    setup();
    await screen.findByRole("heading", { name: "Add to Party" });
    await open(user, /^Bakery/);
    for (const name of [
      "Bread",
      "Croissant",
      "Wholegrain seeded rye bread with caraway",
    ])
      await tick(user, name);
    await user.click(screen.getByRole("button", { name: "Deselect all" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.getByRole("button", { name: "Add items" })).toBeDisabled();

    await open(user, /^Dairy & eggs/);
    for (const name of ["Bread", "Croissant", "Eggs", "Crème fraîche"])
      await tick(user, name);
    await user.click(screen.getByRole("button", { name: "Deselect all" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(
      within(dialog).getByText("Deselect 4 products?"),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        "This also clears the ones in closed categories.",
      ),
    ).toBeInTheDocument();
    await user.click(
      within(dialog).getByRole("button", { name: "Deselect all" }),
    );
    expect(screen.getByRole("button", { name: "Add items" })).toBeDisabled();
  });

  it("LIM-1.8: a refusal shows, the ticks stay and the next tick removes it", async () => {
    const user = userEvent.setup();
    setup({
      answer: () =>
        HttpResponse.json(
          {
            error: {
              code: "quota_exceeded",
              message: "Nothing was added. This list has 499 items.",
            },
          },
          { status: 409 },
        ),
    });
    await screen.findByRole("heading", { name: "Add to Party" });
    await open(user, /^Bakery/);
    await tick(user, "Bread");
    await tick(user, "Croissant");
    await add(user, /^Add 2 items/);
    expect(
      await screen.findByText("Nothing was added. This list has 499 items."),
    ).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Bread" })).toBeChecked();
    await tick(user, "Bread");
    expect(
      screen.queryByText("Nothing was added. This list has 499 items."),
    ).toBeNull();
  });

  it("refuses more ticks than a list holds on the screen and sends nothing", async () => {
    const user = userEvent.setup();
    const { posted } = setup();
    server.use(
      http.get("/api/catalog", () =>
        HttpResponse.json({ ...smallCatalog, products: shelves }),
      ),
    );
    await screen.findByRole("heading", { name: "Add to Party" });
    tickShelves();
    await add(user, /^Add 501 items/);
    expect(
      await screen.findByText(/A list holds at most 500 items/),
    ).toBeInTheDocument();
    expect(posted).toHaveLength(0);
  });

  it("goes back in history after adding, with the products in the list and no question", async () => {
    const user = userEvent.setup();
    const { router, queryClient } = setup();
    await screen.findByRole("heading", { name: "Add to Party" });
    await open(user, /^Bakery/);
    for (const name of [
      "Bread",
      "Croissant",
      "Wholegrain seeded rye bread with caraway",
    ])
      await tick(user, name);
    await open(user, /^Dairy & eggs/);
    await tick(user, "Eggs");
    await add(user, /^Add 4 items/);
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/lists/${listId}`);
    });
    expect(router.state.historyAction).toBe("POP");
    const cached = queryClient.getQueryData<{ items: ListItem[] }>([
      "lists",
      listId,
    ]);
    expect(cached?.items.map((item) => item.name)).toEqual([
      "Bread",
      "Croissant",
      "Wholegrain seeded rye bread with caraway",
      "Eggs",
    ]);
    await screen.findByRole("combobox", { name: "Add an item to Party" });
    expect(screen.getByText("Bread")).toBeInTheDocument();
  });

  it("KEY-1.10: Esc while the products are added does not go back twice", async () => {
    const user = userEvent.setup();
    const held = Promise.withResolvers<undefined>();
    const { router, posted } = setup({
      entries: [
        "/",
        `/lists/${listId}`,
        { pathname: addPath, state: { fromList: true } },
      ],
      hold: () => held.promise,
    });
    await screen.findByRole("heading", { name: "Add to Party" });
    await open(user, /^Bakery/);
    await tick(user, "Bread");
    await add(user, /^Add 1 item/);
    await waitFor(() => {
      expect(posted).toHaveLength(1);
    });
    await user.keyboard("{Escape}gc");
    held.resolve(undefined);
    await screen.findByRole("combobox", { name: "Add an item to Party" });
    expect(router.state.location.pathname).toBe(`/lists/${listId}`);
  });

  it("replaces the address with the list's after adding when the page was opened directly", async () => {
    const user = userEvent.setup();
    const { router } = setup({ entries: [addPath] });
    await screen.findByRole("heading", { name: "Add to Party" });
    await open(user, /^Bakery/);
    await tick(user, "Bread");
    await add(user, /^Add 1 item/);
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/lists/${listId}`);
    });
    expect(router.state.historyAction).toBe("REPLACE");
  });

  const noAccess = "You no longer have access to this list";

  it.each([
    ["a list I can't open", addPath, true],
    ["an address that isn't a list ID", "/lists/nope/add", false],
  ])("SHR-3.2: %s shows that I have no access", async (_, path, missing) => {
    setup({ missing, entries: [path] });
    expect(
      await screen.findByRole("heading", { name: noAccess }),
    ).toBeInTheDocument();
  });

  it("SHR-5.2, SHR-5.3: on somebody else's list a tick goes as its owner has it, without my price in another currency", async () => {
    const user = userEvent.setup();
    const id = (n: string) => `0198c000-0000-7000-8000-${n.padStart(12, "0")}`;
    const { posted } = setup({
      catalog: {
        ...smallCatalog,
        products: smallCatalog.products.map((p) => ({ ...p, price: 129 })),
      },
      list: {
        role: "editor",
        currency: "PLN",
        catalog: {
          categories: [
            { id: id("1"), parentId: null, position: 0, name: "Bakery" },
          ],
          units: [{ id: id("2"), name: "pcs", step: 1000 }],
        },
      },
    });
    await screen.findByRole("heading", { name: "Add to Party" });
    await open(user, /^Bakery/);
    await tick(user, "Croissant");
    await add(user, /^Add 1 item/);

    await waitFor(() => {
      expect(posted[0]).toMatchObject([
        { name: "Croissant", categoryId: id("1"), unitId: id("2") },
      ]);
    });
    expect(posted[0]?.[0]?.price).toBeNull();
  });

  it("SHR-4.1: a shopper lands on the list", async () => {
    const { router } = setup({
      list: { role: "shopper" },
      entries: [addPath],
    });
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/lists/${listId}`);
    });
    expect(router.state.historyAction).toBe("REPLACE");
  });

  it("SHR-4.1: a level that drops while I tick takes me to the list, without a question", async () => {
    const user = userEvent.setup();
    const { router, queryClient, state } = setup();
    await screen.findByRole("heading", { name: "Add to Party" });
    await open(user, /^Bakery/);
    for (const name of ["Bread", "Croissant", "Wholegrain"])
      await user.click(
        screen.getByRole("checkbox", { name: new RegExp(`^${name}`) }),
      );
    await open(user, /^Dairy & eggs/);
    await tick(user, "Eggs");
    state.list = { role: "shopper" };
    await queryClient.invalidateQueries({ queryKey: ["lists", listId] });

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/lists/${listId}`);
    });
    expect(screen.queryByText("Leave without adding?")).not.toBeInTheDocument();
  });

  it("the add bar's catalog button opens the page", async () => {
    const user = userEvent.setup();
    const { router } = setup({ entries: [`/lists/${listId}`] });
    await user.click(
      await screen.findByRole("link", { name: "Add from the catalog" }),
    );
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(addPath);
    });
    await user.click(await screen.findByRole("button", { name: "Back" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/lists/${listId}`);
    });
  });

  describe("after the batch", () => {
    afterEach(() => {
      vi.unstubAllGlobals();
    });

    const bread = async (user: ReturnType<typeof userEvent.setup>) => {
      await screen.findByRole("heading", { name: "Add to Party" });
      await open(user, /^Bakery/);
      await tick(user, "Bread");
    };

    it.each([
      [404, "not_found", /You no longer have access/],
      [429, "too_many_requests", /Too many requests, wait a minute\./],
      [400, "bad_request", /The products weren't added\. Try again\./],
      [500, "internal", /Not saved\. Check your connection and try again\./],
      [503, "service_unavailable", /Not saved\. Try again in a few minutes\./],
    ])(
      "LIM-1.8: a %s answer says its own words",
      async (status, code, text) => {
        const user = userEvent.setup();
        const { state } = setup({
          answer: () => {
            if (status === 404) state.missing = true;
            return HttpResponse.json(
              { error: { code, message: "Too many requests, wait a minute." } },
              { status },
            );
          },
        });
        await bread(user);
        await add(user, /^Add 1 item/);
        expect(await screen.findByText(text)).toBeInTheDocument();
      },
    );

    it("LIM-1.8: the next press clears the box while it runs", async () => {
      const user = userEvent.setup();
      let calls = 0;
      let presses = 0;
      let release = () => {};
      const second = new Promise<void>((resolve) => {
        release = resolve;
      });
      const { posted } = setup({
        hold: () => (++presses === 2 ? second : undefined),
        answer: () => {
          calls += 1;
          return calls === 1
            ? HttpResponse.json(
                { error: { code: "bad_request", message: "no" } },
                { status: 400 },
              )
            : undefined;
        },
      });
      await bread(user);
      await add(user, /^Add 1 item/);
      await screen.findByText("The products weren't added. Try again.");
      await add(user, /^Add 1 item/);
      await waitFor(() => {
        expect(posted).toHaveLength(2);
      });
      expect(
        screen.queryByText("The products weren't added. Try again."),
      ).toBeNull();
      release();
    });

    it("LIM-1.8: Deselect all clears the box, which is not tied to a press", async () => {
      const user = userEvent.setup();
      setup({
        answer: () =>
          HttpResponse.json(
            { error: { code: "bad_request", message: "no" } },
            { status: 400 },
          ),
      });
      await bread(user);
      await tick(user, "Croissant");
      await add(user, /^Add 2 items/);
      await screen.findByText("The products weren't added. Try again.");
      await user.click(screen.getByRole("button", { name: "Deselect all" }));
      expect(
        screen.queryByText("The products weren't added. Try again."),
      ).toBeNull();
    });

    it("ITM-5.3: a stored batch whose answer is lost comes back as On the list, and a press sends nothing twice", async () => {
      const user = userEvent.setup();
      const { posted, state } = setup({ lose: true });
      await bread(user);
      await add(user, /^Add 1 item/);
      await waitFor(() => {
        expect(state.lists).toBeGreaterThan(1);
      });
      const row = document.querySelector<HTMLElement>('[data-product-id="p8"]');
      expect(
        await within(row as HTMLElement).findByText("On the list"),
      ).toBeVisible();
      expect(screen.queryByRole("checkbox", { name: /^Bread/ })).toBeNull();
      expect(screen.getByRole("button", { name: "Add items" })).toBeDisabled();
      expect(posted).toHaveLength(1);
    });

    it("ITM-5.3: after a lost answer whose batch was stored the page says so, until the next tick", async () => {
      const user = userEvent.setup();
      setup({ lose: true });
      await bread(user);
      await add(user, /^Add 1 item/);

      expect(
        await screen.findByText("The products were added."),
      ).toHaveAttribute("role", "status");
      expect(
        screen.queryByText(/Check your connection and try again/),
      ).toBeNull();
      await tick(user, "Croissant");
      expect(screen.queryByText("The products were added.")).toBeNull();
      await tick(user, "Croissant");
      expect(screen.queryByText("The products were added.")).toBeNull();
    });

    it("a list deleted while the page was open shows no access after a failed press", async () => {
      const user = userEvent.setup();
      const { state } = setup({
        answer: () => {
          state.missing = true;
          return HttpResponse.json(
            { error: { code: "not_found", message: "Not found" } },
            { status: 404 },
          );
        },
      });
      await bread(user);
      await add(user, /^Add 1 item/);
      expect(
        await screen.findByRole("heading", { name: noAccess }),
      ).toBeInTheDocument();
    });

    it("ITM-5.3: while the save runs ticks, Deselect all, a second press and the arrow do nothing", async () => {
      const user = userEvent.setup();
      let release = () => {};
      const hold = new Promise<void>((resolve) => {
        release = resolve;
      });
      const { posted, router } = setup({ hold: () => hold });
      await bread(user);
      await tick(user, "Croissant");
      await add(user, /^Add 2 items/);
      await waitFor(() => {
        expect(posted).toHaveLength(1);
      });

      const croissant = screen.getByRole("checkbox", { name: /^Croissant/ });
      expect(croissant).toHaveAttribute("aria-disabled", "true");
      expect(croissant).toBeEnabled();
      croissant.focus();
      await user.click(croissant);
      expect(croissant).toBeChecked();
      expect(croissant).toHaveFocus();
      await user.click(screen.getByRole("button", { name: "Deselect all" }));
      expect(screen.getByRole("checkbox", { name: /^Bread/ })).toBeChecked();
      const back = screen.getByRole("button", { name: "Back" });
      expect(back).toHaveAttribute("aria-disabled", "true");
      await user.click(back);
      fireEvent.click(screen.getByRole("button", { name: /^Add 2 items/ }));
      expect(posted).toHaveLength(1);
      expect(router.state.location.pathname).toBe(addPath);

      release();
      await waitFor(() => {
        expect(router.state.location.pathname).toBe(`/lists/${listId}`);
      });
    });

    it("ITM-5.1: a product's price goes in the request", async () => {
      const user = userEvent.setup();
      const priced = {
        ...smallCatalog,
        products: smallCatalog.products.map((p) =>
          p.id === "p8" ? { ...p, price: 129 } : p,
        ),
      };
      const { posted } = setup({ catalog: priced });
      await bread(user);
      expect(box("Bread")).toHaveAccessibleName(/^Bread .*1\.29/);
      await add(user, /^Add 1 item/);
      await waitFor(() => {
        expect(posted[0]?.[0]?.price).toBe(129);
      });
    });

    it("a search marks the match in the rows", async () => {
      const user = userEvent.setup();
      setup();
      await bread(user);
      expect(box("Bread")).toBeChecked();
      await user.type(screen.getByRole("searchbox"), "ched");
      expect(document.querySelector("mark")).toHaveTextContent(/ched/i);
    });

    it("ITM-5.6: leaving by a link asks with 4 ticks", async () => {
      const user = userEvent.setup();
      const { router } = setup();
      await screen.findByRole("heading", { name: "Add to Party" });
      await open(user, /^Bakery/);
      await open(user, /^Dairy & eggs/);
      for (const name of ["Bread", "Croissant", "Eggs", "Crème fraîche"])
        await tick(user, name);
      void router.navigate("/lists");
      expect(await screen.findByRole("alertdialog")).toBeInTheDocument();
      expect(router.state.location.pathname).toBe(addPath);
    });

    it("on a desktop the button is at the bottom of the column, with the box above it", async () => {
      stubMatchMedia({ [desktopQuery]: true });
      const user = userEvent.setup();
      setup({
        answer: () =>
          HttpResponse.json(
            { error: { code: "bad_request", message: "no" } },
            { status: 400 },
          ),
      });
      await bread(user);
      const button = screen.getByRole("button", { name: /^Add 1 item/ });
      expect(button.parentElement).toHaveClass("sticky", "bottom-0");
      await user.click(button);
      const alert = await screen.findByText(
        "The products weren't added. Try again.",
      );
      expect(button.parentElement).toContainElement(alert);
      expect(
        alert.compareDocumentPosition(button) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });
  });
});

const templateId = "0198c000-0000-7000-8000-000000000001";
const templatePath = `/templates/${templateId}`;

// A template with Bread and the API's answers for it.
function setupTemplate(
  options: {
    path?: string;
    // The template is deleted while the page is open.
    gone?: () => boolean;
    answer?: () => Response;
    missing?: boolean;
    catalog?: unknown;
  } = {},
) {
  const posted: CreateItem[][] = [];
  const item = (id: string, name: string) => ({
    id,
    name,
    quantity: null,
    unitId: null,
    unitLabel: null,
    price: null,
    categoryId: null,
    note: null,
  });
  const items = [item(bananas.id, "Bread")];
  server.use(
    http.get("/api/auth/get-session", () => HttpResponse.json({ ok: true })),
    http.get(`/api/templates/${templateId}`, () =>
      options.missing || options.gone?.()
        ? HttpResponse.json(
            { error: { code: "not_found", message: "Not found" } },
            { status: 404 },
          )
        : HttpResponse.json({
            id: templateId,
            name: "Weekly",
            sortByCategory: true,
            categoryOrderId: null,
            currency: "EUR",
            itemCount: items.length,
            createdAt: "2026-12-18T12:00:00.000Z",
            items,
            categoryOrder: null,
          }),
    ),
    http.get("/api/catalog", () =>
      HttpResponse.json(options.catalog ?? smallCatalog),
    ),
    http.post(
      `/api/templates/${templateId}/items/batch`,
      async ({ request }) => {
        const body = (await request.json()) as { items: CreateItem[] };
        posted.push(body.items);
        const refused = options.answer?.();
        if (refused) return refused;
        const made = body.items.map(({ id, name }) => item(id, name));
        items.push(...made);
        return HttpResponse.json({ items: made }, { status: 201 });
      },
    ),
  );
  const queryClient = new QueryClient();
  const router = createMemoryRouter(createRoutes(queryClient), {
    initialEntries: [options.path ?? `${templatePath}/add`],
  });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { router, posted };
}

describe("the catalog browser from a template", () => {
  afterEach(() => {
    onlineManager.setOnline(true);
  });

  it("TPL-2.3: the template's button opens the page, two ticks go in one request and the page returns to the template", async () => {
    const user = userEvent.setup();
    const { router, posted } = setupTemplate({ path: templatePath });
    await user.click(
      await screen.findByRole("link", { name: "Add from the catalog" }),
    );
    await screen.findByRole("heading", { name: "Add to Weekly" });
    expect(router.state.location.pathname).toBe(`${templatePath}/add`);
    await open(user, /^Bakery/);
    await tick(user, "Croissant");
    await open(user, /^Dairy & eggs/);
    await tick(user, "Eggs");
    await add(user, /^Add 2 items/);
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(templatePath);
    });
    expect(posted.map((batch) => batch.map((one) => one.name))).toEqual([
      ["Croissant", "Eggs"],
    ]);
    // The address changes before the browser's page is gone.
    await screen.findByRole("textbox", { name: "Template name" });
    expect(screen.getByText("Croissant")).toBeInTheDocument();
    expect(screen.getByText("Eggs")).toBeInTheDocument();
  });

  it("TPL-2.3: C opens the page from the template", async () => {
    const user = userEvent.setup();
    const { router } = setupTemplate({ path: templatePath });
    await screen.findByRole("link", { name: "Add from the catalog" });
    await user.keyboard("c");
    await screen.findByRole("heading", { name: "Add to Weekly" });
    expect(router.state.location.pathname).toBe(`${templatePath}/add`);
  });

  it("TPL-2.3: a product already in the template says so; opened directly, adding ends at the template", async () => {
    const user = userEvent.setup();
    const { router } = setupTemplate();
    await screen.findByRole("heading", { name: "Add to Weekly" });
    await open(user, /^Bakery/);
    expect(screen.getByText("In the template")).toBeInTheDocument();
    expect(screen.queryByRole("checkbox", { name: /^Bread/ })).toBeNull();
    await tick(user, "Croissant");
    await add(user, /^Add 1 item/);
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(templatePath);
    });
    expect(router.state.historyAction).toBe("REPLACE");
  });

  it("TPL-2.3: a full template's refusal shows and the ticks stay", async () => {
    const user = userEvent.setup();
    const message = "Nothing was added. This template has 500 items.";
    setupTemplate({
      answer: () =>
        HttpResponse.json(
          { error: { code: "quota_exceeded", message } },
          { status: 409 },
        ),
    });
    await screen.findByRole("heading", { name: "Add to Weekly" });
    await open(user, /^Bakery/);
    await tick(user, "Croissant");
    await add(user, /^Add 1 item/);
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(box("Croissant")).toBeChecked();
  });

  it("TPL-2.3: the leave question speaks of a template", async () => {
    const user = userEvent.setup();
    const products = Array.from({ length: 4 }, (_, i) => ({
      id: `q${String(i)}`,
      name: `Thing ${String(i)}`,
      categoryId: "c5",
      unitId: null,
      price: null,
    }));
    const { posted } = setupTemplate({
      catalog: { ...smallCatalog, products },
    });
    await screen.findByRole("heading", { name: "Add to Weekly" });
    await open(user, /^Bakery/);
    for (let i = 0; i < 4; i += 1) await tick(user, `Thing ${String(i)}`);
    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(
      await screen.findByText(
        "4 products are selected. They won't be added to the template.",
      ),
    ).toBeInTheDocument();
    expect(posted).toEqual([]);
  });

  it("TPL-2.3: a template that is not there says so, with a way to Templates", async () => {
    setupTemplate({ missing: true });
    expect(
      await screen.findByText("This template doesn't exist or was deleted."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Back to templates" }),
    ).toHaveAttribute("href", "/templates");
  });

  it.each([
    // Offline the loader asks for nothing, and the page waits on its own.
    ["while it loads", undefined],
    ["when it fails", 500],
  ])("TPL-2.3: the way back is to Templates %s", async (_, status) => {
    server.use(
      http.get("/api/auth/get-session", () => HttpResponse.json({ ok: true })),
      http.get(`/api/templates/${templateId}`, () => {
        return HttpResponse.json(
          { error: { code: "internal", message: "x" } },
          { status: status ?? 500 },
        );
      }),
      http.get("/api/catalog", () => HttpResponse.json(smallCatalog)),
    );
    if (!status) onlineManager.setOnline(false);
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const router = createMemoryRouter(createRoutes(queryClient), {
      initialEntries: [`${templatePath}/add`],
    });
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    if (status) await screen.findByText("The template could not be loaded.");
    expect(
      await screen.findByRole("link", { name: "Back to templates" }),
    ).toHaveAttribute("href", "/templates");
  });

  it("refuses more ticks than a template holds on the screen and sends nothing", async () => {
    const user = userEvent.setup();
    const { posted } = setupTemplate({
      catalog: { ...smallCatalog, products: shelves },
    });
    await screen.findByRole("heading", { name: "Add to Weekly" });
    tickShelves();
    await add(user, /^Add 501 items/);
    expect(
      await screen.findByText(/A template holds at most 500 items/),
    ).toBeInTheDocument();
    expect(posted).toHaveLength(0);
  });

  it("TPL-2.3: a template deleted while the page was open says so after a failed press", async () => {
    const user = userEvent.setup();
    let gone = false;
    setupTemplate({
      gone: () => gone,
      answer: () => {
        gone = true;
        return HttpResponse.json(
          { error: { code: "not_found", message: "Not found" } },
          { status: 404 },
        );
      },
    });
    await screen.findByRole("heading", { name: "Add to Weekly" });
    await open(user, /^Bakery/);
    await tick(user, "Croissant");
    await add(user, /^Add 1 item/);
    expect(
      await screen.findByText("This template doesn't exist or was deleted."),
    ).toBeInTheDocument();
  });

  it("ticks don't go along in a jump from one add page to another", async () => {
    const user = userEvent.setup();
    const { router } = setupTemplate();
    server.use(
      http.get(`/api/lists/${listId}`, () => HttpResponse.json(listWith())),
    );
    await screen.findByRole("heading", { name: "Add to Weekly" });
    await act(() => router.navigate(addPath));
    await screen.findByRole("heading", { name: "Add to Party" });
    await act(() => router.navigate(-1));
    await screen.findByRole("heading", { name: "Add to Weekly" });
    await open(user, /^Bakery/);
    await tick(user, "Croissant");

    // Both are cached by now, so the page is not drawn from its skeleton.
    await act(() => router.navigate(1));

    await screen.findByRole("heading", { name: "Add to Party" });
    expect(screen.getByRole("button", { name: "Add items" })).toBeDisabled();
  });
});
