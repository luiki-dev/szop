// What is tested: matching one catalog's categories and units with another's
// (matching.ts), with an import's guest and account as the two.
//
// Cases:
// - categoryMatcher:
//   - ACC-4.3: the same full path matches
//   - ACC-4.3: the same path in another case, spaces or Unicode form matches
//   - ACC-4.3: a moved category is found by its unique name
//   - ACC-4.3: the full path wins over a name the account uses twice
//   - ACC-4.3: a name used twice gives none when the path matches neither
//   - ACC-4.3: a name used twice in the account gives none
//   - ACC-4.3: a missing category gives none
//   - ACC-4.3: a renamed default category with the guest's ID gives none
//   - ACC-4.3: a guest category with a broken chain matches by name
//   - ACC-4.3: a cycle in the guest chain matches by name and ends
//   - ACC-4.3: a cycle in the guest chain gives no path, so the name decides
//   - ACC-4.3: a missing parent gives no path, so the name decides
//   - ACC-4.3: a cycle in the account chain does not hang
//   - ACC-4.3: two account categories with the same path give none
//   - ACC-4.3: null stays null, and so does an unknown ID
// - unitMatcher:
//   - ACC-4.6: the same name matches, in any case
//   - ACC-4.6: a renamed unit with the guest's ID gives none
//   - ACC-4.6: a missing unit gives none, and null stays null
//   - ACC-4.6: two units with the name give none

import type { CatalogCategory, CatalogUnit } from "@szop/shared";
import { describe, expect, it } from "vitest";
import { categoryMatcher, unitMatcher } from "./matching.ts";

const cat = (
  id: string,
  name: string,
  parentId: string | null = null,
): CatalogCategory => ({ id, name, parentId, position: 0 });

describe("categoryMatcher", () => {
  const account = [
    cat("a-dairy", "Dairy"),
    cat("a-milk", "Milk", "a-dairy"),
    cat("a-drinks", "Drinks"),
    cat("a-oat", "Oat", "a-drinks"),
  ];

  it("ACC-4.3: the same full path matches", () => {
    const guest = [cat("g-dairy", "Dairy"), cat("g-milk", "Milk", "g-dairy")];
    expect(categoryMatcher(guest, account)("g-milk")).toBe("a-milk");
  });

  it("ACC-4.3: the same path in another case, spaces or Unicode form matches", () => {
    const guest = [cat("g1", " DAIRY"), cat("g2", "milk", "g1")];
    expect(categoryMatcher(guest, account)("g2")).toBe("a-milk");
    const accent = [cat("x", "Café")];
    const nfd = [cat("y", "Café")];
    expect(categoryMatcher(nfd, accent)("y")).toBe("x");
  });

  it("ACC-4.3: a moved category is found by its unique name", () => {
    const guest = [
      cat("g-drinks", "Drinks"),
      cat("g-milk", "Milk", "g-drinks"),
    ];
    expect(categoryMatcher(guest, account)("g-milk")).toBe("a-milk");
  });

  it("ACC-4.3: the full path wins over a name the account uses twice", () => {
    const twice = [...account, cat("a-drinks-milk", "Milk", "a-drinks")];
    const guest = [cat("g-dairy", "Dairy"), cat("g-milk", "Milk", "g-dairy")];
    expect(categoryMatcher(guest, twice)("g-milk")).toBe("a-milk");
  });

  it("ACC-4.3: a name used twice gives none when the path matches neither", () => {
    const twice = [...account, cat("a-drinks-milk", "Milk", "a-drinks")];
    expect(categoryMatcher([cat("g", "Milk")], twice)("g")).toBeNull();
    const guest = [cat("g-x", "Shop"), cat("g-milk", "Milk", "g-x")];
    expect(categoryMatcher(guest, twice)("g-milk")).toBeNull();
  });

  it("ACC-4.3: a name used twice in the account gives none", () => {
    const twice = [...account, cat("a-milk2", "Milk", "a-drinks")];
    const guest = [cat("g-milk", "Milk")];
    expect(categoryMatcher(guest, twice)("g-milk")).toBeNull();
  });

  it("ACC-4.3: a missing category gives none", () => {
    expect(categoryMatcher([cat("g", "Fish")], account)("g")).toBeNull();
  });

  it("ACC-4.3: a renamed default category with the guest's ID gives none", () => {
    const renamed = [cat("same-id", "Sweets")];
    expect(
      categoryMatcher([cat("same-id", "Dairy")], renamed)("same-id"),
    ).toBeNull();
  });

  it("ACC-4.3: a guest category with a broken chain matches by name", () => {
    const guest = [cat("g-milk", "Milk", "missing")];
    expect(categoryMatcher(guest, account)("g-milk")).toBe("a-milk");
  });

  it("ACC-4.3: a cycle in the guest chain matches by name and ends", () => {
    const guest = [cat("g1", "Milk", "g2"), cat("g2", "Dairy", "g1")];
    expect(categoryMatcher(guest, account)("g1")).toBe("a-milk");
    expect(categoryMatcher(guest, account)("g2")).toBe("a-dairy");
  });

  it("ACC-4.3: a cycle in the guest chain gives no path, so the name decides", () => {
    // A path read off the cycle would be Dairy > Milk and find the one Milk
    // under Dairy; the name Milk is used twice, so the answer is none.
    const twice = [...account, cat("a-drinks-milk", "Milk", "a-drinks")];
    const guest = [cat("g1", "Milk", "g2"), cat("g2", "Dairy", "g1")];
    expect(categoryMatcher(guest, twice)("g1")).toBeNull();
  });

  it("ACC-4.3: a missing parent gives no path, so the name decides", () => {
    // A path read off the chain would be Milk alone and find the top-level
    // Milk; the name Milk is used twice, so the answer is none.
    const twice = [...account, cat("a-top-milk", "Milk")];
    const guest = [cat("g-milk", "Milk", "missing")];
    expect(categoryMatcher(guest, twice)("g-milk")).toBeNull();
  });

  it("ACC-4.3: a cycle in the account chain does not hang", () => {
    const loop = [cat("a1", "Milk", "a2"), cat("a2", "Dairy", "a1")];
    expect(categoryMatcher([cat("g", "Milk")], loop)("g")).toBe("a1");
  });

  it("ACC-4.3: two account categories with the same path give none", () => {
    const twice = [cat("a1", "Dairy"), cat("a2", "Dairy")];
    expect(categoryMatcher([cat("g", "Dairy")], twice)("g")).toBeNull();
  });

  it("ACC-4.3: null stays null, and so does an unknown ID", () => {
    const match = categoryMatcher([], account);
    expect(match(null)).toBeNull();
    expect(match("nope")).toBeNull();
  });
});

describe("unitMatcher", () => {
  const unit = (id: string, name: string): CatalogUnit => ({
    id,
    name,
    step: 1000,
  });
  const account = [unit("a-kg", "kg"), unit("a-l", "l")];

  it("ACC-4.6: the same name matches, in any case", () => {
    expect(unitMatcher([unit("g", " KG")], account)("g")).toBe("a-kg");
  });

  it("ACC-4.6: a renamed unit with the guest's ID gives none", () => {
    expect(
      unitMatcher([unit("same", "kg")], [unit("same", "pcs")])("same"),
    ).toBeNull();
  });

  it("ACC-4.6: a missing unit gives none, and null stays null", () => {
    const match = unitMatcher([unit("g", "box")], account);
    expect(match("g")).toBeNull();
    expect(match(null)).toBeNull();
  });

  it("ACC-4.6: two units with the name give none", () => {
    const twice = [unit("a1", "kg"), unit("a2", "KG")];
    expect(unitMatcher([unit("g", "kg")], twice)("g")).toBeNull();
  });
});
