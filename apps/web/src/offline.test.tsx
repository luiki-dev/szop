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
// - NET-1.2: offline, only the listed controls are enabled (one case per
//   screen: the lists and the archive with a selection, the Delete window, New
//   list, a list and an archived list with its menu, with the haul's drawer and
//   with Edit item, the add bar with suggestions, the duplicate question, the
//   offer and the quantity, the catalog browser, Templates and their Delete
//   window, a template with its menu, the Catalog and its windows, Units,
//   Categories, Saved orders, Settings and its windows, Import, the
//   registration pages, the menu and the guest's panel)
// - NET-1.2: offline, Cancel moves the focus to the page when what opened the
//   window is off (the templates' Delete window, the product form, Change
//   password and Delete account)
// - NET-1.2: the currency is off offline
// - NET-1.2: a login form filled in offline keeps its text and is sent with
//   the same press online

import { onlineManager } from "@tanstack/react-query";
import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it } from "vitest";
import type { CreateItem, ListItem } from "@szop/shared";
import { bananas, listId, listWith, milk } from "./test/items.ts";
import { threeLists } from "./test/lists.ts";
import { renderApp } from "./test/render-app.tsx";
import { saveRegisteredAddress } from "./registration/registered-address.ts";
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
        // A disabled select's options don't match :disabled themselves.
        const off =
          element.closest("select:disabled") !== null ||
          element.matches(":disabled, [aria-disabled='true'], [data-disabled]");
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

const templateId = "0198c000-0000-7000-8000-000000000001";
const aTemplate = {
  id: templateId,
  name: "Weekly",
  sortByCategory: true,
  categoryOrderId: null,
  itemCount: 1,
  createdAt: "2026-12-18T12:00:00.000Z",
};

async function openTemplates() {
  server.use(
    http.get("/api/templates", () =>
      HttpResponse.json({ templates: [aTemplate] }),
    ),
  );
  await renderApp("/templates");
  await screen.findByRole("link", { name: /^Weekly/ });
}

const press = async (role: string, name: string | RegExp) =>
  user().click(await screen.findByRole(role, { name }));

async function openCatalog() {
  await renderApp("/catalog");
  await press("button", /^Bakery/);
}

async function openCategoryMode() {
  await renderApp("/catalog");
  await press("button", "Edit categories");
}

async function openSavedOrders() {
  server.use(
    http.get("/api/catalog/orders", () =>
      HttpResponse.json({
        orders: [
          {
            id: "0198c000-0000-7000-8000-0000000000a1",
            name: "Biedronka",
            listCount: 0,
            templateCount: 0,
          },
        ],
      }),
    ),
  );
  await openCategoryMode();
  await press("button", "Saved orders");
  await screen.findByRole("button", { name: "Load Biedronka" });
}

const serveAccount = () => {
  server.use(
    http.get("/api/auth/get-session", () =>
      HttpResponse.json({
        user: { name: "Ala", email: "ala@example.com", isAnonymous: false },
      }),
    ),
  );
};

async function openSettings(account: boolean) {
  if (account) serveAccount();
  else {
    server.use(
      http.get("/api/lists", () =>
        HttpResponse.json({ lists: [], hasWorkspace: true }),
      ),
    );
  }
  await renderApp("/settings");
  await screen.findByRole("combobox", { name: "Currency" });
  await screen.findByRole("button", {
    name: account ? "Change password" : "Delete my data",
  });
}

async function openImport() {
  serveAccount();
  server.use(
    http.get("/api/import", () =>
      HttpResponse.json({
        lists: [{ id: listId, name: "Weekly shop", itemCount: 3 }],
        ownProductCount: 0,
        ownCategoryCount: 0,
        ownUnitCount: 0,
        templates: [],
        ownOrderCount: 0,
      }),
    ),
  );
  await renderApp("/import");
  await screen.findByRole("checkbox", { name: /^Weekly shop/ });
}

async function openPage(
  path: string | { pathname: string; state: unknown },
  name: string,
) {
  await renderApp(path);
  await screen.findByRole("button", { name });
}

async function openMenu(account: boolean) {
  if (account) serveAccount();
  await renderApp("/");
  await press("button", "Open menu");
  await screen.findByRole(account ? "button" : "link", {
    name: account ? "Log out" : "Log in",
  });
}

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
  {
    name: "Templates",
    open: openTemplates,
    on: [
      "button: About guest mode",
      "button: Open menu",
      "button: Select",
      "link: Weekly",
    ],
  },
  {
    name: "Templates with a selection",
    open: async () => {
      await openTemplates();
      await press("button", "Select");
      await press("checkbox", /^Weekly/);
    },
    on: [
      "button: About guest mode",
      "button: Deselect all",
      "button: Open menu",
      "button: Stop selecting",
      "checkbox: Weekly",
    ],
  },
  {
    name: "the templates' Delete window",
    open: async () => {
      await openTemplates();
      await press("button", "Select");
      await press("checkbox", /^Weekly/);
      await press("button", "Delete");
      await screen.findByRole("alertdialog");
    },
    // The icon buttons with no name are the dialog's focus guards.
    on: [
      "button: ",
      "button: ",
      "button: About guest mode",
      "button: Cancel",
      "button: Open menu",
      "checkbox: Weekly",
    ],
  },
  {
    name: "a template with its menu",
    open: async () => {
      server.use(
        http.get(`/api/templates/${templateId}`, () =>
          HttpResponse.json({
            ...aTemplate,
            items: listWith(bananas).items,
            categoryOrder: null,
          }),
        ),
      );
      await renderApp(`/templates/${templateId}`);
      await press("button", "List actions");
      await screen.findByRole("menu");
    },
    on: ["button: Bananas", "button: List actions", "link: Back to templates"],
  },
  {
    name: "the Catalog",
    open: openCatalog,
    on: [
      "button: About guest mode",
      "button: Bakery, 3 products",
      "button: Bread",
      "button: Collapse all",
      "button: Croissant, pcs",
      "button: Dairy & eggs, 7 products",
      "button: Empty shelf, 0 products",
      "button: Expand all",
      "button: Open menu",
      "button: Wholegrain seeded rye bread with caraway, pcs",
    ],
  },
  {
    name: "the Catalog with a search that finds nothing",
    open: async () => {
      await openCatalog();
      await user().type(screen.getByRole("searchbox"), "kumquat");
    },
    on: [
      "button: About guest mode",
      "button: Clear search",
      "button: Open menu",
    ],
  },
  {
    name: "the product form of a new product",
    open: async () => {
      await openCatalog();
      await press("button", "Add product");
      await screen.findByRole("dialog");
    },
    on: [
      "button: About guest mode",
      "button: Bakery, 3 products",
      "button: Bread",
      "button: Cancel",
      "button: Category (optional) No category",
      "button: Close",
      "button: Collapse all",
      "button: Croissant, pcs",
      "button: Dairy & eggs, 7 products",
      "button: Empty shelf, 0 products",
      "button: Expand all",
      "button: Open menu",
      "button: Wholegrain seeded rye bread with caraway, pcs",
      "option: No unit",
      "option: kg",
      "option: l",
      "option: pcs",
    ],
  },
  {
    name: "the product form of an existing product",
    open: async () => {
      await openCatalog();
      await press("button", /^Bread/);
      await screen.findByRole("dialog");
    },
    on: [
      "button: About guest mode",
      "button: Bakery, 3 products",
      "button: Bread",
      "button: Cancel",
      "button: Category (optional) Bakery",
      "button: Close",
      "button: Collapse all",
      "button: Croissant, pcs",
      "button: Dairy & eggs, 7 products",
      "button: Empty shelf, 0 products",
      "button: Expand all",
      "button: Open menu",
      "button: Wholegrain seeded rye bread with caraway, pcs",
      "option: No unit",
      "option: kg",
      "option: l",
      "option: pcs",
    ],
  },
  {
    name: "Categories",
    open: openCategoryMode,
    on: [
      "button: Bakery actions",
      "button: Collapse all",
      "button: Dairy & eggs actions",
      "button: Dairy & eggs, 7 products",
      "button: Done",
      "button: Empty shelf actions",
      "button: Expand all",
      "button: Saved orders",
    ],
  },
  {
    name: "a category's form",
    open: async () => {
      await openCategoryMode();
      await press("button", "Bakery actions");
      await press("menuitem", "Edit");
      await screen.findByRole("dialog");
    },
    on: [
      "button: Bakery actions",
      "button: Cancel",
      "button: Close",
      "button: Collapse all",
      "button: Dairy & eggs actions",
      "button: Dairy & eggs, 7 products",
      "button: Done",
      "button: Empty shelf actions",
      "button: Expand all",
      "button: Parent Top level",
      "button: Saved orders",
    ],
  },
  {
    name: "Saved orders",
    open: openSavedOrders,
    on: [
      "button: Bakery actions",
      "button: Biedronka actions",
      "button: Close",
      "button: Collapse all",
      "button: Dairy & eggs actions",
      "button: Dairy & eggs, 7 products",
      "button: Done",
      "button: Empty shelf actions",
      "button: Expand all",
      "button: Saved orders",
    ],
  },
  {
    name: "Units",
    open: async () => {
      await renderApp("/units");
      await screen.findByRole("button", { name: "Add unit" });
    },
    on: [
      "button: About guest mode",
      "button: Open menu",
      "button: kgstep 0.5 · 3 products",
      "button: lstep 1 · 3 products",
      "button: pcsstep 1 · 3 products",
    ],
  },
  {
    name: "a unit's form",
    open: async () => {
      await renderApp("/units");
      await press("button", /^kg/);
      await screen.findByRole("dialog");
    },
    on: [
      "button: About guest mode",
      "button: Cancel",
      "button: Close",
      "button: Open menu",
      "button: kgstep 0.5 · 3 products",
      "button: lstep 1 · 3 products",
      "button: pcsstep 1 · 3 products",
    ],
  },
  {
    name: "Settings as a guest",
    open: () => openSettings(false),
    on: ["button: About guest mode", "button: Open menu"],
  },
  {
    name: "Settings as a guest, the Delete my data window",
    open: async () => {
      await openSettings(false);
      await press("button", "Delete my data");
      await screen.findByRole("alertdialog");
    },
    on: ["button: About guest mode", "button: Cancel", "button: Open menu"],
  },
  {
    name: "Settings as an account",
    open: () => openSettings(true),
    on: ["button: Open menu"],
  },
  {
    name: "Settings, the Change password window",
    open: async () => {
      await openSettings(true);
      await press("button", "Change password");
      await screen.findByRole("dialog");
    },
    on: [
      "button: Cancel",
      "button: Close",
      "button: Open menu",
      "button: Show current password",
      "button: Show new password",
      "button: Show repeat new password",
    ],
  },
  {
    name: "Settings, the Delete account window",
    open: async () => {
      await openSettings(true);
      await press("button", "Delete my account");
      await screen.findByRole("alertdialog");
    },
    on: ["button: Cancel", "button: Open menu", "button: Show your password"],
  },
  {
    name: "Import",
    open: openImport,
    on: [
      "button: Deselect all",
      "button: Open menu",
      "checkbox: Weekly shop",
      "link: Decide later",
    ],
  },
  {
    name: "Import's Discard window",
    open: async () => {
      await openImport();
      await press("button", "Discard them");
      await screen.findByRole("alertdialog");
    },
    on: [
      "button: Cancel",
      "button: Deselect all",
      "button: Open menu",
      "checkbox: Weekly shop",
      "link: Decide later",
    ],
  },
  {
    name: "Log in",
    open: () => openPage("/login", "Log in"),
    on: [
      "button: Cancel",
      "button: Open menu",
      "button: Show password",
      "link: Create account",
      "link: Forgot password?",
    ],
  },
  {
    name: "Log in, the address not confirmed",
    open: async () => {
      server.use(
        http.post("/api/auth/sign-in/email", () =>
          HttpResponse.json(
            { code: "EMAIL_NOT_VERIFIED", message: "Email not verified" },
            { status: 403 },
          ),
        ),
      );
      await openPage("/login", "Log in");
      await user().type(screen.getByLabelText("Email"), "ala@example.com");
      await user().type(
        screen.getByLabelText("Password", { selector: "input" }),
        "a long enough phrase",
      );
      await press("button", "Log in");
      await screen.findByRole("button", { name: "Send the link again" });
    },
    on: ["button: Cancel", "button: Open menu"],
  },
  {
    name: "Register",
    open: () => openPage("/register", "Create account"),
    on: [
      "button: Cancel",
      "button: Open menu",
      "button: Show password",
      "button: Show repeat password",
      "link: Log in",
    ],
  },
  {
    name: "Check your inbox",
    open: async () => {
      saveRegisteredAddress("ala@example.com");
      await openPage("/register/sent", "Send the link again");
    },
    on: [
      "button: Open menu",
      "link: Back to my lists",
      "link: Wrong address? Start again",
    ],
  },
  {
    name: "Send a new link",
    open: () => openPage("/register/resend", "Send link"),
    on: ["button: Cancel", "button: Open menu"],
  },
  {
    name: "Verify after a failed call",
    open: async () => {
      server.use(
        http.get(
          "/api/auth/verify-email",
          () => new HttpResponse(null, { status: 500 }),
        ),
      );
      window.history.replaceState(null, "", "/verify?token=abc");
      await openPage("/verify?token=abc", "Try again");
    },
    on: ["button: Open menu"],
  },
  {
    name: "Forgot password",
    open: () => openPage("/forgot-password", "Send the link"),
    on: ["button: Cancel", "button: Open menu", "link: Log in"],
  },
  {
    name: "Forgot password, sent",
    open: () =>
      openPage(
        {
          pathname: "/forgot-password/sent",
          state: { email: "ala@example.com" },
        },
        "Send the link again",
      ),
    on: ["button: Open menu", "link: Back to log in"],
  },
  {
    name: "Reset password",
    open: async () => {
      window.history.replaceState(null, "", "/reset-password?token=abc");
      await openPage("/reset-password?token=abc", "Set the password");
    },
    on: [
      "button: Cancel",
      "button: Open menu",
      "button: Show new password",
      "button: Show repeat new password",
    ],
  },
  {
    name: "the menu as a guest",
    open: () => openMenu(false),
    on: [
      "button: About guest mode",
      "button: Close menu",
      "button: Open menu",
      "button: Server: down",
      "link: Archive",
      "link: Catalog",
      "link: Design system",
      "link: Lists",
      "link: Settings",
      "link: Szop, Lists",
      "link: Templates",
      "link: Units",
    ],
  },
  {
    name: "the menu as an account",
    open: () => openMenu(true),
    on: [
      "button: Close menu",
      "button: Open menu",
      "button: Server: down",
      "link: Archive",
      "link: Catalog",
      "link: Design system",
      "link: Lists",
      "link: Settings",
      "link: Szop, Lists",
      "link: Templates",
      "link: Units",
    ],
  },
  {
    name: "the guest's panel",
    open: async () => {
      server.use(
        http.get("/api/lists", () =>
          HttpResponse.json({ lists: [], hasWorkspace: false }),
        ),
      );
      await renderApp("/");
      await screen.findByRole("region", {
        name: "You're using Szop as a guest",
      });
    },
    on: [
      "button: About guest mode",
      "button: Close",
      "button: Open menu",
      "link: Settings",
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

  it.each([
    "the templates' Delete window",
    "the product form of a new product",
    "Settings, the Change password window",
    "Settings, the Delete account window",
  ])("Cancel moves the focus to the page: %s", async (name) => {
    await screens.find((row) => row.name === name)?.open();
    act(() => {
      onlineManager.setOnline(false);
    });
    await press("button", "Cancel");
    // What opened the window is off now, and a disabled button takes no focus.
    await waitFor(() => {
      expect(screen.getByRole("main")).toHaveFocus();
    });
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

describe("NET-1.2: the currency offline", () => {
  it("NET-1.2: it can't be changed", async () => {
    await openSettings(true);
    const currency = screen.getByRole("combobox", { name: "Currency" });
    goOnline(false);
    expect(currency).toBeDisabled();
    goOnline(true);
    expect(currency).toBeEnabled();
  });
});

describe("NET-1.2: the login form offline", () => {
  it("NET-1.2: it keeps its text and is sent with the same press online", async () => {
    server.use(
      http.post("/api/auth/sign-in/email", () => HttpResponse.json({})),
    );
    await openPage("/login", "Log in");
    const sends = watchSends();
    goOnline(false);
    const email = screen.getByLabelText("Email");
    const password = screen.getByLabelText("Password", { selector: "input" });
    await user().type(email, "ala@example.com");
    await user().type(password, "a long enough phrase{Enter}");
    await user().click(screen.getByRole("button", { name: "Log in" }));
    expect(sends).toEqual([]);
    goOnline(true);
    expect(email).toHaveValue("ala@example.com");
    expect(password).toHaveValue("a long enough phrase");
    await user().click(screen.getByRole("button", { name: "Log in" }));
    await waitFor(() => {
      expect(sends).toEqual(["POST /api/auth/sign-in/email"]);
    });
  });
});
