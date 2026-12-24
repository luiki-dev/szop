// What is tested: what can still be pressed while the connection is lost. Each
// screen is opened with its data and its windows, goes offline, and the names
// of its enabled controls are compared with a written list (the sweep).
//
// Cases:
// - NET-1.2: the add field, offline: Enter and a suggestion's tap send nothing
//   and keep the text; back online Enter adds
// - NET-1.2: the quantity, offline: Enter and leaving send nothing and keep the
//   step and its number; Done saves it online
// - NET-1.2: the title is read only when the connection was lost before the
//   focus; lost while editing, Enter, leaving and Escape put the saved name
//   back and send nothing; a name typed after the connection came back stays
//   editable when it is lost again
// - NET-1.2: a press on New list offline does not leave the page
// - NET-1.2: a price typed in Edit item offline is still there online, and Save
//   sends it
// - NET-1.2: a toast's Undo is off offline and works online again; Open stays
//   on
// - NET-1.2: offline, only the listed controls are enabled (one case per screen:
//   the lists and the archive with a selection, the Delete window, New list, a
//   list and an archived list with its menu,
//   with the haul's drawer and with Edit item, the add bar with suggestions,
//   the duplicate question, the offer and the quantity, the catalog browser)

import { onlineManager } from "@tanstack/react-query";
import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it } from "vitest";
import type { CreateItem, ListItem } from "@szop/shared";
import { bananas, listId, listWith, milk } from "./test/items.ts";
import { threeLists } from "./test/lists.ts";
import { renderApp } from "./test/render-app.tsx";
import { server } from "./test/server.ts";

afterEach(() => {
  onlineManager.setOnline(true);
});

const roles = [
  "button",
  "link",
  "checkbox",
  "switch",
  "menuitem",
  "menuitemcheckbox",
  "menuitemradio",
  "option",
] as const;

// The names of the controls a person can use now, as a screen reader sees the
// page: a window over it hides what is below.
function enabledControls(): string[] {
  const names: string[] = [];
  for (const role of roles) {
    screen.queryAllByRole(role, {
      name: (name, element) => {
        const off = element.matches(
          ":disabled, [aria-disabled='true'], [data-disabled]",
        );
        if (!off) names.push(`${role}: ${name}`);
        return true;
      },
    });
  }
  return names.sort();
}

const user = () => userEvent.setup();

// The Party list: Bananas to buy, Milk in the haul; adds are stored.
function serveList() {
  const items: ListItem[] = [
    bananas,
    { ...milk, checkedAt: "2026-10-30T12:00:00.000Z" },
  ];
  server.use(
    http.get(`/api/lists/${listId}`, () =>
      HttpResponse.json(listWith(...items)),
    ),
    http.post(`/api/lists/${listId}/items`, async ({ request }) => {
      const body = (await request.json()) as CreateItem;
      // The catalog's category and unit IDs are not UUIDs, which an item's shape refuses.
      const item = { ...bananas, ...body, categoryId: null, unitId: null };
      items.push(item);
      return HttpResponse.json(item, { status: 201 });
    }),
  );
}

async function openList() {
  serveList();
  await renderApp(`/lists/${listId}`);
  await screen.findByRole("button", { name: "List actions" });
  await screen.findByRole("checkbox", { name: "Bananas" });
}

const addField = () => screen.getByRole("combobox");

async function openLists(path: "/" | "/archive") {
  const archivedAt = path === "/" ? null : "2026-11-01T12:00:00.000Z";
  server.use(
    http.get("/api/lists", () =>
      HttpResponse.json({
        lists: threeLists.map((list) => ({ ...list, archivedAt })),
      }),
    ),
  );
  await renderApp(path);
  await user().click(await screen.findByRole("button", { name: "Select" }));
  await user().click(await screen.findByRole("checkbox", { name: /^Party/ }));
}

// What stays on around every screen of one list, its menu and its windows
// (a window over the page does not hide it from jsdom).
const listPage = [
  "button: Bananas",
  "button: List actions",
  "button: The haul1 of 2 items",
  "link: Back to lists",
];
const nameForm = [...listPage, "link: Add from the catalog"];
const selection = [
  "button: About guest mode",
  "button: Open menu",
  "button: Select all",
  "button: Stop selecting",
  "checkbox: Hardware store",
  "checkbox: Party",
  "checkbox: Weekend groceries",
];

const screens: { name: string; open: () => Promise<void>; on: string[] }[] = [
  {
    name: "Lists",
    open: async () => {
      server.use(
        http.get("/api/lists", () => HttpResponse.json({ lists: threeLists })),
      );
      await renderApp("/");
      await screen.findByRole("link", { name: "Party" });
    },
    on: [
      "button: About guest mode",
      "button: Open menu",
      "button: Select",
      "link: Hardware store",
      "link: Party",
      "link: Weekend groceries",
    ],
  },
  { name: "Lists with a selection", open: () => openLists("/"), on: selection },
  {
    name: "Archive with a selection",
    open: () => openLists("/archive"),
    on: selection,
  },
  {
    name: "the Delete window",
    open: async () => {
      await openLists("/");
      await user().click(screen.getByRole("button", { name: "Delete" }));
      await screen.findByRole("alertdialog");
    },
    // The icon buttons with no name are the dialog's focus guards.
    on: [
      "button: ",
      "button: ",
      "button: About guest mode",
      "button: Cancel",
      "button: Open menu",
      "checkbox: Hardware store",
      "checkbox: Party",
      "checkbox: Weekend groceries",
    ],
  },
  {
    name: "an archived list with its menu",
    open: async () => {
      server.use(
        http.get(`/api/lists/${listId}`, () =>
          HttpResponse.json({
            ...listWith(bananas),
            archivedAt: "2026-11-01T12:00:00.000Z",
          }),
        ),
      );
      await renderApp(`/lists/${listId}`);
      await user().click(
        await screen.findByRole("button", { name: "List actions" }),
      );
      await screen.findByRole("menu");
    },
    on: ["button: List actions", "link: Back to archive"],
  },
  {
    name: "New list",
    open: async () => {
      await renderApp("/lists/new");
      await user().type(await screen.findByRole("textbox"), "Party");
    },
    on: ["link: Back to lists"],
  },
  {
    name: "a list with its menu",
    open: async () => {
      await openList();
      await user().click(screen.getByRole("button", { name: "List actions" }));
      await screen.findByRole("menu");
    },
    on: [...nameForm, "menuitemcheckbox: Ask for quantity"],
  },
  {
    name: "a list with the haul's drawer",
    open: async () => {
      await openList();
      await user().click(screen.getByRole("button", { name: /^The haul/ }));
      await screen.findByRole("dialog");
    },
    on: [...nameForm, "button: Close", "button: Milk"],
  },
  {
    name: "Edit item",
    open: async () => {
      await openList();
      await user().click(screen.getByRole("button", { name: /^Bananas/ }));
      await screen.findByRole("dialog");
    },
    on: [
      ...nameForm,
      "button: Cancel",
      "button: Category (optional) No category",
      "button: Close",
      "button: Increase quantity",
      "option: No unit",
      "option: kg",
      "option: l",
      "option: pcs",
    ],
  },
  {
    name: "the add bar with suggestions",
    open: async () => {
      await openList();
      await user().type(addField(), "mil");
      await screen.findByRole("listbox");
    },
    on: nameForm,
  },
  {
    name: "the add bar with the duplicate question",
    open: async () => {
      await openList();
      await user().type(addField(), "Bananas{Enter}");
      await screen.findByRole("button", { name: "Add separately" });
    },
    on: [...nameForm, "button: Close"],
  },
  {
    name: "the add bar with the offer",
    open: async () => {
      await openList();
      await user().type(addField(), "Kumquat{Enter}");
      await screen.findByRole("button", { name: "Save to catalog" });
      await screen.findByRole("checkbox", { name: "Kumquat" });
    },
    on: [
      ...nameForm.filter((name) => !name.startsWith("button: The haul")),
      "button: Close",
      "button: Kumquat",
      "button: The haul1 of 3 items",
    ],
  },
  {
    name: "the add bar with the quantity",
    open: async () => {
      await openList();
      await user().type(addField(), "Oat");
      await user().click(await screen.findByRole("option", { name: /^Oat/ }));
      await screen.findByRole("button", { name: "Done" });
      await screen.findByRole("checkbox", { name: "Oat milk" });
    },
    on: [
      ...listPage.filter((name) => !name.startsWith("button: The haul")),
      "button: Oat milk",
      "button: The haul1 of 3 items",
    ],
  },
  {
    name: "the catalog browser with a tick",
    open: async () => {
      serveList();
      await renderApp(`/lists/${listId}/add`);
      await user().click(
        await screen.findByRole("button", { name: /^Bakery/ }),
      );
      await user().click(screen.getByRole("checkbox", { name: /^Croissant/ }));
    },
    on: [
      "button: Back",
      "button: Bakery, 3 products",
      "button: Collapse all",
      "button: Dairy & eggs, 7 products",
      "button: Deselect all",
      "button: Empty shelf, 0 products",
      "button: Expand all",
      "checkbox: Bread",
      "checkbox: Croissant pcs",
      "checkbox: Wholegrain seeded rye bread with caraway pcs",
    ],
  },
];

describe("NET-1.2: offline, only the listed controls are enabled", () => {
  it.each(screens)("$name", async ({ open, on }) => {
    await open();
    await waitFor(() => {
      expect(screen.queryByText("Loading")).not.toBeInTheDocument();
    });
    act(() => {
      onlineManager.setOnline(false);
    });
    expect(enabledControls()).toEqual([...on].sort());
  });
});

const goOnline = (online: boolean) => {
  act(() => {
    onlineManager.setOnline(online);
  });
};

// Every request that would change something, as "METHOD path".
function watchSends() {
  const sends: string[] = [];
  server.events.on("request:start", ({ request }) => {
    if (request.method !== "GET") {
      sends.push(`${request.method} ${new URL(request.url).pathname}`);
    }
  });
  return sends;
}

afterEach(() => {
  server.events.removeAllListeners();
});

describe("NET-1.2: the add field offline", () => {
  it("NET-1.2: Enter and a suggestion's tap send nothing and keep the text", async () => {
    await openList();
    const sends = watchSends();
    await user().type(addField(), "mil");
    await screen.findByRole("listbox");
    goOnline(false);
    await user().click(screen.getByRole("option", { name: /^Oat/ }));
    await user().type(addField(), "{Enter}");
    expect(addField()).toHaveValue("mil");
    expect(sends).toEqual([]);
    goOnline(true);
    await user().type(addField(), "{Enter}");
    await waitFor(() => {
      expect(sends).toEqual([`POST /api/lists/${listId}/items`]);
    });
  });
});

describe("NET-1.2: the quantity offline", () => {
  it("NET-1.2: Enter and leaving send nothing and keep the step; Done saves it online", async () => {
    server.use(
      http.patch(`/api/lists/${listId}/items/:id`, () =>
        HttpResponse.json(bananas),
      ),
    );
    await openList();
    await user().type(addField(), "Oat");
    await user().click(await screen.findByRole("option", { name: /^Oat/ }));
    const quantity = await screen.findByRole("textbox", { name: /^Quantity/ });
    await screen.findByRole("checkbox", { name: "Oat milk" });
    const sends = watchSends();
    await user().type(quantity, "2");
    goOnline(false);
    await user().type(quantity, "{Enter}");
    // Leaving, by a tap elsewhere; the step ends only after the tap.
    await user().click(document.body);
    await act(() => new Promise((resolve) => setTimeout(resolve, 400)));
    expect(quantity).toBeInTheDocument();
    expect(quantity).toHaveValue("2");
    expect(sends).toEqual([]);
    goOnline(true);
    await user().click(screen.getByRole("button", { name: "Done" }));
    await waitFor(() => {
      expect(sends).toHaveLength(1);
    });
    expect(sends[0]).toMatch(/^PATCH /);
  });
});

describe("NET-1.2: the title offline", () => {
  const title = () => screen.getByRole("textbox", { name: "List name" });

  it("NET-1.2: it is read only when the connection was lost before the focus", async () => {
    await openList();
    goOnline(false);
    expect(title()).toHaveAttribute("readonly");
    await user().click(title());
    expect(title()).toHaveAttribute("readonly");
    goOnline(true);
    expect(title()).not.toHaveAttribute("readonly");
  });

  it("NET-1.2: a name typed after the connection came back stays editable when it is lost again", async () => {
    await openList();
    goOnline(false);
    await user().click(title());
    goOnline(true);
    await user().type(title(), " two");
    goOnline(false);
    expect(title()).not.toHaveAttribute("readonly");
  });

  it.each([
    ["Enter", () => user().keyboard("{Enter}")],
    ["leaving", () => user().tab()],
    ["Escape", () => user().keyboard("{Escape}")],
  ])(
    "NET-1.2: lost while editing, %s puts the saved name back and sends nothing",
    async (_, finish) => {
      await openList();
      const sends = watchSends();
      await user().clear(title());
      await user().type(title(), "Picnic");
      goOnline(false);
      expect(title()).not.toHaveAttribute("readonly");
      await finish();
      expect(title()).toHaveValue("Party");
      expect(sends).toEqual([]);
    },
  );
});

describe("NET-1.2: a link offline", () => {
  it("NET-1.2: a press on New list does not leave the page", async () => {
    await renderApp("/");
    const link = await screen.findByRole("link", { name: "New list" });
    goOnline(false);
    await user().click(link);
    expect(screen.getByRole("link", { name: "New list" })).toBeInTheDocument();
    goOnline(true);
    await user().click(screen.getByRole("link", { name: "New list" }));
    expect(
      await screen.findByRole("button", { name: "Create list" }),
    ).toBeInTheDocument();
  });
});

describe("NET-1.2: Edit item offline", () => {
  it("NET-1.2: a price typed offline is still there online, and Save sends it", async () => {
    server.use(
      http.patch(`/api/lists/${listId}/items/:id`, () =>
        HttpResponse.json(bananas),
      ),
    );
    await openList();
    await user().click(screen.getByRole("button", { name: /^Bananas/ }));
    const price = await screen.findByLabelText("Price per unit (optional)");
    const sends = watchSends();
    goOnline(false);
    await user().type(price, "1.50{Enter}");
    expect(sends).toEqual([]);
    goOnline(true);
    expect(price).toHaveValue("1.50");
    await user().click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(sends).toEqual([`PATCH /api/lists/${listId}/items/${bananas.id}`]);
    });
  });
});

describe("NET-1.2: a toast's action offline", () => {
  it("NET-1.2: Undo is off offline and works online again", async () => {
    server.use(
      http.post(
        "/api/lists/archive",
        () => new HttpResponse(null, { status: 204 }),
      ),
    );
    await openLists("/");
    await user().click(screen.getByRole("button", { name: "Archive" }));
    const undo = await screen.findByRole("button", { name: "Undo" });
    goOnline(false);
    expect(undo).toBeDisabled();
    goOnline(true);
    expect(undo).toBeEnabled();
  });

  it("NET-1.2: Open after Save as template stays on", async () => {
    server.use(
      http.post("/api/templates", () =>
        HttpResponse.json(
          {
            id: "0198c000-0000-7000-8000-000000000001",
            name: "Party",
            sortByCategory: false,
            categoryOrderId: null,
            itemCount: 2,
            createdAt: "2026-10-30T12:00:00.000Z",
          },
          { status: 201 },
        ),
      ),
    );
    await openList();
    await user().click(screen.getByRole("button", { name: "List actions" }));
    await user().click(
      await screen.findByRole("menuitem", { name: "Save as template" }),
    );
    await user().click(await screen.findByRole("button", { name: "Save" }));
    const open = await screen.findByRole("button", { name: "Open" });
    goOnline(false);
    expect(open).toBeEnabled();
  });
});
