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
import { storeAskQuantity } from "../shell/ask-quantity.ts";
import { saveJoin } from "../sharing/join-token.ts";
import { changedByOther } from "./event-source.ts";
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

// A list with a note, an item with one link and one with two; a save of the
// note finds it changed.
async function openNote() {
  server.use(
    http.get(`/api/lists/${listId}`, () =>
      HttpResponse.json({
        ...listWith(
          { ...bananas, note: "https://a.example" },
          { ...milk, note: "https://a.example https://b.example" },
        ),
        note: "Buy at https://shop.example",
      }),
    ),
    http.put(`/api/lists/${listId}/note`, () =>
      HttpResponse.json(
        { error: { code: "note_changed", message: "Changed" } },
        { status: 409 },
      ),
    ),
  );
  await renderApp(`/lists/${listId}`);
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
  currency: "EUR",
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

const me = "01890000-0000-7000-8000-000000000001";
const marta = "01890000-0000-7000-8000-000000000002";

// One contact of a list of mine, and one with the name of an account.
function serveContacts(empty = false) {
  const contact = (n: number, fields: object) => ({
    id: `01890000-0000-7000-8000-0000000000c${String(n)}`,
    accountName: null,
    lists: [],
    ...fields,
  });
  server.use(
    http.get("/api/contacts", () =>
      HttpResponse.json({
        contacts: empty
          ? []
          : [
              contact(1, {
                email: "ola@example.com",
                name: "Ola",
                lists: [{ id: listId, name: "Party", role: "editor" }],
              }),
              contact(2, {
                email: "jan@example.com",
                name: null,
                accountName: "Jan",
              }),
            ],
      }),
    ),
  );
}

async function openContacts(empty = false) {
  serveAccount();
  serveContacts(empty);
  await renderApp("/contacts");
  await screen.findByRole("button", { name: "New contact" });
}

// The sharing window of the Party list, as `entry` of its menu opens it: with
// one person, one link, and for another's list its people.
async function openSharing(of: "nobody" | "mine" | "another's" | "guest") {
  if (of !== "guest") serveAccount();
  serveList();
  serveContacts();
  const expiresAt = "2099-01-03T12:00:00.000Z";
  const person = (id: string, name: string, role: string) => ({
    id,
    name,
    guestNumber: null,
    role,
    you: id === me,
  });
  if (of === "mine" || of === "another's") {
    server.use(
      http.get(`/api/lists/${listId}`, () =>
        HttpResponse.json({
          ...listWith(bananas),
          ...(of === "mine"
            ? { members: [marta], openLinks: true }
            : {
                role: "editor",
                people: [
                  person(marta, "Marta", "owner"),
                  person(me, "Ala", "editor"),
                ],
              }),
        }),
      ),
      http.get(`/api/lists/${listId}/sharing`, () =>
        HttpResponse.json({
          people: [
            {
              ...person(marta, "Marta", "editor"),
              address: "marta@example.com",
            },
          ],
          invitations: [],
          links: [{ url: "http://x/join/a", role: "shopper", expiresAt }],
        }),
      ),
    );
  }
  await renderApp(`/lists/${listId}`);
  await press("button", "List actions");
  await press("menuitem", /^(Share|Who has access)/);
  await screen.findByRole("dialog");
}

// The Party list as Marta shares it with me: Bananas to buy, Milk in the haul,
// which Marta took. A save of an item finds it gone.
async function openTheirList(role: "editor" | "shopper") {
  serveAccount();
  const person = (id: string, name: string, level: string) => ({
    id,
    name,
    guestNumber: null,
    role: level,
    you: id === me,
  });
  server.use(
    http.get(`/api/lists/${listId}`, () =>
      HttpResponse.json({
        ...listWith(bananas, {
          ...milk,
          checkedAt: "2026-10-30T12:00:00.000Z",
          checkedBy: marta,
        }),
        role,
        people: [person(marta, "Marta", "owner"), person(me, "Ala", role)],
        catalog: { categories: [], units: [] },
      }),
    ),
    http.patch(`/api/lists/${listId}/items/:item`, () =>
      HttpResponse.json(
        { error: { code: "not_found", message: "Not found" } },
        { status: 404 },
      ),
    ),
  );
  await renderApp(`/lists/${listId}`);
  await screen.findByRole("checkbox", { name: "Bananas" });
}

async function openShopperItem() {
  await openTheirList("shopper");
  await press("button", /^Bananas/);
  await screen.findByRole("dialog");
}

// Lists with one of mine that is shared, one shared with me and one that
// nobody else sees; `path` may name a filter.
async function openSharedLists(path: string, lists = threeLists) {
  const [mine, theirs, alone] = lists;
  server.use(
    http.get("/api/lists", () =>
      HttpResponse.json({
        lists: [
          { ...mine, members: [marta] },
          { ...theirs, role: "editor" },
          alone,
        ].filter(Boolean),
      }),
    ),
  );
  await renderApp(path);
  await screen.findByRole("button", { name: /^Show:/ });
}

// The page of a link: its preview, or why it can't be used.
async function openJoin(refusal: string | null) {
  server.use(
    http.get("/api/auth/get-session", () => HttpResponse.json(null)),
    http.get("/api/join", () =>
      refusal === null
        ? HttpResponse.json({
            listName: "Party",
            sharedBy: "Marta",
            role: "shopper",
            member: false,
          })
        : HttpResponse.json(
            { error: { code: refusal, message: "Refused." } },
            { status: refusal === "link_dead" ? 404 : 409 },
          ),
    ),
  );
  saveJoin("abc");
  await renderApp("/join");
  await screen.findByRole(refusal === null ? "button" : "link", {
    name: refusal === null ? "Join as a guest" : "Go to Szop",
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
    name: "Lists with shared lists",
    route: "/",
    open: () => openSharedLists("/"),
  },
  {
    name: "the filter of Lists",
    route: "/",
    open: async () => {
      await openSharedLists("/");
      await press("button", /^Show:/);
      await screen.findByRole("menu");
    },
  },
  {
    name: "Lists with a filter that shows nothing",
    route: "/",
    open: async () => {
      // Nothing is shared with me, and the address still asks for it.
      server.use(
        http.get("/api/lists", () =>
          HttpResponse.json({
            lists: [{ ...threeLists[0], members: [marta] }],
          }),
        ),
      );
      await renderApp("/?show=with-me");
      await screen.findByRole("button", { name: "Show all" });
    },
  },
  {
    name: "the question before leaving a list, on Lists",
    route: "/",
    open: async () => {
      await openSharedLists("/?show=with-me");
      await press("button", / actions$/);
      await press("menuitem", "Leave list");
      await screen.findByRole("alertdialog");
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
    name: "the list's Currency window",
    route: "lists/:id",
    open: async () => {
      await openList();
      await press("button", "List actions");
      await press("menuitem", /^Currency/);
      await screen.findByRole("dialog");
    },
  },
  {
    name: "the sharing window, inviting",
    route: "lists/:id",
    open: async () => {
      await openSharing("nobody");
      await screen.findByRole("button", { name: "Send invitation" });
    },
  },
  {
    name: "the sharing window, inviting, an address to save",
    route: "lists/:id",
    open: async () => {
      await openSharing("nobody");
      await user().type(
        await screen.findByRole("combobox", { name: "Email" }),
        "new@example.com",
      );
      await press("checkbox", "Save in contacts");
    },
  },
  {
    name: "Contacts",
    route: "contacts",
    open: () => openContacts(),
  },
  {
    name: "Contacts, none yet",
    route: "contacts",
    open: () => openContacts(true),
  },
  {
    name: "a new contact's window",
    route: "contacts",
    open: async () => {
      await openContacts();
      await press("button", "New contact");
      await screen.findByRole("dialog");
    },
  },
  {
    name: "a contact's window, with a shared list",
    route: "contacts",
    open: async () => {
      await openContacts();
      await press("button", /^Ola/);
      await screen.findByRole("button", { name: "Delete contact" });
    },
  },
  {
    name: "Contacts, for a guest",
    route: "contacts",
    open: async () => {
      await renderApp("/contacts");
      await screen.findByRole("heading", { name: "Sharing needs an account" });
    },
  },
  {
    name: "the sharing window, the people",
    route: "lists/:id",
    open: async () => {
      await openSharing("mine");
      await screen.findByRole("button", { name: /^Marta/ });
    },
  },
  {
    name: "the question before removing access",
    route: "lists/:id",
    open: async () => {
      await openSharing("mine");
      await press("button", /^Marta/);
      await press("menuitem", "Remove access");
      await screen.findByRole("alertdialog");
    },
  },
  {
    name: "the sharing window of another's list",
    route: "lists/:id",
    open: async () => {
      await openSharing("another's");
      await screen.findByRole("button", { name: "Leave list" });
    },
  },
  {
    name: "the question before leaving a list",
    route: "lists/:id",
    open: async () => {
      await openSharing("another's");
      await press("button", "Leave list");
      await screen.findByRole("alertdialog");
    },
  },
  {
    name: "the sharing window, for a guest",
    route: "lists/:id",
    open: async () => {
      await openSharing("guest");
      await screen.findByRole("link", { name: "Create account" });
    },
  },
  {
    name: "a list as an editor, with its menu",
    route: "lists/:id",
    open: async () => {
      await openTheirList("editor");
      await press("button", "List actions");
      await screen.findByRole("menu");
    },
  },
  {
    name: "the question before leaving, from the menu",
    route: "lists/:id",
    open: async () => {
      await openTheirList("editor");
      await press("button", "List actions");
      await press("menuitem", "Leave list");
      await screen.findByRole("alertdialog");
    },
  },
  {
    name: "a list as a shopper",
    route: "lists/:id",
    open: () => openTheirList("shopper"),
  },
  {
    name: "a shopper's cart with names",
    route: "lists/:id",
    open: async () => {
      await openTheirList("shopper");
      await press("button", /^Cart/);
      await screen.findByRole("dialog");
    },
  },
  {
    name: "a shopper's item window",
    route: "lists/:id",
    open: openShopperItem,
  },
  {
    name: "a shopper's window of an item that is gone",
    route: "lists/:id",
    open: async () => {
      await openShopperItem();
      await user().type(screen.getByRole("textbox"), "Ripe");
      await press("button", "Save");
      await screen.findByText("This item is no longer on the list");
    },
  },
  {
    name: "an editor's window of an item that is gone",
    route: "lists/:id",
    open: async () => {
      await openTheirList("editor");
      await press("button", /^Bananas/);
      await screen.findByRole("textbox", { name: "Name" });
      server.use(
        http.get(`/api/lists/${listId}`, () => HttpResponse.json(listWith())),
      );
      changedByOther(listId);
      await screen.findByText("This item is no longer on the list");
    },
  },
  {
    name: "a list with no access",
    route: "lists/:id",
    open: async () => {
      server.use(
        http.get(`/api/lists/${listId}`, () =>
          HttpResponse.json(
            { error: { code: "not_found", message: "Not found" } },
            { status: 404 },
          ),
        ),
      );
      await renderApp(`/lists/${listId}`);
      await screen.findByRole("link", { name: "My lists" });
    },
  },
  {
    name: "a list with a note",
    route: "lists/:id",
    open: openNote,
  },
  {
    name: "the note window",
    route: "lists/:id",
    open: async () => {
      await openNote();
      await press("button", "Edit note");
      await screen.findByRole("dialog");
    },
  },
  {
    name: "the two versions of a note",
    route: "lists/:id",
    open: async () => {
      await openNote();
      await press("button", "Edit note");
      await user().type(
        await screen.findByRole("textbox", { name: "Note" }),
        " today",
      );
      await press("button", "Save");
      await screen.findByRole("dialog", { name: "The note has two versions" });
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
      storeAskQuantity(true);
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
    name: "the catalog browser from a template, with a tick",
    route: "templates/:id/add",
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
      await renderApp(`/templates/${templateId}/add`);
      await press("button", /^Bakery/);
      await press("checkbox", /^Croissant/);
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
    name: "the template's Currency window",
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
      await press("menuitem", /^Currency/);
      await screen.findByRole("dialog");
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
    name: "a category's icons",
    route: "catalog",
    open: async () => {
      await openCategoryMode();
      await press("button", "Bakery actions");
      await press("menuitem", "Edit");
      await press("button", /^Icon/);
      await screen.findByRole("radiogroup", { name: "Icon" });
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
    name: "Join",
    route: "join",
    open: () => openJoin(null),
  },
  {
    name: "Join by a dead link",
    route: "join",
    open: () => openJoin("link_dead"),
  },
  {
    name: "Join of a full list",
    route: "join",
    open: () => openJoin("list_full"),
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
