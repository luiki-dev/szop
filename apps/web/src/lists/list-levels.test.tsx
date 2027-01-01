// What is tested: the list's page by the level of the person on it: what each
// level is offered, the lists shared with me, who took an item, a list that is
// gone or no longer mine, and the item's window of a shopper.
//
// Cases:
// - what each level can do:
//   - SHR-4.2, SHR-4.3, ORD-5.4: the menu holds exactly the entries of the level
//   - SHR-4.1, SHR-4.2: the page has exactly the controls of the level
//   - SHR-4.5: an archived shared list has no control that changes it
//   - SHR-4.1: a shopper's empty list says so, with no add bar and no cart
//   - SHR-4.1: a shopper's letters for removing and renaming do nothing
//   - SHR-3.4: Leave list in the menu asks, leaves and goes to Lists, also when
//     the event of my leaving comes before its answer
//   - the mark of a shared list stands where the logo was
//   - a change refused for the level brings the screen up to it
// - a level the owner changes while the list is open (SHR-3.1):
//   - the add bar goes for a shopper, and comes back for an editor
//   - the editor's window becomes the shopper's, with the note being written,
//     on the list and in the cart's drawer
//   - so does one whose save is refused for the level, before the event comes
// - a list shared with me:
//   - SHR-5.1: the cards follow the owner's categories
//   - a failing catalog of mine does not show on it
// - what the page waits for:
//   - SHR-5.1: my own list and my catalog are asked side by side
//   - SHR-5.1: a list shared with me does not wait for my catalog
//   - SHR-5.1: a cached list of my own still waits for my catalog
//   - SHR-4.1: a shopper's list, known from Lists or from its own page, asks
//     for no catalog
// - who took an item:
//   - SHR-4.6: the cart's rows say who, "You" for me and "Guest 1"
//   - SHR-4.6: nothing on a list with nobody else, or for a person gone
//   - SHR-4.6: an item I check is mine before the answer
//   - undoing the removal of a checked item sends who checked it
//   - SHR-4.1: becoming a shopper takes the removal's Undo away for good
//   - SHR-4.1: a shopper removes nothing from the cart
// - no access:
//   - SHR-3.2: a 404 under an open window shows the page, and Lists is asked
//   - SHR-3.2: taken off the list, the page replaces an open window at once
//   - SHR-3.2: a change answered "not found" asks for the list again
//   - SHR-3.2: deleting my own list never shows it
//   - SHR-3.2, SHR-3.4: Lists, opened from a list taken away or left, does not
//     draw it while it asks
// - the shopper's item window:
//   - SHR-4.1: the facts as text and the note as a field
//   - SHR-4.1: saving sends the note with what it was written from
//   - SHR-4.1: saving without a change sends nothing
//   - SYN-2.2: a note changed meanwhile shows the two versions
//   - a list archived meanwhile keeps the window with the note I typed
//   - an item gone meanwhile says so and only closes

import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ListItem, ListWithItems, Person } from "@szop/shared";
import { QueryClient } from "@tanstack/react-query";
import { delay, http, HttpResponse } from "msw";
import { createMemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { createRoutes } from "../routes.tsx";
import { changedByOther } from "../test/event-source.ts";
import { bananas, listId, listWith, milk } from "../test/items.ts";
import { renderApp } from "../test/render-app.tsx";
import { server } from "../test/server.ts";

const me = "01890000-0000-7000-8000-000000000001";
const marta = "01890000-0000-7000-8000-000000000002";
const guest = "01890000-0000-7000-8000-000000000003";
const gone = "01890000-0000-7000-8000-000000000004";

type Level = ListWithItems["role"];
const dairy = {
  id: "0198d000-0000-7000-8000-000000000001",
  parentId: null,
  name: "Marta's dairy",
  position: 1,
};
const litre = {
  id: "0198e000-0000-7000-8000-000000000001",
  name: "l",
  step: 1,
};

const person = (
  id: string,
  name: string | null,
  role: Level,
  you = false,
): Person => ({
  id,
  name,
  guestNumber: name === null ? 1 : null,
  role,
  you,
});

const people = (mine: Level): Person[] =>
  mine === "owner"
    ? [
        person(me, "Ada", "owner", true),
        person(marta, "Marta", "editor"),
        person(guest, null, "shopper"),
      ]
    : [
        person(marta, "Marta", "owner"),
        person(me, "Ada", mine, true),
        person(guest, null, "shopper"),
      ];

const inCart = (item: ListItem, checkedBy: string | null): ListItem => ({
  ...item,
  checkedAt: "2026-12-28T10:00:00.000Z",
  checkedBy,
});

const butter: ListItem = {
  ...bananas,
  id: "0198b000-0000-7000-8000-000000000003",
  name: "Butter",
  categoryId: dairy.id,
  quantity: 2000,
  unitId: litre.id,
  price: 420,
  note: "Salted",
};

function theList(
  role: Level,
  extra: Partial<ListWithItems> = {},
): ListWithItems {
  return {
    ...listWith(butter, inCart(milk, marta)),
    name: "Party",
    role,
    people: people(role),
    members: role === "owner" ? [marta, guest] : [],
    catalog: role === "owner" ? null : { categories: [dairy], units: [litre] },
    ...extra,
  };
}

function serve(list: ListWithItems) {
  const state = {
    list: list as ListWithItems | null,
    catalog: 0,
    lists: 0,
    patches: [] as unknown[],
    posts: [] as unknown[],
  };
  const notFound = () =>
    HttpResponse.json(
      { error: { code: "not_found", message: "Not found" } },
      { status: 404 },
    );
  server.use(
    http.get("/api/auth/get-session", () =>
      HttpResponse.json({
        user: { name: "Ada", email: "ada@example.com", isAnonymous: false },
      }),
    ),
    http.get("/api/lists", () => {
      state.lists++;
      return HttpResponse.json({ lists: state.list ? [state.list] : [] });
    }),
    http.get("/api/lists/:id", () =>
      state.list ? HttpResponse.json(state.list) : notFound(),
    ),
    http.get("/api/catalog", () => {
      state.catalog++;
      return HttpResponse.json({
        categories: [dairy],
        products: [],
        units: [litre],
        timesListed: {},
        currency: "EUR",
      });
    }),
    http.patch("/api/lists/:id/items/:item", async ({ request, params }) => {
      const body = (await request.json()) as Partial<ListItem>;
      state.patches.push(body);
      const item = state.list?.items.find((one) => one.id === params["item"]);
      return item ? HttpResponse.json({ ...item, ...body }) : notFound();
    }),
    http.post("/api/lists/:id/items", async ({ request }) => {
      const body = (await request.json()) as ListItem;
      state.posts.push(body);
      return HttpResponse.json(body, { status: 201 });
    }),
    http.delete("/api/lists/:id/items/:item", () => {
      return new HttpResponse(null, { status: 204 });
    }),
    http.delete("/api/lists/:id/people/me", () => {
      state.list = null;
      return new HttpResponse(null, { status: 204 });
    }),
    http.delete("/api/lists/:id", () => {
      state.list = null;
      return new HttpResponse(null, { status: 204 });
    }),
  );
  return state;
}

const user = () => userEvent.setup();

async function open(list: ListWithItems) {
  const state = serve(list);
  const router = await renderApp(`/lists/${listId}`);
  await screen.findByRole("heading", { level: 1, name: "Party" });
  return { state, router };
}

const main = () => within(screen.getByRole("main"));

// Every control of the page, as "role: name"; a row's and the cart's names
// without their sums.
const controls = () =>
  ["link", "button", "textbox", "checkbox", "combobox"].flatMap((role) =>
    main()
      .queryAllByRole(role)
      .map((one) => {
        const label =
          one.getAttribute("aria-label") ??
          (one as HTMLInputElement).labels?.[0]?.textContent ??
          one.textContent;
        return `${role}: ${label.replace(/^(Butter|Cart).+/, "$1")}`;
      }),
  );

async function menu() {
  await user().click(screen.getByRole("button", { name: "List actions" }));
  const popup = await screen.findByRole("menu");
  return Array.from(
    popup.querySelectorAll<HTMLElement>('[role^="menuitem"]'),
    (one) => one.textContent.replace(/(PLN|EUR)$/, "").trim(),
  );
}

const archived = { archivedAt: "2026-12-20T10:00:00.000Z" };

describe("what each level can do", () => {
  const owner = [
    "Who has accessS",
    "List noteShift+N",
    "Sort by category",
    "Ask for quantity",
    "Categories orderCurrent orderO",
    "Currency",
    "Duplicate",
    "Save as template",
    "RenameR",
    "ArchiveV",
    "DeleteD",
  ];
  const editor = [
    "Who has accessS",
    "List noteShift+N",
    "Sort by category",
    "Ask for quantity",
    "Leave list",
  ];
  const shopper = editor.filter((entry) => entry !== "Sort by category");

  it.each([
    ["owner", {}, owner],
    ["editor", {}, editor],
    ["shopper", {}, shopper],
    [
      "owner",
      archived,
      [
        "Who has accessS",
        "Duplicate",
        "Save as template",
        "UnarchiveV",
        "DeleteD",
      ],
    ],
    ["editor", archived, ["Who has accessS", "Leave list"]],
    ["shopper", archived, ["Who has accessS", "Leave list"]],
  ] as const)(
    "SHR-4.2, SHR-4.3, ORD-5.4: the menu of the %s holds exactly its entries (%o)",
    async (role, extra, entries) => {
      await open(theList(role, extra));
      expect(await menu()).toEqual(entries);
    },
  );

  const header = [
    "link: Back to lists",
    "button: Party: shared with me",
    "button: List actions",
  ];
  const items = ["checkbox: Butter", "button: Butter"];
  const cart = ["button: Cart", "button: Put Milk back"];
  const addBar = [
    "combobox: Add an item to Party",
    "button: Add",
    "link: Add from the catalog",
  ];

  it.each([
    [
      "owner",
      [
        "link: Back to lists",
        "button: Party: shared by me with 2 people",
        "button: List actions",
        "textbox: List name",
        ...items,
        ...addBar,
        ...cart,
      ],
    ],
    ["editor", [...header, ...items, ...addBar, ...cart]],
    ["shopper", [...header, ...items, ...cart]],
  ] as const)(
    "SHR-4.1, SHR-4.2: the page of the %s has exactly its controls",
    async (role, expected) => {
      await open(theList(role));
      expect(controls().sort()).toEqual([...expected].sort());
    },
  );

  it.each(["owner", "editor", "shopper"] as const)(
    "SHR-4.5: an archived shared list of the %s has no control that changes it",
    async (role) => {
      await open(theList(role, archived));
      expect(controls().sort()).toEqual(
        [
          "link: Back to archive",
          role === "owner"
            ? "button: Party: shared by me with 2 people"
            : "button: Party: shared with me",
          "button: List actions",
          ...(role === "owner" ? ["button: Unarchive"] : []),
        ].sort(),
      );
    },
  );

  it("SHR-4.1: a shopper's empty list says so, with no add bar and no cart", async () => {
    await open(theList("shopper", { items: [] }));
    expect(main().getByText("Nothing on this list")).toBeVisible();
    expect(
      screen.getByRole("main").querySelector("[data-bottom-block]"),
    ).toBeNull();
    expect(screen.queryByRole("combobox")).toBeNull();
  });

  it("SHR-4.1: a shopper's letters for removing and renaming do nothing", async () => {
    const { state } = await open(theList("shopper"));
    screen.getByRole("button", { name: /^Butter/ }).focus();
    await user().keyboard("d");
    await user().keyboard("r");
    expect(screen.getByRole("button", { name: /^Butter/ })).toHaveFocus();
    expect(state.patches).toEqual([]);
  });

  it("SHR-3.4: Leave list in the menu asks, leaves and goes to Lists", async () => {
    const { router } = await open(theList("editor"));
    await user().click(screen.getByRole("button", { name: "List actions" }));
    await user().click(
      await screen.findByRole("menuitem", { name: "Leave list" }),
    );
    const dialog = within(await screen.findByRole("alertdialog"));
    await user().click(dialog.getByRole("button", { name: "Leave list" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/");
    });
    expect(screen.queryByText(/no longer have access/)).toBeNull();
  });

  it("SHR-3.4: the event of my leaving, before its answer, does not show that I lost access", async () => {
    const { state, router } = await open(theList("shopper"));
    let answer = () => {};
    const held = new Promise<void>((resolve) => {
      answer = resolve;
    });
    server.use(
      http.delete("/api/lists/:id/people/me", async () => {
        state.list = null;
        await held;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    await user().click(screen.getByRole("button", { name: "List actions" }));
    await user().click(
      await screen.findByRole("menuitem", { name: "Leave list" }),
    );
    const question = within(await screen.findByRole("alertdialog"));
    await user().click(question.getByRole("button", { name: "Leave list" }));
    await waitFor(() => {
      expect(state.list).toBeNull();
    });
    changedByOther(null);
    await act(() => delay(100));
    expect(screen.queryByText(/no longer have access/)).toBeNull();
    answer();
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/");
    });
  });

  it("a change refused for the level brings the screen up to it", async () => {
    const { state } = await open(theList("editor"));
    server.use(
      http.delete("/api/lists/:id/items/:item", () => {
        state.list = theList("shopper");
        return HttpResponse.json(
          { error: { code: "forbidden", message: "Forbidden" } },
          { status: 403 },
        );
      }),
    );
    screen.getByRole("button", { name: /^Butter/ }).focus();
    await user().keyboard("d");
    await waitFor(() => {
      expect(screen.queryByRole("combobox")).toBeNull();
    });
  });
});

describe("a level the owner changes while the list is open (SHR-3.1)", () => {
  const adding = () => screen.queryByRole("combobox");

  it("the add bar goes for a shopper, and comes back for an editor", async () => {
    const { state } = await open(theList("editor"));
    expect(adding()).not.toBeNull();
    state.list = theList("shopper");
    changedByOther(listId);
    await waitFor(() => {
      expect(adding()).toBeNull();
    });
    state.list = theList("editor");
    changedByOther(listId);
    await waitFor(
      () => {
        expect(adding()).not.toBeNull();
      },
      { timeout: 3000 },
    );
  });

  // The editor's window of Butter, with a name and a note typed.
  const write = async (where: Pick<typeof screen, "getByRole">) => {
    await user().click(where.getByRole("button", { name: /^Butter/ }));
    const window = within(
      await screen.findByRole("dialog", { name: "Edit item" }),
    );
    await user().type(window.getByLabelText("Name"), "s");
    await user().type(window.getByLabelText("Note (optional)"), ", soft");
    return window;
  };
  const shoppers = async () =>
    within(await screen.findByRole("dialog", { name: "Butter" }));

  it.each(["list", "cart"])(
    "the editor's window becomes the shopper's, with the note being written (%s)",
    async (place) => {
      const items = [place === "cart" ? inCart(butter, me) : butter, milk];
      const { state } = await open(theList("editor", { items }));
      if (place === "cart") {
        await user().click(screen.getByRole("button", { name: /^Cart/ }));
        await write(within(await screen.findByRole("dialog")));
      } else await write(main());

      state.list = theList("shopper", { items });
      changedByOther(listId);
      const window = await shoppers();
      expect(window.getAllByRole("textbox")).toHaveLength(1);
      expect(window.getByRole("textbox")).toHaveValue("Salted, soft");

      await user().click(window.getByRole("button", { name: "Save" }));
      await waitFor(() => {
        expect(state.patches).toEqual([
          { note: "Salted, soft", noteBase: "Salted" },
        ]);
      });
      expect(screen.queryByRole("dialog", { name: "Butter" })).toBeNull();
    },
  );

  it("so does one whose save is refused for the level, before the event comes", async () => {
    const { state } = await open(theList("editor"));
    const window = await write(main());
    server.use(
      http.patch("/api/lists/:id/items/:item", () => {
        state.list = theList("shopper");
        return HttpResponse.json(
          { error: { code: "forbidden", message: "Forbidden" } },
          { status: 403 },
        );
      }),
    );
    await user().click(window.getByRole("button", { name: "Save" }));
    expect((await shoppers()).getByRole("textbox")).toHaveValue("Salted, soft");
  });
});

describe("a list shared with me", () => {
  it("SHR-5.1: the cards follow the owner's categories", async () => {
    await open(theList("editor"));
    expect(
      main().getByRole("heading", { name: "Marta's dairy" }),
    ).toBeVisible();
  });

  it("a failing catalog of mine does not show on it", async () => {
    serve(theList("editor"));
    server.use(
      http.get("/api/catalog", () =>
        HttpResponse.json(
          { error: { code: "internal", message: "Broken" } },
          { status: 500 },
        ),
      ),
    );
    await renderApp(`/lists/${listId}`);
    expect(
      await screen.findByRole("heading", { name: "Marta's dairy" }),
    ).toBeVisible();
    expect(screen.queryByText("The list could not be loaded.")).toBeNull();
  });
});

const openCart = async () => {
  await user().click(screen.getByRole("button", { name: /^Cart/ }));
  return within(await screen.findByRole("dialog", { name: "Cart" }));
};

describe("who took an item", () => {
  const taken = (by: string | null) =>
    theList("editor", {
      items: [inCart(milk, by)],
    });

  it.each([
    [marta, "Marta"],
    [me, "You"],
    [guest, "Guest 1"],
  ])("SHR-4.6: the cart's row says who took it (%s)", async (by, name) => {
    await open(taken(by));
    const cart = await openCart();
    expect(
      cart.getByRole("button", { name: new RegExp(`^Milk ?${name}$`) }),
    ).toBeVisible();
  });

  it.each([
    [
      "nobody else on the list",
      { people: [person(me, "Ada", "owner", true)] },
      me,
    ],
    ["a person no longer on it", {}, gone],
    ["no person kept", {}, null],
  ])("SHR-4.6: says nothing for %s", async (_, extra, by) => {
    await open(theList("owner", { items: [inCart(milk, by)], ...extra }));
    const cart = await openCart();
    expect(cart.getByRole("button", { name: "Milk" })).toBeVisible();
  });

  it("SHR-4.6: an item I check is mine before the answer", async () => {
    const { state } = await open(theList("editor"));
    server.use(
      http.patch("/api/lists/:id/items/:item", () => new Promise(() => {})),
    );
    await user().click(screen.getByRole("checkbox", { name: "Butter" }));
    const cart = await openCart();
    expect(
      await cart.findByRole("button", { name: /^Butter ?You/ }),
    ).toBeVisible();
    expect(state.posts).toEqual([]);
  });

  it("undoing the removal of a checked item sends who checked it", async () => {
    const { state } = await open(theList("editor"));
    const cart = await openCart();
    cart.getByRole("button", { name: /^Milk/ }).focus();
    await user().keyboard("d");
    await user().keyboard("{Escape}");
    await user().click(await screen.findByRole("button", { name: "Undo" }));
    await waitFor(() => {
      expect(state.posts).toHaveLength(1);
    });
    expect(state.posts[0]).toMatchObject({ checkedBy: marta });
  });

  it("SHR-4.1: becoming a shopper takes the removal's Undo away for good", async () => {
    const { state } = await open(theList("editor"));
    const cart = await openCart();
    cart.getByRole("button", { name: /^Milk/ }).focus();
    await user().keyboard("d");
    await user().keyboard("{Escape}");
    expect(await screen.findByRole("button", { name: "Undo" })).toBeVisible();
    state.list = theList("shopper");
    changedByOther(listId);
    await waitFor(() => {
      expect(screen.queryByRole("combobox")).toBeNull();
    });
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
    // An editor again: the old removal is not offered a second time.
    state.list = theList("editor");
    changedByOther(listId);
    // At most one fetch a second.
    expect(
      await screen.findByRole("combobox", undefined, { timeout: 3000 }),
    ).toBeVisible();
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  });

  it("SHR-4.1: a shopper removes nothing from the cart", async () => {
    let deletes = 0;
    await open(theList("shopper"));
    server.use(
      http.delete("/api/lists/:id/items/:item", () => {
        deletes++;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const cart = await openCart();
    cart.getByRole("button", { name: /^Milk/ }).focus();
    await user().keyboard("d");
    await user().click(cart.getByRole("button", { name: /^Milk/ }));
    const window = within(await screen.findByRole("dialog", { name: "Milk" }));
    expect(window.queryByRole("button", { name: "Remove item" })).toBeNull();
    expect(deletes).toBe(0);
  });
});

// A request that answers when the test says so.
function held(path: string, answer: () => object) {
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const request = {
    asked: 0,
    release: () => {
      release();
    },
  };
  server.use(
    http.get(path, async () => {
      request.asked++;
      await gate;
      return HttpResponse.json(answer());
    }),
  );
  return request;
}

const mine = {
  categories: [dairy],
  products: [],
  units: [litre],
  timesListed: {},
  currency: "EUR",
};

describe("what the page waits for", () => {
  // The real routes without the page: initialized is "the page opens".
  const visit = (client = new QueryClient()) =>
    createMemoryRouter(createRoutes(client), {
      initialEntries: [`/lists/${listId}`],
    });

  it("SHR-5.1: my own list is asked for beside my catalog, and waits for both", async () => {
    const own = theList("owner");
    serve(own);
    const list = held("/api/lists/:id", () => own);
    const catalog = held("/api/catalog", () => mine);
    const router = visit();
    await waitFor(() => {
      expect([list.asked, catalog.asked]).toEqual([1, 1]);
    });
    list.release();
    await delay(50);
    expect(router.state.initialized).toBe(false);
    catalog.release();
    await waitFor(() => {
      expect(router.state.initialized).toBe(true);
    });
  });

  it("SHR-5.1: a list shared with me does not wait for my catalog", async () => {
    const list = theList("editor");
    serve(list);
    server.use(http.get("/api/catalog", () => new Promise(() => {})));
    const router = await renderApp(`/lists/${listId}`, [], true);
    await waitFor(() => {
      expect(router.state.initialized).toBe(true);
    });
    await screen.findByRole("heading", { level: 1, name: "Party" });
  });

  it("SHR-5.1: a cached list of my own still waits for my catalog", async () => {
    serve(theList("owner"));
    const catalog = held("/api/catalog", () => mine);
    const client = new QueryClient();
    client.setQueryData(["lists", listId], theList("owner"));
    const router = visit(client);
    await waitFor(() => {
      expect(catalog.asked).toBe(1);
    });
    await delay(50);
    expect(router.state.initialized).toBe(false);
    catalog.release();
    await waitFor(() => {
      expect(router.state.initialized).toBe(true);
    });
  });

  it("SHR-4.1: a shopper's list, known from Lists, asks for no catalog", async () => {
    const state = serve(theList("shopper"));
    const router = await renderApp("/");
    await screen.findByRole("link", { name: /Party/ });
    await act(() => router.navigate(`/lists/${listId}`));
    await screen.findByRole("heading", { level: 1, name: "Party" });
    expect(state.catalog).toBe(0);
  });

  it("SHR-4.1: a shopper's list, known from its own page, asks for no catalog", async () => {
    const state = serve(theList("shopper"));
    const client = new QueryClient();
    client.setQueryData(["lists", listId], theList("shopper"));
    const router = visit(client);
    await waitFor(() => {
      expect(router.state.initialized).toBe(true);
    });
    expect(state.catalog).toBe(0);
  });
});

const lost = "You no longer have access to this list";

describe("no access", () => {
  it("SHR-3.2: a 404 under an open window shows the page, and Lists is asked", async () => {
    const { state } = await open(theList("shopper"));
    await user().click(screen.getByRole("button", { name: /^Butter/ }));
    const window = within(await screen.findByRole("dialog"));
    state.list = null;
    await user().type(window.getByRole("textbox"), "!");
    await user().click(window.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("heading", { name: lost })).toBeVisible();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(
      screen.getByText("The list was deleted or your access has ended."),
    ).toBeVisible();
    expect(main().getByRole("link", { name: "My lists" })).toHaveAttribute(
      "href",
      "/",
    );
  });

  it("SHR-3.2: taken off the list, the page replaces an open window at once", async () => {
    const { state } = await open(theList("editor"));
    await user().click(screen.getByRole("button", { name: /^Butter/ }));
    await screen.findByRole("dialog", { name: "Edit item" });
    state.list = null;
    changedByOther(listId);
    expect(await screen.findByRole("heading", { name: lost })).toBeVisible();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it('SHR-3.2: a change answered "not found" asks for the list again', async () => {
    const { state } = await open(theList("editor"));
    server.use(
      http.patch("/api/lists/:id/items/:item", () => {
        state.list = null;
        return HttpResponse.json(
          { error: { code: "not_found", message: "Not found" } },
          { status: 404 },
        );
      }),
    );
    await user().click(screen.getByRole("checkbox", { name: "Butter" }));
    expect(await screen.findByRole("heading", { name: lost })).toBeVisible();
  });

  it("SHR-3.2: deleting my own list never shows it", async () => {
    const { router } = await open(theList("owner"));
    screen.getByRole("button", { name: "List actions" }).focus();
    await user().keyboard("d");
    const dialog = within(await screen.findByRole("alertdialog"));
    await user().click(dialog.getByRole("button", { name: "Delete" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/");
    });
    expect(screen.queryByText(lost)).toBeNull();
  });
});

it.each(["taken away", "left"])(
  "SHR-3.2, SHR-3.4: Lists, opened from a list %s, does not draw it while it asks",
  async (how) => {
    const state = serve(theList("editor"));
    const other = { ...theList("editor"), id: gone, name: "Holiday" };
    let answer = () => {};
    let held = Promise.resolve();
    server.use(
      http.get("/api/lists", async () => {
        await held;
        return HttpResponse.json({
          lists: [...(state.list ? [state.list] : []), other],
        });
      }),
    );
    const router = await renderApp("/");
    await user().click(await screen.findByRole("link", { name: "Party" }));
    await screen.findByRole("button", { name: "List actions" });
    held = new Promise((resolve) => {
      answer = resolve;
    });
    if (how === "left") {
      await user().click(screen.getByRole("button", { name: "List actions" }));
      await user().click(
        await screen.findByRole("menuitem", { name: "Leave list" }),
      );
      const question = within(await screen.findByRole("alertdialog"));
      await user().click(question.getByRole("button", { name: "Leave list" }));
    } else {
      state.list = null;
      changedByOther(listId);
      await user().click(await screen.findByRole("link", { name: "My lists" }));
    }
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/");
    });
    expect(await screen.findByRole("link", { name: "Holiday" })).toBeVisible();
    expect(screen.queryByRole("link", { name: "Party" })).toBeNull();
    answer();
  },
);

describe("the header of a shared list", () => {
  it("gives the logo's room to the mark, so the name keeps its own", async () => {
    await open(theList("shopper"));
    expect(document.querySelector("main > header img")).toBeNull();
  });

  it("keeps the logo on a list nobody else is on", async () => {
    await open(theList("owner", { members: [] }));
    expect(document.querySelector("main > header img")).not.toBeNull();
  });
});

describe("the shopper's item window", () => {
  const openItem = async () => {
    await user().click(screen.getByRole("button", { name: /^Butter/ }));
    return within(await screen.findByRole("dialog", { name: "Butter" }));
  };

  it("SHR-4.1: the facts are text and only the note is a field", async () => {
    await open(theList("shopper", { currency: "PLN" }));
    const window = await openItem();
    expect(window.getByText(/2 l · .*8\.40.* · Marta's dairy/)).toBeVisible();
    expect(window.getAllByRole("textbox")).toHaveLength(1);
    expect(window.getByRole("textbox")).toHaveValue("Salted");
    expect(window.queryByRole("button", { name: "Remove item" })).toBeNull();
    expect(window.getAllByRole("button").map((one) => one.textContent)).toEqual(
      expect.arrayContaining(["Save", "Cancel"]),
    );
  });

  it("SHR-4.1: saving sends the note with what it was written from", async () => {
    const { state } = await open(theList("shopper"));
    const window = await openItem();
    await user().type(window.getByRole("textbox"), ", please");
    await user().click(window.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(state.patches).toEqual([
      { note: "Salted, please", noteBase: "Salted" },
    ]);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /^Butter/ })).toHaveFocus();
    });
  });

  it("SHR-4.1: saving without a change sends nothing", async () => {
    const { state } = await open(theList("shopper"));
    const window = await openItem();
    await user().click(window.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(state.patches).toEqual([]);
  });

  it("SYN-2.2: a note changed meanwhile shows the two versions", async () => {
    const { state } = await open(theList("shopper"));
    server.use(
      http.patch("/api/lists/:id/items/:item", () => {
        state.list = theList("shopper", {
          items: [{ ...butter, note: "Unsalted" }],
        });
        return HttpResponse.json(
          { error: { code: "note_changed", message: "Changed" } },
          { status: 409 },
        );
      }),
    );
    const window = await openItem();
    await user().type(window.getByRole("textbox"), "!");
    await user().click(window.getByRole("button", { name: "Save" }));
    const versions = within(
      await screen.findByRole("dialog", { name: "The note has two versions" }),
    );
    expect(versions.getByText("Unsalted")).toBeVisible();
  });

  it("a list archived meanwhile keeps the window with the note I typed", async () => {
    await open(theList("shopper"));
    server.use(
      http.patch("/api/lists/:id/items/:item", () =>
        HttpResponse.json(
          { error: { code: "list_archived", message: "Archived" } },
          { status: 409 },
        ),
      ),
    );
    const window = await openItem();
    await user().type(window.getByRole("textbox"), ", please");
    await user().click(window.getByRole("button", { name: "Save" }));
    expect(
      (
        await screen.findAllByText(
          "Butter wasn't saved. This list is archived, so it can't be changed.",
        )
      ).length,
    ).toBeGreaterThan(0);
    await waitFor(() => {
      expect(window.getByRole("button", { name: "Cancel" })).toBeEnabled();
    });
    expect(window.getByRole("textbox")).toHaveValue("Salted, please");
  });

  it("an item gone meanwhile says so and only closes", async () => {
    const { state } = await open(theList("shopper"));
    const window = await openItem();
    state.list = theList("shopper", { items: [] });
    await user().type(window.getByRole("textbox"), "!");
    await user().click(window.getByRole("button", { name: "Save" }));
    const goneWindow = within(
      await screen.findByRole("dialog", {
        name: "This item is no longer on the list",
      }),
    );
    expect(goneWindow.queryByRole("textbox")).toBeNull();
    const buttons = goneWindow.getAllByRole("button", { name: "Close" });
    await user().click(buttons.at(-1) as HTMLElement);
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });
});
