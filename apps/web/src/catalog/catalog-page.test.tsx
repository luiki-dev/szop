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
//   - APP-1.10: Back restores the search and the open categories, also after
//     a refetch of the catalog, and a new entry starts empty

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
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
import { describe, expect, it } from "vitest";
import { createRoutes } from "../routes.tsx";
import { stubMatchMedia } from "../test/match-media.ts";
import { smallCatalog, longName } from "../test/catalog.ts";
import { server } from "../test/server.ts";
import { desktopQuery } from "../shell/use-media-query.ts";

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
});
