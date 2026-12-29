// What is tested: sorting and comparing names (names.ts).
//
// Cases:
// - compareNames:
//   - ORD-2.2, ORD-2.3: sorts by Polish rules
//   - keeps case variants next to each other
//   - sorts numbers by value
// - sameNameKey:
//   - ACC-4.3: ignores outer spaces, case and Unicode form

import { describe, expect, it } from "vitest";
import { compareNames, sameNameKey } from "./names.ts";

describe("compareNames", () => {
  it("ORD-2.2, ORD-2.3: sorts by Polish rules", () => {
    expect(["tofu", "śmietana", "ser"].sort(compareNames)).toEqual([
      "ser",
      "śmietana",
      "tofu",
    ]);
  });

  it("keeps case variants next to each other", () => {
    // The collator's default sensitivity ("variant") puts "milk" and "Milk"
    // next to each other, before "Mint", without calling them equal; that is
    // enough for an order and keeps the sort deterministic.
    const sorted = ["Mint", "Milk", "milk"].sort(compareNames);
    expect(sorted[2]).toBe("Mint");
    expect(sorted.slice(0, 2).sort()).toEqual(["Milk", "milk"]);
  });

  it("sorts numbers by value", () => {
    expect(["Pack 10", "Pack 2"].sort(compareNames)).toEqual([
      "Pack 2",
      "Pack 10",
    ]);
  });
});

describe("sameNameKey", () => {
  it("ACC-4.3: ignores outer spaces, case and Unicode form", () => {
    const nfd = " Café ";
    expect(sameNameKey(nfd)).toBe(sameNameKey("CAFÉ"));
    expect(sameNameKey(nfd)).toBe("café");
  });
});
