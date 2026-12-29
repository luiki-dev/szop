// What is tested: which list item a typed name duplicates (find-duplicate.ts).
// The test items are listed in an order unlike the expected one, and the IDs
// are time-ordered, so the newest is the highest ID.
//
// Cases:
// - findDuplicate:
//   - ITM-4.1: finds an item by its name without case and outer spaces
//   - ITM-4.1: finds nothing when no name is the same
//   - ITM-4.1: an unchecked item wins over a newer checked one
//   - ITM-4.1: among unchecked items the newest, whatever the array order
//   - ITM-4.1: among checked items the newest by ID, not by checkedAt
//   - ITM-4.1: a name in two Unicode forms is the same
//   - ITM-4.1: a blank name finds nothing

import { describe, expect, it } from "vitest";
import type { ListItem } from "@szop/shared";
import { findDuplicate } from "./find-duplicate.ts";

const item = (
  id: string,
  name: string,
  checkedAt: string | null = null,
): ListItem => ({
  id,
  name,
  quantity: null,
  unitId: null,
  unitLabel: null,
  price: null,
  categoryId: null,
  note: null,
  checkedAt,
  checkedBy: null,
});

describe("findDuplicate", () => {
  it("ITM-4.1: finds an item by its name without case and outer spaces", () => {
    const milk = item("2", "Milk");
    expect(findDuplicate([item("1", "Bread"), milk], "MILK ")).toBe(milk);
  });

  it("ITM-4.1: finds nothing when no name is the same", () => {
    expect(findDuplicate([item("1", "Milk")], "Mil")).toBeUndefined();
  });

  it("ITM-4.1: an unchecked item wins over a newer checked one", () => {
    const old = item("1", "Milk");
    const newer = item("9", "Milk", "2026-12-01T10:00:00.000Z");
    expect(findDuplicate([newer, old], "milk")).toBe(old);
    expect(findDuplicate([old, newer], "milk")).toBe(old);
  });

  it("ITM-4.1: among unchecked items the newest, whatever the array order", () => {
    const first = item("1", "Milk");
    const second = item("2", "milk");
    const third = item("3", "MILK");
    expect(findDuplicate([second, third, first], "Milk")).toBe(third);
    expect(findDuplicate([third, first, second], "Milk")).toBe(third);
    expect(findDuplicate([first, second], "Milk")).toBe(second);
  });

  it("ITM-4.1: among checked items the newest by ID, not by checkedAt", () => {
    const oldId = item("1", "Milk", "2026-12-09T10:00:00.000Z");
    const newId = item("2", "Milk", "2026-12-01T10:00:00.000Z");
    expect(findDuplicate([newId, oldId], "Milk")).toBe(newId);
    expect(findDuplicate([oldId, newId], "Milk")).toBe(newId);
  });

  it("ITM-4.1: a name in two Unicode forms is the same", () => {
    const composed = item("1", "Zażółć");
    expect(findDuplicate([composed], "Zażółć")).toBe(composed);
  });

  it("ITM-4.1: a blank name finds nothing", () => {
    expect(findDuplicate([item("1", " ")], "")).toBeUndefined();
    expect(findDuplicate([item("1", " ")], "   ")).toBeUndefined();
  });
});
