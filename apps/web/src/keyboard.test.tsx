// What is tested: the keyboard on the real pages (KEY). Each screen of
// test/screens.ts is opened with its data and its windows, the arrows are
// pressed until they lead nowhere new, and every control that can be used must
// have been reached, or have its own shortcut or its row's action (the sweep).
//
// Cases:
// - KEY-1.9: the sweep has a screen for every route
// - KEY-1.9: no control needs Tab (one case per screen)
// - KEY-1.4: Enter opens the row (a list, a template, an item, a product and a
//   unit)
// - KEY-1.8: the focus goes on after an item is checked
// - KEY-2.2: the row's letters (a list, a template, an item, a template's
//   item, a category, a product and a unit)
// - KEY-2.3: the screen's letters (N, A, C, H, E, /, Z and Shift+M)

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import type { ListItem } from "@szop/shared";
import { rowActions } from "./keyboard/row-actions.tsx";
import { shortcuts } from "./keyboard/shortcuts.ts";
import { findControl, topPopup, typesInto } from "./keyboard/stops.ts";
import { createRoutes } from "./routes.tsx";
import { desktopQuery } from "./shell/use-media-query.ts";
import { stubMatchMedia } from "./test/match-media.ts";
import { bananas, listId, listWith, milk } from "./test/items.ts";
import { threeLists } from "./test/lists.ts";
import { renderApp } from "./test/render-app.tsx";
import {
  openCatalog,
  openCategoryMode,
  openTemplates,
  screens,
} from "./test/screens.ts";
import { server } from "./test/server.ts";

const paths = createRoutes(new QueryClient())
  .flatMap((shell) => shell.children ?? [])
  .flatMap((frame) => frame.children ?? [])
  .map((route) => route.path ?? "/");

// What a person can use now, in the window on top or on the page.
const enabled = () =>
  [
    ...(topPopup() ?? document).querySelectorAll<HTMLElement>(
      'a[href], button, input, select, textarea, [tabindex="0"], [role="radio"], [role^="menuitem"]',
    ),
  ].filter(
    (one) =>
      one.checkVisibility() &&
      !one.closest('[aria-hidden="true"], [data-base-ui-focus-guard]') &&
      !one.matches(":disabled, [aria-disabled='true'], [data-disabled]"),
  );

const active = () => document.activeElement as HTMLElement;

async function pass(seen: Set<Element>, on: string, aside: string) {
  const user = userEvent.setup({ delay: null });
  const passed = new Set<Element>();
  for (;;) {
    const before = active();
    await user.keyboard(`{${on}}`);
    // A number and a choice keep ↑ and ↓, so the other two leave them.
    if (active() === before && typesInto(before))
      await user.keyboard(`{${aside}}`);
    // A menu goes round.
    if (active() === before || passed.has(active())) return;
    passed.add(active());
    seen.add(active());
  }
}

// The row's action that does what a control beside the row's main one does.
const inRow: [RegExp, string][] = [
  [/^checkbox/, "check"],
  [/^button: Put .* back$/, "check"],
  [/^button: Move /, "move-up"],
  [/^link: New list/, "new-list"],
];

const nameOf = (one: Element) =>
  `${one.getAttribute("role") ?? { A: "link", BUTTON: "button", INPUT: one.getAttribute("type") ?? "text" }[one.tagName] ?? one.tagName}: ${one.getAttribute("aria-label") ?? one.textContent}`;

function covered(one: HTMLElement) {
  const ids = one.dataset["shortcut"]?.split(" ") ?? [];
  if (ids.some((id) => id in shortcuts && findControl(id, topPopup()) === one))
    return true;
  const row = one.closest<HTMLElement>("[data-row]")?.dataset["row"];
  if (row === undefined) return false;
  const actions = rowActions(row);
  // The row's ⋮ opens the same menu as M.
  if (one.ariaHasPopup === "menu") return actions.length > 0;
  const id = inRow.find(([name]) => name.test(nameOf(one)))?.[1];
  return actions.some((action) => action.id === id);
}

describe("KEY-1.9: the arrows and the shortcuts reach every control", () => {
  it("KEY-1.9: the sweep has a screen for every route", () => {
    // The design page is the developer's own.
    expect([...new Set(screens.map((one) => one.route))].sort()).toEqual(
      paths.filter((path) => path !== "design").sort(),
    );
  });

  it.each(screens)("KEY-1.9: no control needs Tab: $name", async (one) => {
    // On a phone the menu is a window of its own.
    stubMatchMedia({ [desktopQuery]: !one.name.startsWith("the menu") });
    await one.open();
    await waitFor(() => {
      expect(screen.queryByText("Loading")).not.toBeInTheDocument();
    });
    if (!topPopup()) active().blur();
    const seen = new Set<Element>([active()]);
    await pass(seen, "ArrowDown", "ArrowRight");
    await pass(seen, "ArrowUp", "ArrowLeft");
    const missed = enabled().filter((el) => !seen.has(el) && !covered(el));
    expect(missed.map(nameOf)).toEqual([]);
  });
});

const keys = (text: string) => userEvent.setup({ delay: null }).keyboard(text);
const title = (name: string | RegExp) =>
  screen.findByRole("heading", { level: 1, name });
const focused = (role: string, name: string | RegExp) =>
  waitFor(() => {
    expect(screen.getByRole(role, { name })).toHaveFocus();
  });

async function openLists() {
  server.use(
    http.get("/api/lists", () => HttpResponse.json({ lists: threeLists })),
    http.get(`/api/lists/${listId}`, () => HttpResponse.json(listWith())),
  );
  const router = await renderApp("/");
  await screen.findByRole("link", { name: "Party" });
  return router;
}

// A list whose items change as the page asks.
const bread = { ...bananas, id: `${bananas.id.slice(0, -1)}3`, name: "Bread" };
const eggs = { ...bananas, id: `${bananas.id.slice(0, -1)}4`, name: "Eggs" };
async function openItems(where: "lists" | "templates" = "lists") {
  let items: ListItem[] = [
    bananas,
    bread,
    ...(where === "lists"
      ? [{ ...milk, checkedAt: "2026-10-30T12:00:00.000Z" }, eggs]
      : []),
  ];
  const at = `/api/${where}/${listId}`;
  server.use(
    http.get(at, () => HttpResponse.json(listWith(...items))),
    http.patch(`${at}/items/:id`, async ({ params, request }) => {
      const { checked } = (await request.json()) as { checked: boolean };
      items = items.map((item) =>
        item.id === params["id"]
          ? { ...item, checkedAt: checked ? "2026-10-31T12:00:00.000Z" : null }
          : item,
      );
      return HttpResponse.json(items.find((item) => item.id === params["id"]));
    }),
    http.delete(`${at}/items/:id`, ({ params }) => {
      items = items.filter((item) => item.id !== params["id"]);
      return new HttpResponse(null, { status: 204 });
    }),
  );
  await renderApp(`/${where}/${listId}`);
  await screen.findByText("Bananas");
}

async function openWeekly() {
  server.use(
    http.get("/api/templates/:id", ({ params }) =>
      HttpResponse.json({
        ...listWith(bananas),
        id: params["id"],
        name: "Weekly",
      }),
    ),
  );
  await openTemplates();
}

async function openUnits() {
  await renderApp("/units");
  await screen.findByRole("button", { name: "Add unit" });
}

describe("KEY-1 and KEY-2: the rows and the screens by the keyboard", () => {
  beforeEach(() => {
    stubMatchMedia({ [desktopQuery]: true });
  });

  describe("KEY-1.4: Enter opens the row", () => {
    it("a list", async () => {
      await openLists();
      await keys("{ArrowDown}{Enter}");
      expect(await title("Party")).toBeInTheDocument();
    });

    it("a template", async () => {
      await openWeekly();
      await keys("{ArrowDown}{Enter}");
      expect(await title("Weekly")).toBeInTheDocument();
    });

    it("an item", async () => {
      await openItems();
      await keys("{ArrowDown}{Enter}");
      expect(
        await screen.findByRole("dialog", { name: "Edit item" }),
      ).toBeInTheDocument();
    });

    it("a product", async () => {
      await openCatalog();
      await keys("{ArrowDown}{Enter}");
      expect(
        await screen.findByRole("dialog", { name: "Edit product" }),
      ).toBeInTheDocument();
    });

    it("a unit", async () => {
      await openUnits();
      await keys("{ArrowDown}{Enter}");
      expect(
        await screen.findByRole("dialog", { name: "Edit unit" }),
      ).toBeInTheDocument();
    });
  });

  it("KEY-1.8: the focus goes on after an item is checked", async () => {
    await openItems();
    await keys("{ArrowDown}");
    const first = active().closest<HTMLElement>("[data-row]")?.dataset["row"];
    await keys(" ");
    // The next one at once, and still once the first is gone from its place.
    await waitFor(() => {
      expect(screen.getAllByRole("checkbox")).toHaveLength(2);
    });
    const second = active().closest<HTMLElement>("[data-row]")?.dataset["row"];
    expect(second).toBeDefined();
    expect(second).not.toBe(first);
    // The last one: there is no next, so the one before.
    await keys("{ArrowDown} ");
    await waitFor(() => {
      expect(screen.getAllByRole("checkbox")).toHaveLength(1);
    });
    expect(active().closest<HTMLElement>("[data-row]")?.dataset["row"]).toBe(
      second,
    );
  });

  describe("KEY-2.2: the row's letters", () => {
    it("a list: X selects, D asks, M opens the menu", async () => {
      await openLists();
      await keys("{ArrowDown}m");
      const menu = await screen.findByRole("menu");
      expect(
        within(menu)
          .getAllByRole("menuitem")
          .map((entry) => entry.textContent),
      ).toEqual(["SelectX", "RenameR", "DeleteD"]);
      await keys("{Escape}");
      await focused("link", "Party");
      await keys("d");
      expect(await screen.findByRole("alertdialog")).toHaveTextContent("Party");
      await keys("{Escape}");
      await focused("link", "Party");
      await keys("x");
      expect(
        await screen.findByRole("checkbox", { name: /^Party/ }),
      ).toBeChecked();
      await focused("checkbox", /^Party/);
      // While selecting, Space and X tick.
      await keys("{ArrowDown} ");
      expect(screen.getByRole("checkbox", { name: /^Weekend/ })).toBeChecked();
      await keys("x");
      expect(
        screen.getByRole("checkbox", { name: /^Weekend/ }),
      ).not.toBeChecked();
    });

    it("a list: R opens it with its name to write over", async () => {
      await openLists();
      await keys("{ArrowDown}r");
      const list = await screen.findByRole<HTMLInputElement>("textbox", {
        name: "List name",
      });
      await waitFor(() => {
        expect(list).toHaveFocus();
      });
      expect(list.selectionEnd).toBe("Party".length);
    });

    it("a template: X selects and D asks", async () => {
      await openWeekly();
      await keys("{ArrowDown}d");
      expect(await screen.findByRole("alertdialog")).toHaveTextContent(
        "Weekly",
      );
      await keys("{Escape}");
      await focused("link", /^Weekly/);
      await keys("x");
      expect(
        await screen.findByRole("checkbox", { name: /^Weekly/ }),
      ).toBeChecked();
    });

    it("an item: Space puts it in the cart, D removes it and Z undoes", async () => {
      await openItems();
      await keys("{ArrowDown} ");
      await waitFor(() => {
        expect(screen.getAllByRole("checkbox")).toHaveLength(2);
      });
      const row = active().closest<HTMLElement>("[data-row]");
      await keys("d");
      await waitFor(() => {
        expect(row).not.toBeInTheDocument();
      });
      expect(screen.getAllByRole("checkbox")).toHaveLength(1);
      const restored: string[] = [];
      server.use(
        http.post(`/api/lists/${listId}/items`, async ({ request }) => {
          const item = (await request.json()) as ListItem;
          restored.push(item.name);
          return HttpResponse.json({ ...bananas, ...item }, { status: 201 });
        }),
      );
      await screen.findByText(/^Removed /);
      await keys("z");
      await waitFor(() => {
        expect(restored).toHaveLength(1);
      });
    });

    it("an item in the cart: Space puts it back", async () => {
      await openItems();
      await keys("h");
      const cart = await screen.findByRole("dialog");
      await within(cart).findByText("Milk");
      // The row comes after the drawer's own controls.
      while (!active().matches("[data-row-main]")) await keys("{ArrowDown}");
      expect(active()).toHaveTextContent("Milk");
      await keys(" ");
      await waitFor(() => {
        expect(cart).not.toHaveTextContent("Milk");
      });
    });

    it("a template's item: D removes it", async () => {
      await openItems("templates");
      const rows = () => document.querySelectorAll("main [data-row]").length;
      expect(rows()).toBe(2);
      await keys("{ArrowDown}d");
      await waitFor(() => {
        expect(rows()).toBe(1);
      });
      expect(await screen.findByText(/^Removed /)).toBeInTheDocument();
    });

    it("a category: R edits it, D asks, M has the rest", async () => {
      server.use(
        http.get("/api/catalog/categories/:id/usage", () =>
          HttpResponse.json({ items: 0, templates: 0 }),
        ),
      );
      await openCategoryMode();
      active().blur();
      await keys("{ArrowDown}m");
      const menu = await screen.findByRole("menu");
      const entries = within(menu)
        .getAllByRole("menuitem")
        .map((entry) => entry.textContent);
      expect(entries).toEqual([
        "EditR",
        "Add subcategory",
        "Move up",
        "Move down",
        "DeleteD",
      ]);
      await keys("{Escape}");
      await waitFor(() => {
        expect(menu).not.toBeInTheDocument();
      });
      await keys("r");
      expect(
        await screen.findByRole("dialog", { name: "Edit category" }),
      ).toBeInTheDocument();
      await keys("{Escape}");
      await waitFor(() => {
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      });
      await keys("d");
      expect(await screen.findByRole("alertdialog")).toHaveTextContent(
        "Dairy & eggs",
      );
    });

    it("a product: D removes it", async () => {
      const removed: string[] = [];
      server.use(
        http.delete("/api/catalog/products/:id", ({ params }) => {
          removed.push(String(params["id"]));
          return new HttpResponse(null, { status: 204 });
        }),
      );
      await openCatalog();
      await keys("{ArrowDown}d");
      await waitFor(() => {
        expect(removed).toHaveLength(1);
      });
    });

    it("a product: Z right after D waits for the removal, then brings it back", async () => {
      const calls: string[] = [];
      let answer: () => void = () => undefined;
      server.use(
        http.delete("/api/catalog/products/:id", async () => {
          calls.push("remove");
          await new Promise<void>((resolve) => {
            answer = resolve;
          });
          calls.push("removed");
          return new HttpResponse(null, { status: 204 });
        }),
        http.post("/api/catalog/products", async ({ request }) => {
          calls.push("restore");
          return HttpResponse.json(await request.json(), { status: 201 });
        }),
      );
      await openCatalog();
      await keys("{ArrowDown}d");
      await screen.findByText(/ was removed from the catalog\.$/);
      await waitFor(() => {
        expect(calls).toEqual(["remove"]);
      });
      await keys("z");
      // Time enough for a request that does not wait.
      await new Promise((resolve) => setTimeout(resolve, 100));
      answer();
      await waitFor(() => {
        expect(calls).toEqual(["remove", "removed", "restore"]);
      });
    });

    it("a unit: D asks", async () => {
      await openUnits();
      await keys("{ArrowDown}d");
      expect(await screen.findByRole("alertdialog")).toBeInTheDocument();
    });
  });

  describe("KEY-2.3: the screen's letters", () => {
    it("N creates a list", async () => {
      await openLists();
      await keys("n");
      expect(await title("New list")).toBeInTheDocument();
    });

    it.each([
      ["a product", openCatalog, "Add product"],
      ["a category", openCategoryMode, "Add category"],
      ["a unit", openUnits, "Add unit"],
    ])("N opens the form of %s", async (_what, open, name) => {
      await open();
      active().blur();
      await keys("n");
      expect(await screen.findByRole("dialog", { name })).toBeInTheDocument();
    });

    it("A goes to the add field, and Esc leaves it", async () => {
      await openItems();
      await keys("a");
      await focused("combobox", /./);
      await keys("{Escape}");
      await waitFor(() => {
        expect(screen.getByRole("combobox")).not.toHaveFocus();
      });
    });

    it("C opens the catalog to add from, and Esc comes back", async () => {
      await openItems();
      await keys("c");
      expect(await title("Add to Party")).toBeInTheDocument();
      await keys("{Escape}");
      expect(
        await screen.findByRole("button", { name: "List actions" }),
      ).toBeInTheDocument();
    });

    it("H opens the cart, and Shift+M the screen's menu", async () => {
      await openItems();
      await keys("h");
      expect(await screen.findByRole("dialog")).toHaveTextContent("Milk");
      await keys("{Escape}");
      await waitFor(() => {
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      });
      await keys("{Shift>}M{/Shift}");
      expect(await screen.findByRole("menu")).toHaveTextContent("Rename");
    });

    it("E edits the categories, Esc ends it, and / searches", async () => {
      await openCatalog();
      await keys("e");
      expect(
        await screen.findByRole("button", { name: "Done" }),
      ).toBeInTheDocument();
      await keys("{Escape}");
      expect(
        await screen.findByRole("button", { name: "Edit categories" }),
      ).toBeInTheDocument();
      await keys("/");
      await focused("searchbox", /./);
      expect(screen.getByRole("searchbox")).toHaveValue("");
    });
  });
});
