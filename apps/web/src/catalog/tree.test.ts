// What is tested: building the catalog tree (tree.ts).
//
// Cases:
// - buildCatalogTree:
//   - PRD-2.5: sorts products by name and lists them before subcategories
//   - carries the depth of each node
//   - counts the products of the whole subtree
//   - gives a category with nothing in it zero products and no children
//   - PRD-1.6: ends with a "No category" group for products with none or an
//     unknown one, and has none when every product has a category
//   - PRD-1.6: finds the "No category" group by the search
// - priceLabel: price and unit, price alone, unit alone, nothing
// - allCategoryIds:
//   - lists every category at every level

import { describe, expect, it } from "vitest";
import { smallCatalog } from "../test/catalog.ts";
import { searchTree } from "./search.ts";
import { allCategoryIds, buildCatalogTree, priceLabel } from "./tree.ts";

describe("buildCatalogTree", () => {
  const nodes = buildCatalogTree(smallCatalog);
  const [dairy, bakery, empty] = nodes;

  it("PRD-2.5: sorts products by name and lists them before subcategories", () => {
    expect(nodes.map((node) => node.category.name)).toEqual([
      "Dairy & eggs",
      "Bakery",
      "Empty shelf",
    ]);
    // "Crème fraîche" sorts before "Eggs" under the Polish collator.
    expect(dairy?.products.map((p) => p.name)).toEqual([
      "Crème fraîche",
      "Eggs",
    ]);
    expect(dairy?.children.map((child) => child.category.name)).toEqual([
      "Milk",
      "Cheese",
    ]);
    expect(dairy?.children[0]?.products.map((p) => p.name)).toEqual([
      "Lactose-free milk",
      "Milk",
    ]);
    expect(bakery?.products.map((p) => p.name)[0]).toBe("Bread");
  });

  it("carries the depth of each node", () => {
    const plantBased = dairy?.children[0]?.children[0];
    expect(plantBased?.category.name).toBe("Plant-based");
    expect([
      dairy?.depth,
      dairy?.children[0]?.depth,
      plantBased?.depth,
    ]).toEqual([0, 1, 2]);
  });

  it("counts the products of the whole subtree", () => {
    expect(dairy?.productCount).toBe(7);
    expect(dairy?.children[0]?.productCount).toBe(3);
    expect(bakery?.productCount).toBe(3);
  });

  it("gives a category with nothing in it zero products and no children", () => {
    expect(empty?.productCount).toBe(0);
    expect(empty?.products).toEqual([]);
    expect(empty?.children).toEqual([]);
  });
});

describe("allCategoryIds", () => {
  it("lists every category at every level", () => {
    expect(allCategoryIds(buildCatalogTree(smallCatalog))).toEqual(
      new Set(["c1", "c2", "c3", "c4", "c5", "c6"]),
    );
  });
});

describe("the No category group", () => {
  const withLoose = {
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
      {
        id: "q2",
        name: "Batteries",
        categoryId: "gone",
        unitId: null,
        price: null,
      },
    ],
  };

  it("PRD-1.6: ends with the products that have no or an unknown category", () => {
    const nodes = buildCatalogTree(withLoose);
    const last = nodes.at(-1);

    expect(last?.category.id).toBe("none");
    expect(last?.category.name).toBe("No category");
    expect(last?.products.map((p) => p.name)).toEqual(["Batteries", "Candles"]);
    expect(last?.productCount).toBe(2);
    expect(last?.depth).toBe(0);
    expect(nodes.at(-2)?.category.name).toBe("Empty shelf");
  });

  it("PRD-1.6: is missing when every product has a category", () => {
    expect(
      buildCatalogTree(smallCatalog).some((n) => n.category.id === "none"),
    ).toBe(false);
  });

  it("PRD-1.6: is found by the search, by its name and by its products", () => {
    const nodes = buildCatalogTree(withLoose);

    expect(
      searchTree(nodes, "no cat")?.nodes.map((n) => n.node.category.id),
    ).toEqual(["none"]);
    const byProduct = searchTree(nodes, "candle");
    expect(byProduct?.nodes[0]?.node.category.id).toBe("none");
    expect(byProduct?.open.has("none")).toBe(true);
  });
});

describe("priceLabel", () => {
  const units = new Map([["u2", "l"]]);
  const base = { id: "p", name: "Milk", categoryId: null };

  it("writes the price and the unit, either, or nothing", () => {
    expect(
      priceLabel({ ...base, unitId: "u2", price: 129 }, units, "EUR"),
    ).toBe("€1.29 / l");
    expect(
      priceLabel({ ...base, unitId: null, price: 129 }, units, "EUR"),
    ).toBe("€1.29");
    expect(
      priceLabel({ ...base, unitId: "u2", price: null }, units, "EUR"),
    ).toBe("l");
    expect(
      priceLabel({ ...base, unitId: null, price: null }, units, "EUR"),
    ).toBe("");
  });

  it("ITM-1.3: writes the price in the workspace's currency", () => {
    expect(
      priceLabel({ ...base, unitId: "u2", price: 129 }, units, "PLN"),
    ).toBe("1.29\u00a0zł / l");
  });
});
