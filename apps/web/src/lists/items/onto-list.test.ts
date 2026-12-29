// What is tested: taking a product's category, unit and price from my catalog
// to a list's owner's and back (onto-list.ts).
//
// Cases:
// - ontoList:
//   - SHR-5.2: a category is found by its full path
//   - SHR-5.2: or by its name when only one category has it
//   - SHR-5.2: two with the name, or none, give no category
//   - SHR-5.2: a unit is found by a unique name
//   - SHR-5.2: a shared ID is no match
//   - SHR-5.2: on my own list the IDs stay
//   - SHR-5.3: the price goes along in the same currency
//   - SHR-5.3: and not in another, on my own list too
// - intoCatalog:
//   - SHR-5.4: an item's values as my catalog takes them

import type { CatalogResponse, ListWithItems } from "@szop/shared";
import { describe, expect, it } from "vitest";
import { smallCatalog } from "../../test/catalog.ts";
import { intoCatalog, ontoList } from "./onto-list.ts";

const own: CatalogResponse = smallCatalog;
const theirs: NonNullable<ListWithItems["catalog"]> = {
  categories: [
    { id: "t1", parentId: null, position: 0, name: "dairy & eggs" },
    { id: "t2", parentId: "t1", position: 0, name: "Milk" },
    { id: "t3", parentId: null, position: 1, name: "Plant-based" },
    { id: "t4", parentId: null, position: 2, name: "Cheese" },
    { id: "t5", parentId: "t1", position: 1, name: "Fridge" },
    { id: "t6", parentId: "t5", position: 0, name: "Cheese" },
    // The ID of my "Bakery", under another name.
    { id: "c5", parentId: null, position: 3, name: "Sweets" },
  ],
  units: [
    { id: "t-l", name: "L", step: 1000 },
    { id: "u1", name: "box", step: 1000 },
  ],
};
const shared = { catalog: theirs, currency: "EUR" as const };
const product = { categoryId: "c2", unitId: "u2", price: 250 };

describe("ontoList", () => {
  const on = (categoryId: string | null) =>
    ontoList({ ...product, categoryId }, own, shared).categoryId;

  it("SHR-5.2: a category is found by its full path", () => {
    expect(on("c2")).toBe("t2");
  });

  it("SHR-5.2: or by its name when only one category has it", () => {
    expect(on("c3")).toBe("t3");
  });

  it("SHR-5.2: two with the name, or none, give no category", () => {
    const two = {
      ...theirs,
      categories: [
        ...theirs.categories,
        { id: "t7", parentId: "t5", position: 1, name: "Plant-based" },
      ],
    };
    expect(
      ontoList({ ...product, categoryId: "c3" }, own, {
        ...shared,
        catalog: two,
      }).categoryId,
    ).toBeNull();
    expect(on("c6")).toBeNull();
    expect(on(null)).toBeNull();
  });

  it("SHR-5.2: a unit is found by a unique name", () => {
    expect(ontoList(product, own, shared).unitId).toBe("t-l");
    expect(
      ontoList({ ...product, unitId: "u3" }, own, shared).unitId,
    ).toBeNull();
  });

  it("SHR-5.2: a shared ID is no match", () => {
    expect(on("c5")).toBeNull();
    expect(
      ontoList({ ...product, unitId: "u1" }, own, shared).unitId,
    ).toBeNull();
  });

  it("SHR-5.2: on my own list the IDs stay", () => {
    expect(
      ontoList(product, own, { catalog: null, currency: "EUR" as const }),
    ).toStrictEqual(product);
  });

  it("SHR-5.3: the price goes along in the same currency", () => {
    expect(ontoList(product, own, shared).price).toBe(250);
  });

  it("SHR-5.3: and not in another, on my own list too", () => {
    for (const catalog of [theirs, null]) {
      expect(
        ontoList(product, own, { catalog, currency: "PLN" as const }).price,
      ).toBeNull();
    }
  });
});

describe("intoCatalog", () => {
  it("SHR-5.4: an item's values as my catalog takes them", () => {
    const item = { categoryId: "t2", unitId: "t-l", price: 250 };
    expect(intoCatalog(item, own, shared)).toStrictEqual(product);
    expect(
      intoCatalog(item, own, { ...shared, currency: "PLN" as const }),
    ).toStrictEqual({ ...product, price: null });
    const mine = { catalog: null, currency: "EUR" as const };
    expect(intoCatalog(product, own, mine)).toStrictEqual(product);
  });
});
