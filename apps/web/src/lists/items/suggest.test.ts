// What is tested: which catalog products the add field suggests (suggest.ts).
// The test products are listed in an order unlike the expected one, and a
// name that starts with the text comes later in the alphabet than one that
// only holds it, so a wrong rule gives a different list.
//
// Cases:
// - suggest:
//   - ITM-2.7: the most listed first, then the never listed ones
//   - ITM-2.7: equal counts above 0 go by the name alone
//   - ITM-2.7: among never listed ones, a name starting with the text first
//   - ITM-2.7: names that compare equal go by ID, whatever the input order
//   - ITM-2.7: finds "Żurek" for "zurek"
//   - ITM-2.7: keeps out the products that do not hold the text
//   - ITM-2.7: gives nothing for a blank text
//   - ITM-2.7: gives at most five, the best ones
//   - does not change the catalog's arrays

import { describe, expect, it } from "vitest";
import type { CatalogProduct, CatalogResponse } from "@szop/shared";
import { suggest } from "./suggest.ts";

const product = (id: string, name: string): CatalogProduct => ({
  id,
  name,
  categoryId: null,
  unitId: null,
  price: null,
});

const catalogOf = (
  products: CatalogProduct[],
  timesListed: Record<string, number> = {},
): CatalogResponse => ({
  categories: [],
  products,
  units: [],
  timesListed,
  currency: "EUR",
});

const names = (found: CatalogProduct[]) => found.map((p) => p.name);

describe("suggest", () => {
  it("ITM-2.7: the most listed first, then the never listed ones", () => {
    const catalog = catalogOf(
      [
        product("1", "Almond milk"),
        product("2", "Minced meat"),
        product("3", "Milk"),
        product("4", "Oat milk"),
      ],
      { "3": 1, "4": 3 },
    );
    expect(names(suggest(catalog, "mi"))).toEqual([
      "Oat milk",
      "Milk",
      "Minced meat",
      "Almond milk",
    ]);
  });

  it("ITM-2.7: equal counts above 0 go by the name alone", () => {
    // "Milk" starts with the text, yet it sorts by its name like the others.
    const catalog = catalogOf(
      [
        product("1", "Rice milk"),
        product("2", "Milk"),
        product("3", "Almond milk"),
      ],
      { "1": 2, "2": 2, "3": 2 },
    );
    expect(names(suggest(catalog, "mi"))).toEqual([
      "Almond milk",
      "Milk",
      "Rice milk",
    ]);
  });

  it("ITM-2.7: among never listed ones, a name starting with the text first", () => {
    const catalog = catalogOf([
      product("1", "Almond milk"),
      product("2", "Zucchini mix"),
      product("3", "Minced meat"),
      product("4", "Mint"),
      product("5", "Banana mix"),
    ]);
    expect(names(suggest(catalog, "mi"))).toEqual([
      "Minced meat",
      "Mint",
      "Almond milk",
      "Banana mix",
      "Zucchini mix",
    ]);
  });

  it("ITM-2.7: names that compare equal go by ID, whatever the input order", () => {
    const a = product("a", "Milk");
    const b = product("b", "Milk");
    expect(suggest(catalogOf([b, a]), "mi")).toEqual([a, b]);
    expect(suggest(catalogOf([a, b]), "mi")).toEqual([a, b]);
    expect(suggest(catalogOf([b, a], { a: 2, b: 2 }), "mi")).toEqual([a, b]);
  });

  it("ITM-2.7: finds Żurek for zurek", () => {
    const catalog = catalogOf([product("1", "Żurek"), product("2", "Milk")]);
    expect(names(suggest(catalog, "zurek"))).toEqual(["Żurek"]);
  });

  it("ITM-2.7: keeps out the products that do not hold the text", () => {
    const catalog = catalogOf([product("1", "Bread")], { "1": 9 });
    expect(suggest(catalog, "mi")).toEqual([]);
  });

  it("ITM-2.7: gives nothing for a blank text", () => {
    const catalog = catalogOf([product("1", "Milk")]);
    expect(suggest(catalog, "")).toEqual([]);
    expect(suggest(catalog, "   ")).toEqual([]);
  });

  it("ITM-2.7: gives at most five, the best ones", () => {
    const catalog = catalogOf(
      [
        product("1", "Mi 6"),
        product("2", "Mi 5"),
        product("3", "Mi 4"),
        product("4", "Mi 3"),
        product("5", "Mi 2"),
        product("6", "Mi 1"),
      ],
      { "1": 6, "6": 1 },
    );
    expect(names(suggest(catalog, "mi"))).toEqual([
      "Mi 6",
      "Mi 1",
      "Mi 2",
      "Mi 3",
      "Mi 4",
    ]);
  });

  it("does not change the catalog's arrays", () => {
    const products = [product("2", "Mint"), product("1", "Milk")];
    const copy = [...products];
    suggest(catalogOf(products), "mi");
    expect(products).toEqual(copy);
  });
});
