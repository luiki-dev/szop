// What is tested: which icon a category shows, and the one it would show
// without its own.
//
// Cases:
// - iconsOf:
//   - CAT-5.1: a chosen icon goes before the starting one
//   - CAT-5.1: a starting category shows its starting icon, whatever its
//     parent and its name
//   - CAT-5.1: without either it takes the parent's, over two levels, and
//     follows when the parent's changes
//   - CAT-5.1: with nothing above it shows the neutral one
// - defaultIconOf:
//   - CAT-5.2: leaves the category's own icon out
//   - CAT-5.2: answers for a category not saved yet, by its chosen parent

import { describe, expect, it } from "vitest";
import type { CatalogCategory } from "@szop/shared";
import { defaultIconOf, iconsOf } from "./category-icon.ts";

const category = (
  id: string,
  parentId: string | null,
  rest: Partial<CatalogCategory> = {},
): CatalogCategory => ({ id, parentId, position: 0, name: id, ...rest });

describe("iconsOf", () => {
  it("CAT-5.1: a chosen icon goes before the starting one", () => {
    const icons = iconsOf([
      category("a", null, { icon: "fish", startingIcon: "bread" }),
    ]);
    expect(icons.get("a")).toBe("fish");
  });

  it("CAT-5.1: a starting category shows its starting icon, whatever its parent and its name", () => {
    const icons = iconsOf([
      category("a", null, { startingIcon: "bread" }),
      category("b", "a", { startingIcon: "carrot", name: "Renamed" }),
    ]);
    expect(icons.get("b")).toBe("carrot");
  });

  it("CAT-5.1: without either it takes the parent's, over two levels, and follows when the parent's changes", () => {
    const children = [category("b", "a", { icon: null }), category("c", "b")];
    const before = iconsOf([
      category("a", null, { startingIcon: "bread" }),
      ...children,
    ]);
    expect([before.get("b"), before.get("c")]).toEqual(["bread", "bread"]);
    const after = iconsOf([
      category("a", null, { startingIcon: "bread", icon: "dog" }),
      ...children,
    ]);
    expect([after.get("b"), after.get("c")]).toEqual(["dog", "dog"]);
  });

  it("CAT-5.1: with nothing above it shows the neutral one", () => {
    const icons = iconsOf([category("a", null), category("b", "a")]);
    expect([icons.get("a"), icons.get("b")]).toEqual(["label", "label"]);
  });
});

describe("defaultIconOf", () => {
  const categories = [
    category("a", null, { startingIcon: "bread" }),
    category("b", "a", { icon: "fish" }),
  ];

  it("CAT-5.2: leaves the category's own icon out", () => {
    expect(defaultIconOf(categories[1] as CatalogCategory, categories)).toBe(
      "bread",
    );
  });

  it("CAT-5.2: answers for a category not saved yet, by its chosen parent", () => {
    expect(defaultIconOf({ parentId: "b" }, categories)).toBe("fish");
    expect(defaultIconOf({ parentId: null }, categories)).toBe("label");
  });
});
