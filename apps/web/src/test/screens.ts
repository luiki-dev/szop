// Purpose: every screen of the app with its windows, opened with its data, for
// the tests that go through all of them.
// Logic: each entry draws the real page against the fake API and leaves it in
// the state its name says, with the address of its route.
// Exports: `screens`, for the sweeps offline and by the keyboard; the openers
// (`openList`, `openCatalog` and the like), the fake list (`serveList`) and
// what presses its controls, for the tests of both.

import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import type { CreateItem, ListItem } from "@szop/shared";
import { saveRegisteredAddress } from "../registration/registered-address.ts";
import { bananas, listId, listWith, milk } from "./items.ts";
import { threeLists } from "./lists.ts";
import { renderApp } from "./render-app.tsx";
import { server } from "./server.ts";

export const user = () => userEvent.setup();

// The Party list: Bananas to buy, Milk in the haul; adds are stored.
export function serveList() {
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

export async function openList() {
  serveList();
  await renderApp(`/lists/${listId}`);
  await screen.findByRole("button", { name: "List actions" });
  await screen.findByRole("checkbox", { name: "Bananas" });
}

export const addField = () => screen.getByRole("combobox");

export async function openLists(path: "/" | "/archive") {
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

const templateId = "0198c000-0000-7000-8000-000000000001";
const aTemplate = {
  id: templateId,
  name: "Weekly",
  sortByCategory: true,
  categoryOrderId: null,
  itemCount: 1,
  createdAt: "2026-12-18T12:00:00.000Z",
};

export async function openTemplates() {
  server.use(
    http.get("/api/templates", () =>
      HttpResponse.json({ templates: [aTemplate] }),
    ),
  );
  await renderApp("/templates");
  await screen.findByRole("link", { name: /^Weekly/ });
}

export const press = async (role: string, name: string | RegExp) =>
  user().click(await screen.findByRole(role, { name }));

export async function openCatalog() {
  await renderApp("/catalog");
  await press("button", /^Bakery/);
}

export async function openCategoryMode() {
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

export async function openSettings(account: boolean) {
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

export async function openPage(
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

export const screens: {
  name: string;
  // As the table of routes has it.
  route: string;
  open: () => Promise<void>;
}[] = [
  {
    name: "Lists",
    route: "/",
    open: async () => {
      server.use(
        http.get("/api/lists", () => HttpResponse.json({ lists: threeLists })),
      );
      await renderApp("/");
      await screen.findByRole("link", { name: "Party" });
    },
  },
  {
    name: "Lists with a selection",
    route: "/",
    open: () => openLists("/"),
  },
  {
    name: "Archive with a selection",
    route: "archive",
    open: () => openLists("/archive"),
  },
  {
    name: "the Delete window",
    route: "/",
    open: async () => {
      await openLists("/");
      await user().click(screen.getByRole("button", { name: "Delete" }));
      await screen.findByRole("alertdialog");
    },
  },
  {
    name: "an archived list with its menu",
    route: "lists/:id",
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
  },
  {
    name: "New list",
    route: "lists/new",
    open: async () => {
      await renderApp("/lists/new");
      await user().type(await screen.findByRole("textbox"), "Party");
    },
  },
  {
    name: "a list with its menu",
    route: "lists/:id",
    open: async () => {
      await openList();
      await user().click(screen.getByRole("button", { name: "List actions" }));
      await screen.findByRole("menu");
    },
  },
  {
    name: "a list with the haul's drawer",
    route: "lists/:id",
    open: async () => {
      await openList();
      await user().click(screen.getByRole("button", { name: /^Cart/ }));
      await screen.findByRole("dialog");
    },
  },
  {
    name: "Edit item",
    route: "lists/:id",
    open: async () => {
      await openList();
      await user().click(screen.getByRole("button", { name: /^Bananas/ }));
      await screen.findByRole("dialog");
    },
  },
  {
    name: "the add bar with suggestions",
    route: "lists/:id",
    open: async () => {
      await openList();
      await user().type(addField(), "mil");
      await screen.findByRole("listbox");
    },
  },
  {
    name: "the add bar with the duplicate question",
    route: "lists/:id",
    open: async () => {
      await openList();
      await user().type(addField(), "Bananas{Enter}");
      await screen.findByRole("button", { name: "Add separately" });
    },
  },
  {
    name: "the add bar with the offer",
    route: "lists/:id",
    open: async () => {
      await openList();
      await user().type(addField(), "Kumquat{Enter}");
      await screen.findByRole("button", { name: "Save to catalog" });
      await screen.findByRole("checkbox", { name: "Kumquat" });
    },
  },
  {
    name: "the add bar with the quantity",
    route: "lists/:id",
    open: async () => {
      await openList();
      await user().type(addField(), "Oat");
      await user().click(await screen.findByRole("option", { name: /^Oat/ }));
      await screen.findByRole("button", { name: "Done" });
      await screen.findByRole("checkbox", { name: "Oat milk" });
    },
  },
  {
    name: "the catalog browser with a tick",
    route: "lists/:id/add",
    open: async () => {
      serveList();
      await renderApp(`/lists/${listId}/add`);
      await user().click(
        await screen.findByRole("button", { name: /^Bakery/ }),
      );
      await user().click(screen.getByRole("checkbox", { name: /^Croissant/ }));
    },
  },
  {
    name: "Templates",
    route: "templates",
    open: openTemplates,
  },
  {
    name: "Templates with a selection",
    route: "templates",
    open: async () => {
      await openTemplates();
      await press("button", "Select");
      await press("checkbox", /^Weekly/);
    },
  },
  {
    name: "the templates' Delete window",
    route: "templates",
    open: async () => {
      await openTemplates();
      await press("button", "Select");
      await press("checkbox", /^Weekly/);
      await press("button", "Delete");
      await screen.findByRole("alertdialog");
    },
  },
  {
    name: "a template with its menu",
    route: "templates/:id",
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
  },
  {
    name: "the Catalog",
    route: "catalog",
    open: openCatalog,
  },
  {
    name: "the Catalog with a search that finds nothing",
    route: "catalog",
    open: async () => {
      await openCatalog();
      await user().type(screen.getByRole("searchbox"), "kumquat");
    },
  },
  {
    name: "the product form of a new product",
    route: "catalog",
    open: async () => {
      await openCatalog();
      await press("button", "Add product");
      await screen.findByRole("dialog");
    },
  },
  {
    name: "the product form of an existing product",
    route: "catalog",
    open: async () => {
      await openCatalog();
      await press("button", /^Bread/);
      await screen.findByRole("dialog");
    },
  },
  {
    name: "Categories",
    route: "catalog",
    open: openCategoryMode,
  },
  {
    name: "a category's form",
    route: "catalog",
    open: async () => {
      await openCategoryMode();
      await press("button", "Bakery actions");
      await press("menuitem", "Edit");
      await screen.findByRole("dialog");
    },
  },
  {
    name: "Saved orders",
    route: "catalog",
    open: openSavedOrders,
  },
  {
    name: "Units",
    route: "units",
    open: async () => {
      await renderApp("/units");
      await screen.findByRole("button", { name: "Add unit" });
    },
  },
  {
    name: "a unit's form",
    route: "units",
    open: async () => {
      await renderApp("/units");
      await press("button", /^kg/);
      await screen.findByRole("dialog");
    },
  },
  {
    name: "Settings as a guest",
    route: "settings",
    open: () => openSettings(false),
  },
  {
    name: "Settings with starting names in another language",
    route: "settings",
    open: async () => {
      server.use(
        http.get("/api/catalog/starting-language", () =>
          HttpResponse.json({ from: "pl", count: 214 }),
        ),
      );
      await openSettings(false);
      await screen.findByRole("button", { name: "Change to English" });
    },
  },
  {
    name: "Settings as a guest, the Delete my data window",
    route: "settings",
    open: async () => {
      await openSettings(false);
      await press("button", "Delete my data");
      await screen.findByRole("alertdialog");
    },
  },
  {
    name: "Settings as an account",
    route: "settings",
    open: () => openSettings(true),
  },
  {
    name: "Settings, the Change password window",
    route: "settings",
    open: async () => {
      await openSettings(true);
      await press("button", "Change password");
      await screen.findByRole("dialog");
    },
  },
  {
    name: "Settings, the Delete account window",
    route: "settings",
    open: async () => {
      await openSettings(true);
      await press("button", "Delete my account");
      await screen.findByRole("alertdialog");
    },
  },
  {
    name: "Import",
    route: "import",
    open: openImport,
  },
  {
    name: "Import's Discard window",
    route: "import",
    open: async () => {
      await openImport();
      await press("button", "Discard them");
      await screen.findByRole("alertdialog");
    },
  },
  {
    name: "Log in",
    route: "login",
    open: () => openPage("/login", "Log in"),
  },
  {
    name: "Log in, the address not confirmed",
    route: "login",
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
  },
  {
    name: "Register",
    route: "register",
    open: () => openPage("/register", "Create account"),
  },
  {
    name: "Check your inbox",
    route: "register/sent",
    open: async () => {
      saveRegisteredAddress("ala@example.com");
      await openPage("/register/sent", "Send the link again");
    },
  },
  {
    name: "Send a new link",
    route: "register/resend",
    open: () => openPage("/register/resend", "Send link"),
  },
  {
    name: "Verify after a failed call",
    route: "verify",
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
  },
  {
    name: "Forgot password",
    route: "forgot-password",
    open: () => openPage("/forgot-password", "Send the link"),
  },
  {
    name: "Forgot password, sent",
    route: "forgot-password/sent",
    open: () =>
      openPage(
        {
          pathname: "/forgot-password/sent",
          state: { email: "ala@example.com" },
        },
        "Send the link again",
      ),
  },
  {
    name: "Reset password",
    route: "reset-password",
    open: async () => {
      window.history.replaceState(null, "", "/reset-password?token=abc");
      await openPage("/reset-password?token=abc", "Set the password");
    },
  },
  {
    name: "the menu as a guest",
    route: "/",
    open: () => openMenu(false),
  },
  {
    name: "the menu as an account",
    route: "/",
    open: () => openMenu(true),
  },
  {
    name: "the guest's panel",
    route: "/",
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
  },
  {
    name: "Not found",
    route: "*",
    open: async () => {
      await renderApp("/nowhere");
      await screen.findByText("This page doesn't exist.");
    },
  },
];
