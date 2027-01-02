// What is tested: the drawing of the catalog's tree, alone.
//
// Cases:
// - CatalogTree:
//   - indents each level by 20 px and styles the top level as cards
//   - keeps a level deeper than the classes reach at the last one
//   - links a button to its list only when it is open and has rows
//   - APP-8.2: a category with nothing in it is no button, has no chevron and
//     no highlight, and stays a stop of the arrows; in the category mode too
//   - shows no unit element for a product without a unit
//   - shows the selected count only on a closed category
//   - CAT-5.3: a category has its icon between the chevron and the name, the
//     inherited one too; products have none; "No category" is greyscale
//   - CAT-5.3: the category mode has the icons too

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { icons } from "../test/icons.ts";
import { smallCatalog } from "../test/catalog.ts";
import { CatalogTree } from "./catalog-tree.tsx";
import { buildCatalogTree, type CatalogNode } from "./tree.ts";

const nodes = buildCatalogTree(smallCatalog);
const unitNames = new Map(smallCatalog.units.map((u) => [u.id, u.name]));
const all = new Set(smallCatalog.categories.map((c) => c.id));

function renderTree(
  open: ReadonlySet<string>,
  list: readonly CatalogNode[] = nodes,
) {
  render(
    <CatalogTree
      nodes={list}
      open={open}
      onToggle={() => {}}
      unitNames={unitNames}
      currency="EUR"
    />,
  );
}

const category = (name: string) =>
  screen.getByRole("button", { name: new RegExp(`^${name}, \\d+ products?$`) });

describe("CatalogTree", () => {
  it("indents each level by 20 px and styles the top level as cards", () => {
    renderTree(all);

    const dairy = category("Dairy & eggs");
    expect(dairy).toHaveClass("pl-4", "min-h-14");
    expect(dairy.closest("[data-row]")).not.toHaveClass("border-t");
    expect(dairy.closest("li")).toHaveClass("overflow-hidden", "bg-card");
    const milk = category("Milk");
    expect(milk).toHaveClass("pl-9", "min-h-13");
    expect(milk.closest("[data-row]")).toHaveClass("bg-muted", "border-t");
    expect(milk).not.toHaveClass("min-h-14");
    expect(milk.closest("li")).not.toHaveClass("overflow-hidden");
    expect(screen.getByText("Eggs").closest("li")).toHaveClass("pl-9");
    expect(screen.getByText("Oat milk").closest("li")).toHaveClass("pl-19");
  });

  it("keeps a level deeper than the classes reach at the last one", () => {
    const deep = { ...nodes[2], depth: 6 } as CatalogNode;
    const bakery = { ...nodes[1], depth: 5 } as CatalogNode;
    renderTree(all, [deep, bakery]);

    expect(screen.getByRole("group", { name: /^Empty shelf/ })).toHaveClass(
      "pl-29",
    );
    expect(screen.getByText("Bread").closest("li")).toHaveClass("pl-29");
  });

  it("links a button to its list only when it is open and has rows", () => {
    renderTree(new Set(["c1", "c6"]));

    expect(category("Dairy & eggs")).toHaveAttribute(
      "aria-controls",
      "category-c1",
    );
    expect(category("Bakery")).not.toHaveAttribute("aria-controls");
    expect(document.getElementById("category-c6")).toBeNull();
  });

  it.each([false, true])(
    "APP-8.2: a category with nothing in it is no button, has no chevron and no highlight, and stays a stop of the arrows (category mode: %s)",
    (categoryMode) => {
      // The category mode's rows ask whether there is a connection.
      render(
        <QueryClientProvider client={new QueryClient()}>
          <CatalogTree
            nodes={nodes}
            open={all}
            onToggle={() => {}}
            unitNames={unitNames}
            currency="EUR"
            categoryMode={categoryMode}
          />
        </QueryClientProvider>,
      );

      const empty = screen.getByRole("group", { name: /^Empty shelf/ });
      expect(
        screen.queryByRole("button", { name: /^Empty shelf,/ }),
      ).toBeNull();
      expect(empty).toHaveAttribute("data-row-main");
      expect(empty).toHaveAttribute("tabindex", "-1");
      expect(empty).not.toHaveClass("pressable");
      expect(empty).toHaveClass("cursor-default");
      expect(empty.querySelector(".lucide-chevron-right")).toBeNull();
      expect(empty.querySelector(".lucide-chevron-down")).toBeNull();
    },
  );

  it("shows no unit element for a product without a unit", () => {
    renderTree(new Set(["c5"]));

    expect(screen.getByText("Bread").closest("li")?.children).toHaveLength(2);
    expect(screen.getByText("Croissant").closest("li")?.children).toHaveLength(
      3,
    );
  });

  it("shows the selected count only on a closed category", () => {
    const selectedIn = (node: CatalogNode) =>
      node.category.id === "c1" || node.category.id === "c5" ? 2 : 0;
    const { rerender } = render(
      <CatalogTree
        nodes={nodes}
        open={new Set(["c1"])}
        onToggle={() => {}}
        unitNames={unitNames}
        currency="EUR"
        selectedIn={selectedIn}
      />,
    );
    expect(
      screen.getByRole("button", { name: /^Dairy & eggs, 7 products$/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: /^Bakery, \d+ products?, 2 selected$/,
      }),
    ).toBeInTheDocument();
    rerender(
      <CatalogTree
        nodes={nodes}
        open={new Set()}
        onToggle={() => {}}
        unitNames={unitNames}
        currency="EUR"
        selectedIn={selectedIn}
      />,
    );
    expect(
      screen.getByRole("button", {
        name: /^Dairy & eggs, 7 products, 2 selected$/,
      }),
    ).toBeInTheDocument();
  });
});

describe("CatalogTree, the icons", () => {
  const withIcons = buildCatalogTree({
    ...smallCatalog,
    categories: smallCatalog.categories.map((one) =>
      one.id === "c1" ? { ...one, startingIcon: "egg" as const } : one,
    ),
    products: [
      ...smallCatalog.products,
      { id: "p0", name: "Odd", categoryId: null, unitId: null, price: null },
    ],
  });

  it('CAT-5.3: a category has its icon between the chevron and the name, the inherited one too; products have none; "No category" is greyscale', () => {
    renderTree(new Set([...all, "none"]), withIcons);

    const milk = category("Milk");
    expect(icons(category("Dairy & eggs"))).toEqual(["egg"]);
    expect(icons(milk)).toEqual(["egg"]);
    expect(milk.children[0]?.tagName).toBe("svg");
    expect(milk.children[1]?.tagName).toBe("IMG");
    expect(milk.children[2]).toHaveTextContent("Milk");
    expect(icons(category("Bakery"))).toEqual(["label"]);
    expect(icons(category("No category"))).toEqual(["label grey"]);
    expect(icons(screen.getByText("Eggs").closest("li"))).toEqual([]);
  });

  it("CAT-5.3: the category mode has the icons too", () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <CatalogTree
          nodes={withIcons.filter((node) => node.category.id !== "none")}
          open={all}
          onToggle={() => {}}
          unitNames={unitNames}
          currency="EUR"
          categoryMode
        />
      </QueryClientProvider>,
    );

    expect(icons(category("Milk"))).toEqual(["egg"]);
    expect(icons(screen.getByRole("group", { name: /^Empty shelf/ }))).toEqual([
      "label",
    ]);
  });
});
