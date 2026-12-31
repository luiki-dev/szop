// What is tested: the Catalog page without a search, opened through the real
// routes with the API's answers replaced.
//
// Cases:
// - CatalogPage:
//   - PRD-2.1, APP-1.9: Catalog sits under Setup in the menu and opens the page
//   - PRD-2.8, APP-4.1: shows skeleton cards while loading
//   - PRD-2.2, PRD-2.3: shows the top-level categories collapsed, with their
//     counts
//   - PRD-2.2, PRD-2.5: opens a category to its products first, then its
//     subcategories
//   - announces the number of matches in a status region
//   - PRD-2.4: expands and collapses everything
//   - PRD-2.2: keeps a child open when its parent is closed and reopened
//   - PRD-2.8, APP-4.3: says the catalog could not be loaded and offers Try
//     again
//   - PRD-2.8: shows the same error card for a body that does not match the
//     schema
//   - PRD-2.9: wraps a long product name
//   - shows no unit text for a product without a unit
//   - opens a category with nothing in it without an error
//   - PRD-1.6: shows the "No category" group last, with the price of a product
//   - PRD-1.6: counts the "No category" group's products, not as a category,
//     and Expand all opens it
//   - keeps the catalog on screen when a refetch fails
//   - PRD-1.2: a tap on a product opens Edit product, and saving shows the
//     change in its row
//   - PRD-1.1: Add product saves, opens the product's categories and shades it
//   - PRD-1.7: Add product starts with the category last saved, and Cancel
//     does not change it
//   - PRD-1.7: the category is forgotten when the page is left
//   - PRD-1.1: Add "birthday" after an empty search fills the name
//   - PRD-1.3: removing shows a toast, and Undo puts back the same ID
//   - PRD-1.3: Undo shows the server's message when the name was taken
//     meanwhile
//   - PRD-1.1: on a desktop the header's Add product opens the form, and is
//     missing while the catalog loads
//   - PRD-1.1: the header's Add product is missing after a failed load
//   - PRD-1.2, PRD-1.3: the focus goes back to the row after Cancel and Save
//     (also when the row moved to another category), and to the page after
//     Remove product
//   - PRD-1.1: Add "birthday" gives the focus back to its button after Cancel
//     and to the saved product's row after Save
//   - ITM-6.1 (#415): the focus goes back with the ring only when the form was
//     opened from the keyboard, from a row, from Add product or from
//     Add "birthday", after Cancel and after Save
//   - PRD-1.3: Undo pressed while the delete is on its way sends the create
//     after the delete is answered
//   - PRD-1.1: a product saved while a search hides it clears the search
//   - PRD-1.1: a product saved while a search shows it keeps the search and
//     is visible there, in a category or without one, when it was closed
//   - APP-1.10: Back restores the search and the open categories, also after
//     a refetch of the catalog, and a new entry starts empty
// - CatalogPage, category mode:
//   - CAT-1: entering hides the search, the counts, the products and "No
//     category", and shows the bar, the tools and Add category
//   - CAT-1: Done brings back the open categories and the search
//   - CAT-1: Back from the mode restores them too
//   - CAT-1: Edit categories is disabled offline, and going offline keeps the
//     mode with Add category disabled
//   - CAT-1: with no categories the mode shows the empty state
//   - CAT-1: the title row says Editing categories, has no menu button and
//     holds Done
//   - CAT-1: on a desktop Edit categories sits beside Add product, and Add
//     category beside Done
//   - CAT-1: the focus goes to Done on entering and back to Edit categories on
//     leaving
//   - CAT-1: a long category name wraps in the mode
// - CatalogPage, category menu and form:
//   - CAT-2.3: ⋮ offers Edit, Add subcategory, Move up, Move down and Delete,
//     the first row without Move up and the last without Move down
//   - CAT-3.1: confirming removes the subtree from the tree
//   - CAT-3.1: a refused delete keeps the category on the page and the dialog
//     open
//   - CAT-3.1: Delete category in the form closes the form and opens the
//     dialog, and confirming removes the subtree
//   - CAT-2.3: Move up and Move down send the level's new order and leave the
//     focus on ⋮
//   - CAT-2.3: the menu is disabled offline
//   - CAT-1.1: Add category opens the form with no parent, Add subcategory
//     with the category as Parent, and Edit with the category's own values
//   - CAT-1.1: after saving, the parent is open and the new row shaded
//   - CAT-1: leaving the mode offline puts the focus on the page's heading

import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import {
  fireEvent,
  act,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { http, HttpResponse, type JsonBodyType } from "msw";
import { createMemoryRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createRoutes } from "../routes.tsx";
import { stubMatchMedia } from "../test/match-media.ts";
import { smallCatalog, longName } from "../test/catalog.ts";
import { server } from "../test/server.ts";
import { desktopQuery } from "../shell/use-media-query.ts";
import { Toasts } from "../shell/toasts.tsx";

// The real route table, as in shell.test.tsx; a phone unless a test says
// otherwise (setup.ts). The shell's menu asks /api/health only on a desktop.
async function renderApp(path = "/catalog", held = false) {
  const client = new QueryClient();
  const router = createMemoryRouter(createRoutes(client), {
    initialEntries: [path],
  });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
      <Toasts />
    </QueryClientProvider>,
  );
  // The frame draws at once; the page, once the loaders are done (a test that
  // holds a request says `held`, and the frame is what it gets).
  if (!held) {
    await waitFor(() => {
      expect(router.state.initialized).toBe(true);
    });
    // The router draws the page in a transition, one tick after it is ready.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
  await waitFor(() => {
    expect(screen.getByRole("main")).toBeInTheDocument();
  });
  return { router, client };
}

function serveCatalog(body: JsonBodyType = smallCatalog) {
  server.use(http.get("/api/catalog", () => HttpResponse.json(body)));
}

// A catalog that keeps what the writes do, as the real API would, so the
// refetch after a write answers with it.
function serveWritable() {
  const products: Record<string, unknown>[] = [...smallCatalog.products];
  const at = (id: string) => products.findIndex((one) => one.id === id);
  const created: unknown[] = [];
  server.use(
    http.get("/api/catalog", () =>
      HttpResponse.json({ ...smallCatalog, products }),
    ),
    http.post("/api/catalog/products", async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>;
      created.push(body);
      products.push(body);
      return HttpResponse.json(body, { status: 201 });
    }),
    http.patch("/api/catalog/products/:id", async ({ request, params }) => {
      const i = at(String(params.id));
      products[i] = {
        ...products[i],
        ...((await request.json()) as object),
      };
      return HttpResponse.json(products[i]);
    }),
    http.delete("/api/catalog/products/:id", ({ params }) => {
      products.splice(at(String(params.id)), 1);
      return new HttpResponse(null, { status: 204 });
    }),
  );
  return { created };
}

// The "Milk" product's row, once its categories are open.
function openMilk() {
  fireEvent.click(category("Dairy & eggs"));
  fireEvent.click(category("Milk"));
}

// The Category field's button, and picking Cheese in its picker.
const categoryField = () => screen.getByRole("button", { name: /^Category/ });
async function pickCheese() {
  await userEvent.click(categoryField());
  // The picker opens the chosen category's parents already.
  const parent = screen.getByRole("button", {
    name: "Dairy & eggs, subcategories",
  });
  if (parent.getAttribute("aria-expanded") === "false")
    await userEvent.click(parent);
  await userEvent.click(screen.getByRole("radio", { name: "Cheese" }));
}

const category = (name: string) =>
  screen.getByRole("button", { name: new RegExp(`^${name}, \\d+ products?$`) });

describe("CatalogPage", () => {
  it("PRD-2.1, APP-1.9: Catalog sits under Setup in the menu and opens the page", async () => {
    stubMatchMedia({ [desktopQuery]: true });
    serveCatalog();
    await renderApp("/");

    const menu = screen.getByRole("navigation", { name: "Menu" });
    const setup = within(menu).getByText("Setup");
    const developer = within(menu).getByText("Developer");
    expect(
      setup.compareDocumentPosition(developer) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    const link = within(menu).getByRole("link", { name: "Catalog" });
    expect(link).toHaveAttribute("href", "/catalog");

    fireEvent.click(link);

    expect(
      await screen.findByRole("heading", { level: 1, name: "Catalog" }),
    ).toBeInTheDocument();
    // The tab's title is set by an effect, after the heading draws.
    await waitFor(() => {
      expect(document.title).toBe("Catalog · Szop");
    });
    expect(await screen.findByText("3 categories · 10 products")).toBeVisible();
  });

  it("PRD-2.8, APP-4.1: shows skeleton cards while loading", async () => {
    let release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.get("/api/catalog", async () => {
        await gate;
        return HttpResponse.json(smallCatalog);
      }),
    );
    await renderApp("/catalog", true);

    expect(
      (await screen.findAllByTestId("skeleton-card")).length,
    ).toBeGreaterThan(0);
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();

    release();
    expect(
      await screen.findByRole("button", { name: /^Bakery/ }),
    ).toBeVisible();
    expect(screen.queryByTestId("skeleton-card")).not.toBeInTheDocument();
  });

  it("PRD-2.2, PRD-2.3: shows the top-level categories collapsed, with their counts", async () => {
    serveCatalog();
    await renderApp();

    for (const name of [
      "Dairy & eggs, 7 products",
      "Bakery, 3 products",
      "Empty shelf, 0 products",
    ]) {
      expect(await screen.findByRole("button", { name })).toHaveAttribute(
        "aria-expanded",
        "false",
      );
    }
    expect(screen.getByText("3 categories · 10 products")).toBeInTheDocument();
    expect(screen.queryByText("Bread")).not.toBeInTheDocument();
  });

  it("PRD-2.2, PRD-2.5: opens a category to its products first, then its subcategories", async () => {
    serveCatalog();
    await renderApp();
    fireEvent.click(await screen.findByRole("button", { name: /^Dairy/ }));

    const panel = document.getElementById(
      category("Dairy & eggs").getAttribute("aria-controls") ?? "",
    );
    expect(panel).not.toBeNull();
    const rows = within(panel as HTMLElement)
      .getAllByRole("listitem")
      .filter((row) => (panel as HTMLElement) === row.parentElement);
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining("Crème fraîche"),
      expect.stringContaining("Eggs"),
      expect.stringMatching(/^Milk3/),
      expect.stringMatching(/^Cheese2/),
    ]);
    expect(category("Dairy & eggs")).toHaveAttribute("aria-expanded", "true");
  });

  it("announces the number of matches in a status region", async () => {
    serveCatalog();
    await renderApp();
    await screen.findByRole("button", { name: /^Dairy/ });
    expect(screen.getByRole("status")).toHaveTextContent("3 categories");

    fireEvent.change(
      screen.getByRole("searchbox", { name: "Search the catalog" }),
      { target: { value: "oat milk" } },
    );
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent("1 product");
    });
  });

  it("PRD-2.4: expands and collapses everything", async () => {
    serveCatalog();
    await renderApp();
    await screen.findByRole("button", { name: /^Dairy/ });

    const expand = screen.getByRole("button", { name: "Expand all" });
    const collapse = screen.getByRole("button", { name: "Collapse all" });
    // On a phone only the icon shows; from lg the label does too.
    expect(expand).toHaveAttribute("aria-label", "Expand all");
    expect(collapse).toHaveAttribute("aria-label", "Collapse all");
    expect(within(expand).getByText("Expand all")).toHaveClass(
      "hidden",
      "lg:inline",
    );
    expect(within(collapse).getByText("Collapse all")).toHaveClass(
      "hidden",
      "lg:inline",
    );

    fireEvent.click(expand);
    const disclosures = screen
      .getAllByRole("button", { name: /, \d+ products?$/ })
      .map((button) => button.getAttribute("aria-expanded"));
    expect(disclosures).toHaveLength(6);
    expect(new Set(disclosures)).toEqual(new Set(["true"]));
    expect(screen.getByText("Oat milk")).toBeInTheDocument();

    fireEvent.click(collapse);
    const closed = screen
      .getAllByRole("button", { name: /, \d+ products?$/ })
      .map((button) => button.getAttribute("aria-expanded"));
    expect(new Set(closed)).toEqual(new Set(["false"]));
    expect(screen.queryByText("Oat milk")).not.toBeInTheDocument();
  });

  it("PRD-2.2: keeps a child open when its parent is closed and reopened", async () => {
    serveCatalog();
    await renderApp();
    const dairy = await screen.findByRole("button", { name: /^Dairy/ });
    fireEvent.click(dairy);
    fireEvent.click(category("Milk"));
    fireEvent.click(category("Plant-based"));
    expect(screen.getByText("Oat milk")).toBeInTheDocument();

    fireEvent.click(dairy);
    expect(screen.queryByText("Oat milk")).not.toBeInTheDocument();
    fireEvent.click(dairy);

    expect(category("Milk")).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Oat milk")).toBeInTheDocument();
  });

  it("PRD-2.8, APP-4.3: says the catalog could not be loaded and offers Try again", async () => {
    // The route's loader and the page each ask once, so the failure lasts
    // until Try again, not for the first request only.
    let failing = true;
    server.use(
      http.get("/api/catalog", () => {
        return failing
          ? HttpResponse.json(
              {
                error: {
                  code: "internal_error",
                  message: "Internal server error",
                },
              },
              { status: 500 },
            )
          : HttpResponse.json(smallCatalog);
      }),
    );
    await renderApp();

    expect(
      await screen.findByText("The catalog could not be loaded."),
    ).toBeVisible();
    expect(screen.getByText("Internal server error")).toBeVisible();
    failing = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    fireEvent.click(await screen.findByRole("button", { name: /^Bakery/ }));
    expect(
      screen.queryByText("The catalog could not be loaded."),
    ).not.toBeInTheDocument();
    // The units come from the catalog that arrived after the retry.
    expect(screen.getByText("Croissant").closest("li")).toHaveTextContent(
      "Croissantpcs",
    );
  });

  it("PRD-2.8: shows the same error card for a body that does not match the schema", async () => {
    serveCatalog({
      ...smallCatalog,
      categories: [{ id: "c1", parentId: null, position: 0 }],
    });
    await renderApp();

    expect(
      await screen.findByText("The catalog could not be loaded."),
    ).toBeVisible();
    expect(screen.getByRole("button", { name: "Try again" })).toBeVisible();
  });

  it("PRD-2.9: wraps a long product name", async () => {
    serveCatalog();
    await renderApp();
    fireEvent.click(await screen.findByRole("button", { name: /^Bakery/ }));

    const name = screen.getByText(longName);
    expect(name).toHaveClass("wrap-break-word");
    expect(name).not.toHaveClass("truncate");
  });

  it("shows no unit text for a product without a unit", async () => {
    serveCatalog();
    await renderApp();
    fireEvent.click(await screen.findByRole("button", { name: /^Bakery/ }));

    const bread = screen.getByText("Bread").closest("li");
    expect(bread).toHaveTextContent(/^Bread$/);
    expect(screen.getByText("Croissant").closest("li")).toHaveTextContent(
      "Croissantpcs",
    );
  });

  it("opens a category with nothing in it without an error", async () => {
    serveCatalog();
    await renderApp();
    const empty = await screen.findByRole("button", { name: /^Empty shelf/ });

    fireEvent.click(empty);

    await waitFor(() => {
      expect(empty).toHaveAttribute("aria-expanded", "true");
    });
    expect(
      screen.queryByRole("button", { name: "Try again" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("3 categories · 10 products")).toBeInTheDocument();
  });

  it("PRD-1.6: shows the No category group last, with the price of a product", async () => {
    serveCatalog({
      ...smallCatalog,
      products: [
        ...smallCatalog.products,
        {
          id: "q1",
          name: "Candles",
          categoryId: null,
          unitId: "u2",
          price: 129,
        },
      ],
    });
    await renderApp();

    const groups = (
      await screen.findAllByRole("button", { name: /products?$/ })
    )
      .filter((button) => button.getAttribute("aria-expanded") !== null)
      .map((button) => button.getAttribute("aria-label"));
    expect(groups.at(-1)).toBe("No category, 1 product");

    fireEvent.click(category("No category"));
    expect(screen.getByText("Candles")).toBeVisible();
    expect(screen.getByText("€1.29 / l")).toBeVisible();
  });

  it("ITM-1.3: a product's line is in the workspace's currency", async () => {
    serveCatalog({
      ...smallCatalog,
      currency: "PLN",
      products: [
        {
          id: "p1",
          name: "Candles",
          categoryId: null,
          unitId: "u2",
          price: 129,
        },
      ],
    });
    await renderApp("/catalog");

    await screen.findByRole("button", { name: /^No category/ });
    fireEvent.click(category("No category"));

    expect(
      screen.getByRole("button", { name: "Candles, 1.29\u00a0zł / l" }),
    ).toBeVisible();
  });

  it("APP-1.10: Back restores the search and the open categories, a new entry starts empty", async () => {
    serveCatalog();
    const { router, client } = await renderApp();
    const search = await screen.findByRole("searchbox", {
      name: "Search the catalog",
    });
    expect(search).toHaveAttribute("name", "search");

    fireEvent.click(category("Bakery"));
    fireEvent.change(search, { target: { value: "croiss" } });
    fireEvent.click(category("Bakery"));
    fireEvent.change(search, { target: { value: "" } });
    fireEvent.change(search, { target: { value: "milk" } });
    // A refetch swaps the data while the page is open.
    await act(() => client.invalidateQueries({ queryKey: ["catalog"] }));
    expect(screen.getByRole("searchbox")).toHaveValue("milk");

    await act(() => router.navigate("/design"));
    await act(() => router.navigate(-1));
    expect(await screen.findByRole("searchbox")).toHaveValue("milk");
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "" } });
    // The browsing set came back too: Bakery was opened first.
    expect(category("Bakery")).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Bread")).toBeVisible();

    await act(() => router.navigate("/catalog"));
    expect(await screen.findByRole("searchbox")).toHaveValue("");
    expect(category("Bakery")).toHaveAttribute("aria-expanded", "false");
  });

  it("PRD-1.6: counts the No category products but not the group, and Expand all opens it", async () => {
    serveCatalog({
      ...smallCatalog,
      products: [
        ...smallCatalog.products,
        {
          id: "q1",
          name: "Candles",
          categoryId: null,
          unitId: null,
          price: null,
        },
      ],
    });
    await renderApp();

    expect(await screen.findByText("3 categories · 11 products")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Expand all" }));
    expect(category("No category")).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Candles")).toBeVisible();
  });

  it("keeps the catalog and its open category when a refetch fails", async () => {
    serveCatalog();
    const { client } = await renderApp();
    fireEvent.click(await screen.findByRole("button", { name: /^Bakery/ }));
    server.use(
      http.get("/api/catalog", () =>
        HttpResponse.json(
          { error: { code: "internal_error", message: "Down" } },
          { status: 500 },
        ),
      ),
    );

    await act(() => client.invalidateQueries({ queryKey: ["catalog"] }));
    expect(client.getQueryState(["catalog"])?.status).toBe("error");

    // The observers are told of the failure one tick later.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(screen.queryByText("The catalog could not be loaded.")).toBeNull();
    expect(category("Bakery")).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Bread")).toBeVisible();
  });

  it("PRD-1.2: a tap on a product opens Edit product, and saving shows the change in its row", async () => {
    serveWritable();
    await renderApp();
    openMilk();

    fireEvent.click(screen.getByRole("button", { name: "Milk, l" }));
    expect(
      await screen.findByRole("heading", { name: "Edit product" }),
    ).toBeVisible();
    await userEvent.type(
      screen.getByLabelText("Price per unit (optional)"),
      "1.29",
    );
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(
      await screen.findByRole("button", { name: "Milk, €1.29 / l" }),
    ).toBeVisible();
    expect(screen.queryByRole("heading", { name: "Edit product" })).toBeNull();
  });

  it("PRD-1.1, PRD-1.7: Add product opens the saved product's categories and the next one starts with that category, also after Cancel", async () => {
    serveWritable();
    await renderApp();
    fireEvent.click(screen.getByRole("button", { name: "Add product" }));
    expect(
      await screen.findByRole("heading", { name: "Add product" }),
    ).toBeVisible();
    expect(categoryField()).toHaveTextContent("No category");

    await userEvent.type(screen.getByLabelText("Name"), "Oat drink");
    await pickCheese();
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    const row = await screen.findByRole("button", { name: "Oat drink" });
    expect(row).toBeVisible();
    expect(row.closest("li")).toHaveClass("bg-accent");
    expect(category("Cheese")).toHaveAttribute("aria-expanded", "true");
    expect(category("Dairy & eggs")).toHaveAttribute("aria-expanded", "true");

    fireEvent.click(screen.getByRole("button", { name: "Add product" }));
    await screen.findByRole("heading", { name: "Add product" });
    expect(categoryField()).toHaveTextContent("Cheese");
    await userEvent.click(categoryField());
    await userEvent.click(screen.getByRole("radio", { name: "Dairy & eggs" }));
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.click(screen.getByRole("button", { name: "Add product" }));
    await screen.findByRole("heading", { name: "Add product" });
    expect(categoryField()).toHaveTextContent("Cheese");
  });

  it("PRD-1.7: the category is forgotten when the page is left", async () => {
    serveWritable();
    const { router } = await renderApp();
    fireEvent.click(screen.getByRole("button", { name: "Add product" }));
    await userEvent.type(await screen.findByLabelText("Name"), "Oat drink");
    await pickCheese();
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("button", { name: "Oat drink" });

    await act(async () => {
      await router.navigate("/");
    });
    await act(async () => {
      await router.navigate("/catalog");
    });
    fireEvent.click(await screen.findByRole("button", { name: "Add product" }));

    await screen.findByRole("heading", { name: "Add product" });
    expect(categoryField()).toHaveTextContent("No category");
  });

  it('PRD-1.1: Add "birthday" after an empty search fills the name', async () => {
    serveCatalog();
    await renderApp();

    await userEvent.type(
      screen.getByRole("searchbox", { name: "Search the catalog" }),
      "birthday",
    );
    fireEvent.click(screen.getByRole("button", { name: 'Add "birthday"' }));

    expect(await screen.findByLabelText("Name")).toHaveValue("birthday");
  });

  it("PRD-1.3: removing shows a toast, and Undo puts back the same ID", async () => {
    const { created } = serveWritable();
    await renderApp();
    openMilk();
    fireEvent.click(screen.getByRole("button", { name: "Milk, l" }));

    fireEvent.click(
      await screen.findByRole("button", { name: "Remove product" }),
    );

    // The toast is also read out in a live copy.
    expect(
      (await screen.findAllByText("Milk was removed from the catalog."))[0],
    ).toBeVisible();
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Milk, l" })).toBeNull();
    });
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));

    await waitFor(() => {
      expect(created).toHaveLength(1);
    });
    expect(created[0]).toEqual(smallCatalog.products[2]);
    expect(
      await screen.findByRole("button", { name: "Milk, l" }),
    ).toBeVisible();
  });

  it("PRD-1.3: Undo shows the server's message when the name was taken meanwhile", async () => {
    serveWritable();
    server.use(
      http.post("/api/catalog/products", () =>
        HttpResponse.json(
          {
            error: {
              code: "name_taken",
              message: "Milk is already in the catalog.",
            },
          },
          { status: 409 },
        ),
      ),
    );
    await renderApp();
    openMilk();
    fireEvent.click(screen.getByRole("button", { name: "Milk, l" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "Remove product" }),
    );
    fireEvent.click(await screen.findByRole("button", { name: "Undo" }));

    expect(
      (await screen.findAllByText("Milk is already in the catalog."))[0],
    ).toBeVisible();
  });

  it("PRD-1.1: on a desktop the header's Add product opens the form, and is missing while the catalog loads and after a failed load", async () => {
    stubMatchMedia({ [desktopQuery]: true });
    let release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.get("/api/catalog", async () => {
        await gate;
        return HttpResponse.json(smallCatalog);
      }),
    );
    await renderApp("/catalog", true);
    await screen.findAllByTestId("skeleton-card");
    expect(screen.queryByRole("button", { name: "Add product" })).toBeNull();

    release();
    fireEvent.click(await screen.findByRole("button", { name: "Add product" }));
    expect(
      await screen.findByRole("heading", { name: "Add product" }),
    ).toBeVisible();
  });

  it("PRD-1.1: the header's Add product is missing after a failed load", async () => {
    stubMatchMedia({ [desktopQuery]: true });
    server.use(
      http.get("/api/catalog", () =>
        HttpResponse.json(
          { error: { code: "internal_error", message: "Broke." } },
          { status: 500 },
        ),
      ),
    );
    await renderApp();

    expect(
      await screen.findByText("The catalog could not be loaded."),
    ).toBeVisible();
    expect(screen.queryByRole("button", { name: "Add product" })).toBeNull();
  });

  it("PRD-1.2, PRD-1.3: the focus goes back to the row after Cancel and Save (also when the row moved to another category), and to the page after Remove product", async () => {
    serveWritable();
    await renderApp();
    openMilk();

    fireEvent.click(screen.getByRole("button", { name: "Milk, l" }));
    await userEvent.click(
      await screen.findByRole("button", { name: "Cancel" }),
    );
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Milk, l" })).toHaveFocus();
    });

    const before = screen.getByRole("button", { name: "Milk, l" });
    fireEvent.click(before);
    await pickCheese();
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Milk, l" })).toHaveFocus();
    });
    expect(before.isConnected).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Milk, l" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "Remove product" }),
    );
    await waitFor(() => {
      expect(screen.getByRole("main")).toHaveFocus();
    });
  });

  it('PRD-1.1: Add "birthday" gives the focus back to its button after Cancel and to the saved product\'s row after Save', async () => {
    serveWritable();
    await renderApp();
    await userEvent.type(
      screen.getByRole("searchbox", { name: "Search the catalog" }),
      "birthday",
    );

    fireEvent.click(screen.getByRole("button", { name: 'Add "birthday"' }));
    await userEvent.click(
      await screen.findByRole("button", { name: "Cancel" }),
    );
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: 'Add "birthday"' }),
      ).toHaveFocus();
    });

    fireEvent.click(screen.getByRole("button", { name: 'Add "birthday"' }));
    await userEvent.click(await screen.findByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "birthday" })).toHaveFocus();
    });
  });

  it("PRD-1.3: Undo pressed while the delete is on its way sends the create after the delete is answered", async () => {
    const { created } = serveWritable();
    let answer = () => {};
    const gate = new Promise<void>((resolve) => {
      answer = resolve;
    });
    server.use(
      http.delete("/api/catalog/products/:id", async () => {
        await gate;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    await renderApp();
    openMilk();
    fireEvent.click(screen.getByRole("button", { name: "Milk, l" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "Remove product" }),
    );
    fireEvent.click(await screen.findByRole("button", { name: "Undo" }));

    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(created).toHaveLength(0);

    answer();
    await waitFor(() => {
      expect(created).toHaveLength(1);
    });
  });

  it("PRD-1.1: a product saved while a search hides it clears the search", async () => {
    serveWritable();
    await renderApp();
    const search = screen.getByRole("searchbox", {
      name: "Search the catalog",
    });
    await userEvent.type(search, "milk");

    fireEvent.click(screen.getByRole("button", { name: "Add product" }));
    await userEvent.type(await screen.findByLabelText("Name"), "Oat drink");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(
      await screen.findByRole("button", { name: "Oat drink" }),
    ).toBeVisible();
    expect(search).toHaveValue("");
  });

  it("PRD-1.1: a product saved while a search shows it keeps the search and is visible there, in a category or without one, when it was closed", async () => {
    serveWritable();
    await renderApp();
    const search = screen.getByRole("searchbox", {
      name: "Search the catalog",
    });
    await userEvent.type(search, "milk");
    fireEvent.click(category("Milk"));
    expect(screen.queryByRole("button", { name: "Milk, l" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Add product" }));
    await userEvent.type(await screen.findByLabelText("Name"), "Milk shake");
    await userEvent.click(categoryField());
    await userEvent.click(
      screen.getByRole("button", { name: "Dairy & eggs, subcategories" }),
    );
    await userEvent.click(screen.getByRole("radio", { name: "Milk" }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(
      await screen.findByRole("button", { name: "Milk shake" }),
    ).toBeVisible();
    expect(search).toHaveValue("milk");

    fireEvent.click(screen.getByRole("button", { name: "Add product" }));
    await userEvent.type(await screen.findByLabelText("Name"), "Milk jam");
    await userEvent.click(categoryField());
    await userEvent.click(screen.getByRole("radio", { name: "No category" }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(
      await screen.findByRole("button", { name: "Milk jam" }),
    ).toBeVisible();
    expect(search).toHaveValue("milk");
  });

  it('ITM-6.1 (#415): the focus goes back with the ring only when the form was opened from the keyboard, from a row, from Add product or from Add "birthday", after Cancel and after Save', async () => {
    serveWritable();
    await renderApp();
    openMilk();
    const focused: { el: HTMLElement; ring: unknown }[] = [];
    // eslint-disable-next-line @typescript-eslint/unbound-method -- called with its element below
    const real = HTMLElement.prototype.focus;
    vi.spyOn(HTMLElement.prototype, "focus").mockImplementation(function (
      this: HTMLElement,
      options?: FocusOptions & { focusVisible?: boolean },
    ) {
      focused.push({ el: this, ring: options?.focusVisible });
      real.call(this, options);
    });
    // What the last focus() on the element was asked to show.
    const ringOf = (el: HTMLElement) =>
      focused.findLast((call) => call.el === el)?.ring;
    try {
      const milk = () => screen.getByRole("button", { name: /^Milk, (l|€)/ });

      await userEvent.click(milk());
      await userEvent.click(
        await screen.findByRole("button", { name: "Cancel" }),
      );
      await waitFor(() => {
        expect(ringOf(milk())).toBe(false);
      });

      milk().focus();
      await userEvent.keyboard("{Enter}");
      await userEvent.click(
        await screen.findByRole("button", { name: "Cancel" }),
      );
      await waitFor(() => {
        expect(ringOf(milk())).toBe(true);
      });

      await userEvent.click(milk());
      await userEvent.type(
        await screen.findByLabelText("Price per unit (optional)"),
        "2",
      );
      await userEvent.click(screen.getByRole("button", { name: "Save" }));
      await waitFor(() => {
        expect(ringOf(milk())).toBe(false);
      });

      milk().focus();
      await userEvent.keyboard("{Enter}");
      const price = await screen.findByLabelText("Price per unit (optional)");
      await userEvent.clear(price);
      await userEvent.type(price, "3");
      await userEvent.click(screen.getByRole("button", { name: "Save" }));
      await waitFor(() => {
        expect(ringOf(milk())).toBe(true);
      });

      const add = screen.getByRole("button", { name: "Add product" });
      await userEvent.click(add);
      await userEvent.click(
        await screen.findByRole("button", { name: "Cancel" }),
      );
      await waitFor(() => {
        expect(ringOf(add)).toBe(false);
      });
      add.focus();
      await userEvent.keyboard("{Enter}");
      await userEvent.click(
        await screen.findByRole("button", { name: "Cancel" }),
      );
      await waitFor(() => {
        expect(ringOf(add)).toBe(true);
      });

      const search = screen.getByRole("searchbox", {
        name: "Search the catalog",
      });
      await userEvent.clear(search);
      await userEvent.type(search, "birthday");
      const named = () =>
        screen.getByRole("button", { name: 'Add "birthday"' });
      await userEvent.click(named());
      await userEvent.click(
        await screen.findByRole("button", { name: "Cancel" }),
      );
      await waitFor(() => {
        expect(ringOf(named())).toBe(false);
      });
      named().focus();
      await userEvent.keyboard("{Enter}");
      await userEvent.click(
        await screen.findByRole("button", { name: "Cancel" }),
      );
      await waitFor(() => {
        expect(ringOf(named())).toBe(true);
      });
    } finally {
      vi.restoreAllMocks();
    }
  });
});

describe("CatalogPage, category mode", () => {
  const enter = () => {
    fireEvent.click(screen.getByRole("button", { name: "Edit categories" }));
  };

  afterEach(() => {
    onlineManager.setOnline(true);
  });

  it("CAT-1: entering hides the search, the counts, the products and No category", async () => {
    serveCatalog({
      ...smallCatalog,
      products: [
        ...smallCatalog.products,
        {
          id: "q1",
          name: "Candles",
          categoryId: null,
          unitId: null,
          price: null,
        },
      ],
    });
    await renderApp();
    fireEvent.click(await screen.findByRole("button", { name: /^Bakery/ }));
    expect(screen.getByText("Bread")).toBeVisible();

    enter();

    expect(screen.getByText("Editing categories")).toBeVisible();
    expect(screen.getByRole("button", { name: "Done" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Add category" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Expand all" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Collapse all" })).toBeVisible();
    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
    // The only status left is the drag announcements' live region.
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    expect(screen.queryByText("Bread")).not.toBeInTheDocument();
    expect(screen.queryByText(/No category/)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Add product" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Edit categories" }),
    ).not.toBeInTheDocument();

    // Subcategories show, with the count of the whole subtree.
    fireEvent.click(category("Dairy & eggs"));
    expect(category("Milk")).toBeVisible();
    // Cheese has no subcategories: a row with nothing to open.
    expect(
      screen.getByRole("group", { name: "Cheese, 2 products" }),
    ).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Expand all" }));
    expect(category("Milk")).toHaveAttribute("aria-expanded", "true");
    expect(screen.queryByText("Oat milk")).not.toBeInTheDocument();
  });

  it("CAT-1: Done brings back the open categories and the search", async () => {
    serveCatalog();
    await renderApp();
    fireEvent.click(await screen.findByRole("button", { name: /^Bakery/ }));
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "bread" },
    });
    enter();
    fireEvent.click(screen.getByRole("button", { name: "Expand all" }));

    fireEvent.click(screen.getByRole("button", { name: "Done" }));

    expect(screen.getByRole("searchbox")).toHaveValue("bread");
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "" } });
    expect(category("Bakery")).toHaveAttribute("aria-expanded", "true");
    expect(category("Dairy & eggs")).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText("Bread")).toBeVisible();
  });

  it("CAT-1: Back from the mode restores the search and the open categories", async () => {
    serveCatalog();
    const { router } = await renderApp();
    fireEvent.click(await screen.findByRole("button", { name: /^Bakery/ }));
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "bread" },
    });
    enter();
    fireEvent.click(screen.getByRole("button", { name: "Expand all" }));

    await act(() => router.navigate("/design"));
    await act(() => router.navigate(-1));

    expect(await screen.findByRole("searchbox")).toHaveValue("bread");
    expect(screen.queryByText("Editing categories")).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "" } });
    expect(category("Bakery")).toHaveAttribute("aria-expanded", "true");
    expect(category("Dairy & eggs")).toHaveAttribute("aria-expanded", "false");
  });

  it("CAT-1: Edit categories is disabled offline, and going offline keeps the mode", async () => {
    serveCatalog();
    await renderApp();
    onlineManager.setOnline(false);
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Edit categories" }),
      ).toBeDisabled();
    });
    onlineManager.setOnline(true);
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Edit categories" }),
      ).toBeEnabled();
    });
    enter();

    onlineManager.setOnline(false);

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Add category" }),
      ).toBeDisabled();
    });
    expect(screen.getByText("Editing categories")).toBeVisible();
    expect(screen.getByRole("button", { name: "Done" })).toBeEnabled();
  });

  it("CAT-1: with no categories the mode shows the empty state", async () => {
    serveCatalog({ ...smallCatalog, categories: [], products: [] });
    await renderApp();
    enter();

    expect(screen.getByText("No categories yet")).toBeVisible();
    expect(
      screen.getByText(
        "Create categories in the order you walk through your store, and your lists will follow it.",
      ),
    ).toBeVisible();
    expect(screen.getByRole("button", { name: "Add category" })).toBeVisible();
  });

  it("CAT-1: the title row says Editing categories, has no menu button and holds Done", async () => {
    serveCatalog();
    await renderApp();
    expect(
      screen.getByRole("button", { name: "Open menu" }),
    ).toBeInTheDocument();
    enter();

    expect(
      screen.getByRole("heading", { level: 1, name: "Editing categories" }),
    ).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "Open menu" }),
    ).not.toBeInTheDocument();
    const row = screen.getByRole("banner");
    expect(within(row).getByRole("button", { name: "Done" })).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(
      screen.getByRole("heading", { level: 1, name: "Catalog" }),
    ).toBeVisible();
    expect(screen.getByRole("button", { name: "Open menu" })).toBeVisible();
  });

  it("CAT-1: on a desktop Edit categories sits beside Add product, and Add category beside Done", async () => {
    stubMatchMedia({ [desktopQuery]: true });
    serveCatalog();
    await renderApp();
    expect(
      await screen.findByRole("button", { name: "Add product" }),
    ).toBeVisible();
    enter();

    expect(
      screen.getByRole("heading", { level: 1, name: "Editing categories" }),
    ).toBeVisible();
    expect(screen.getByRole("button", { name: "Add category" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Done" })).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "Add product" }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.getByRole("button", { name: "Add product" })).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Edit categories" }),
    ).toBeVisible();
  });

  it("CAT-1: the focus goes to Done on entering and back to Edit categories on leaving", async () => {
    serveCatalog();
    await renderApp();
    enter();
    expect(screen.getByRole("button", { name: "Done" })).toHaveFocus();

    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(
      screen.getByRole("button", { name: "Edit categories" }),
    ).toHaveFocus();
  });

  it("CAT-1: a long category name wraps in the mode", async () => {
    serveCatalog({
      ...smallCatalog,
      categories: [{ id: "c1", parentId: null, position: 0, name: longName }],
      products: [],
    });
    await renderApp();
    enter();

    const name = screen.getByText(longName);
    expect(name).toHaveClass("wrap-break-word");
    expect(name).toHaveClass("min-w-0");
  });
});

describe("CatalogPage, category menu and form", () => {
  const enter = () => {
    fireEvent.click(screen.getByRole("button", { name: "Edit categories" }));
  };
  const actions = (name: string) =>
    screen.getByRole("button", { name: `${name} actions` });
  const item = (name: string) => screen.findByRole("menuitem", { name });

  afterEach(() => {
    onlineManager.setOnline(true);
  });

  // A catalog that keeps the writes of categories, as the real API would.
  function serveCategories() {
    const categories: Record<string, unknown>[] = [...smallCatalog.categories];
    const orders: unknown[] = [];
    server.use(
      http.get("/api/catalog", () =>
        HttpResponse.json({ ...smallCatalog, categories }),
      ),
      http.post("/api/catalog/categories", async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>;
        const made = { ...body, position: 9 };
        categories.push(made);
        return HttpResponse.json(made, { status: 201 });
      }),
      http.put("/api/catalog/categories/order", async ({ request }) => {
        const body = (await request.json()) as {
          ids: string[];
        };
        orders.push(body);
        body.ids.forEach((id, position) => {
          const one = categories.find((c) => c.id === id);
          if (one) one.position = position;
        });
        return new HttpResponse(null, { status: 204 });
      }),
    );
    server.use(
      http.get("/api/catalog/categories/:id/usage", () =>
        HttpResponse.json({ items: 0 }),
      ),
      http.delete("/api/catalog/categories/:id", ({ params }) => {
        const gone = new Set([String(params["id"])]);
        for (const one of categories)
          if (gone.has(String(one["parentId"]))) gone.add(String(one["id"]));
        for (const id of gone) {
          const at = categories.findIndex((one) => one.id === id);
          if (at >= 0) categories.splice(at, 1);
        }
        return new HttpResponse(null, { status: 204 });
      }),
    );
    return { orders };
  }

  it("CAT-2.3: ⋮ offers Edit, Add subcategory, Move up and Move down, the first row without Move up and the last without Move down", async () => {
    serveCatalog();
    await renderApp();
    enter();
    fireEvent.click(category("Dairy & eggs"));

    await userEvent.click(actions("Dairy & eggs"));
    expect(
      (await screen.findAllByRole("menuitem")).map((one) => one.textContent),
    ).toEqual([
      // Some end with the letter that chooses them.
      "EditR",
      "Add subcategory",
      "Move up",
      "Move down",
      "DeleteD",
    ]);
    expect(await item("Move up")).toHaveAttribute("aria-disabled", "true");
    expect(await item("Move down")).not.toHaveAttribute(
      "aria-disabled",
      "true",
    );
    await userEvent.keyboard("{Escape}");

    await userEvent.click(actions("Empty shelf"));
    expect(await item("Move up")).not.toHaveAttribute("aria-disabled", "true");
    expect(await item("Move down")).toHaveAttribute("aria-disabled", "true");
    await userEvent.keyboard("{Escape}");

    // Milk and Cheese share Dairy & eggs.
    await userEvent.click(actions("Milk"));
    expect(await item("Move up")).toHaveAttribute("aria-disabled", "true");
    await userEvent.keyboard("{Escape}");
    await userEvent.click(actions("Cheese"));
    expect(await item("Move down")).toHaveAttribute("aria-disabled", "true");
  });

  it("CAT-2.3: Move up and Move down send the level's new order and leave the focus on ⋮", async () => {
    const { orders } = serveCategories();
    await renderApp();
    enter();
    fireEvent.click(category("Dairy & eggs"));

    await userEvent.click(actions("Cheese"));
    await userEvent.click(await item("Move up"));

    await waitFor(() => {
      expect(orders).toEqual([{ parentId: "c1", ids: ["c4", "c2"] }]);
    });
    await waitFor(() => {
      expect(actions("Cheese")).toHaveFocus();
    });
    const rows = screen
      .getAllByRole("button", { name: / actions$/ })
      .map((one) => one.getAttribute("aria-label"));
    expect(rows.slice(0, 3)).toEqual([
      "Dairy & eggs actions",
      "Cheese actions",
      "Milk actions",
    ]);

    await userEvent.click(actions("Dairy & eggs"));
    await userEvent.click(await item("Move down"));
    await waitFor(() => {
      expect(orders[1]).toEqual({ parentId: null, ids: ["c5", "c1", "c6"] });
    });
    expect(actions("Dairy & eggs")).toHaveFocus();
  });

  it("CAT-3.1: confirming removes the subtree from the tree", async () => {
    serveCategories();
    await renderApp();
    enter();
    fireEvent.click(category("Dairy & eggs"));
    await userEvent.click(actions("Dairy & eggs"));
    await userEvent.click(await item("Delete"));
    await userEvent.click(
      await screen.findByRole("button", { name: "Delete" }),
    );

    await waitFor(() => {
      expect(
        screen.queryByRole("button", { name: "Dairy & eggs actions" }),
      ).not.toBeInTheDocument();
    });
    expect(screen.queryByText("Milk")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Bakery actions" }),
    ).toBeInTheDocument();
  });

  it("CAT-3.1: a refused delete keeps the category on the page and the dialog open", async () => {
    serveCategories();
    server.use(
      http.delete(
        "/api/catalog/categories/:id",
        () => new HttpResponse(null, { status: 500 }),
      ),
    );
    await renderApp();
    enter();
    fireEvent.click(category("Dairy & eggs"));
    await userEvent.click(actions("Dairy & eggs"));
    await userEvent.click(await item("Delete"));
    await userEvent.click(
      await screen.findByRole("button", { name: "Delete" }),
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Delete" })).toBeEnabled();
    });
    expect(
      screen.getByRole("heading", { name: 'Delete category "Dairy & eggs"?' }),
    ).toBeInTheDocument();
    expect(
      document.querySelector('[data-category-id="c1"]'),
    ).toBeInTheDocument();
    expect(screen.getByText("Milk", { selector: "span" })).toBeInTheDocument();
  });

  it("CAT-3.1: Delete category in the form closes the form, opens the dialog, and confirming removes the subtree", async () => {
    serveCategories();
    await renderApp();
    enter();
    fireEvent.click(category("Dairy & eggs"));
    await userEvent.click(actions("Dairy & eggs"));
    await userEvent.click(await item("Edit"));
    await userEvent.click(
      await screen.findByRole("button", { name: "Delete category" }),
    );

    expect(
      await screen.findByRole("heading", {
        name: 'Delete category "Dairy & eggs"?',
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Edit category" }),
    ).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));

    await waitFor(() => {
      expect(
        screen.queryByRole("button", { name: "Dairy & eggs actions" }),
      ).not.toBeInTheDocument();
    });
  });

  it("CAT-2.3: the menu is disabled offline", async () => {
    serveCatalog();
    await renderApp();
    enter();
    onlineManager.setOnline(false);

    await userEvent.click(actions("Bakery"));

    for (const name of ["Edit", "Add subcategory", "Move up", "Move down"])
      expect(await item(name)).toHaveAttribute("aria-disabled", "true");
  });

  it("CAT-1.1: Add category opens the form with no parent, Add subcategory with the category as Parent, and Edit with the category's own values", async () => {
    serveCatalog();
    await renderApp();
    enter();

    fireEvent.click(screen.getByRole("button", { name: "Add category" }));
    expect(
      await screen.findByRole("heading", { name: "Add category" }),
    ).toBeVisible();
    expect(screen.getByRole("button", { name: /^Parent/ })).toHaveTextContent(
      "Top level",
    );
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => {
      expect(
        screen.queryByRole("heading", { name: "Add category" }),
      ).not.toBeInTheDocument();
    });
    // The focus goes back to the button that opened the form.
    expect(screen.getByRole("button", { name: "Add category" })).toHaveFocus();

    await userEvent.click(actions("Bakery"));
    await userEvent.click(await item("Add subcategory"));
    expect(await screen.findByLabelText("Name")).toHaveValue("");
    expect(screen.getByRole("button", { name: /^Parent/ })).toHaveTextContent(
      "Bakery",
    );
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => {
      expect(screen.queryByLabelText("Name")).not.toBeInTheDocument();
    });
    expect(actions("Bakery")).toHaveFocus();

    await userEvent.click(actions("Bakery"));
    await userEvent.click(await item("Edit"));
    expect(
      await screen.findByRole("heading", { name: "Edit category" }),
    ).toBeVisible();
    expect(screen.getByLabelText("Name")).toHaveValue("Bakery");
    expect(screen.getByRole("button", { name: /^Parent/ })).toHaveTextContent(
      "Top level",
    );
  });

  it("CAT-1.1: after saving, the parent is open and the new row shaded", async () => {
    serveCategories();
    await renderApp();
    enter();
    expect(screen.queryByText("Rolls")).not.toBeInTheDocument();

    await userEvent.click(actions("Bakery"));
    await userEvent.click(await item("Add subcategory"));
    await userEvent.type(await screen.findByLabelText("Name"), "Rolls");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    const row = await screen.findByRole("group", { name: "Rolls, 0 products" });
    expect(row.closest("[data-category-id]")).toHaveClass("bg-accent");
    expect(category("Bakery")).toHaveAttribute("aria-expanded", "true");
    expect(screen.queryByLabelText("Name")).not.toBeInTheDocument();
  });

  it("CAT-1: leaving the mode offline puts the focus on the page's heading", async () => {
    serveCatalog();
    await renderApp();
    enter();
    onlineManager.setOnline(false);

    fireEvent.click(screen.getByRole("button", { name: "Done" }));

    expect(
      screen.getByRole("button", { name: "Edit categories" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("heading", { level: 1, name: "Catalog" }),
    ).toHaveFocus();
  });
});
