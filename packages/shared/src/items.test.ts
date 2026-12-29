// What is tested: the shape and limits of an item (items.ts).
//
// Cases:
// - createItemSchema:
//   - ITM-1.1: a name is required
//   - an ID in capitals is read as lowercase
//   - ITM-1.2: a category, quantity, unit, note and price are optional
//   - takes everything Undo sends back, nulls included
//   - LIM-2.1: a name over 100 characters is refused
//   - counts a name in code points
//   - a note is at most 500 characters, and an empty one is none
//   - refuses a quantity of 0, over the limit, or with a fraction of a
//     thousandth
//   - refuses a price that is negative, over the limit, or with a fraction of a
//     cent
//   - accepts the limits themselves
//   - a unit label is optional and at most 100 characters
// - updateItemSchema:
//   - refuses an empty body
//   - takes a check alone
//   - LST-7.3: takes a noteBase with a note, also null, and keeps it as it is;
//     refuses one without a note
// - createItemsSchema:
//   - refuses a batch of 0 and of 501
//   - refuses a repeated ID, also in upper and lower case
//   - accepts a batch of 500
// - increaseItemSchema:
//   - refuses by: 0
//   - accepts by within the quantity limits
// - checkItemsSchema:
//   - takes checked and unchecked items
//   - refuses a batch of 0 and of 501, and accepts 500
//   - refuses a repeated ID, also in upper and lower case
// - unitText:
//   - gives the unit's name, else the label, else nothing

import { describe, expect, it } from "vitest";
import {
  checkItemsSchema,
  createItemSchema,
  createItemsSchema,
  increaseItemSchema,
  unitText,
  updateItemSchema,
} from "./items.ts";

const id = "0198a000-0000-7000-8000-000000000001";
const create = (extra: object = {}) =>
  createItemSchema.safeParse({ id, name: "Milk", ...extra });

describe("createItemSchema", () => {
  it("an ID in capitals is read as lowercase", () => {
    const upper = "0198A000-0000-7000-8000-00000000000A";
    expect(create({ id: upper }).data?.id).toBe(upper.toLowerCase());
    expect(create({ id: "not-a-uuid" }).success).toBe(false);
  });

  it("ITM-1.1: a name is required", () => {
    expect(createItemSchema.safeParse({ id }).success).toBe(false);
    const blank = create({ name: "   " });
    expect(blank.success).toBe(false);
    expect(blank.error?.issues[0]?.message).toBe("Enter a name.");
  });

  it("ITM-1.2: a category, quantity, unit, note and price are optional", () => {
    expect(create().success).toBe(true);
    expect(
      create({
        categoryId: id,
        quantity: 1500,
        unitId: id,
        note: "ripe",
        price: 199,
      }).success,
    ).toBe(true);
  });

  it("takes everything Undo sends back, nulls included", () => {
    expect(
      create({
        quantity: null,
        unitId: null,
        price: null,
        categoryId: null,
        note: null,
        checkedAt: "2026-11-06T12:00:00.000Z",
        checkedBy: null,
      }).success,
    ).toBe(true);
    expect(create({ checkedBy: id }).success).toBe(true);
    expect(create({ checkedBy: "Kuba" }).success).toBe(false);
  });

  it("LIM-2.1: a name over 100 characters is refused", () => {
    expect(create({ name: "a".repeat(100) }).success).toBe(true);
    expect(create({ name: "a".repeat(101) }).success).toBe(false);
  });

  it("counts a name in code points", () => {
    expect(create({ name: "🛒".repeat(100) }).success).toBe(true);
  });

  it("a note is at most 500 characters, and an empty one is none", () => {
    expect(create({ note: "a".repeat(500) }).success).toBe(true);
    expect(create({ note: "a".repeat(501) }).success).toBe(false);
    expect(create({ note: "" }).data?.note).toBeNull();
  });

  it.each([0, 9_999_001, 1.5])("refuses the quantity %j", (quantity) => {
    expect(create({ quantity }).success).toBe(false);
  });

  it.each([-1, 10_000_000, 1.5])("refuses the price %j", (price) => {
    expect(create({ price }).success).toBe(false);
  });

  it("accepts the limits themselves", () => {
    expect(create({ quantity: 1, price: 0 }).success).toBe(true);
    expect(create({ quantity: 9_999_000, price: 9_999_999 }).success).toBe(
      true,
    );
  });
});

describe("createItemSchema: unitLabel", () => {
  it("a unit label is optional and at most 100 characters", () => {
    expect(create().data?.unitLabel).toBeUndefined();
    expect(create({ unitLabel: null }).success).toBe(true);
    expect(create({ unitLabel: "pack" }).data?.unitLabel).toBe("pack");
    expect(create({ unitLabel: "x".repeat(100) }).success).toBe(true);
    expect(create({ unitLabel: "x".repeat(101) }).success).toBe(false);
    expect(create({ unitLabel: "" }).success).toBe(false);
  });
});

describe("updateItemSchema", () => {
  it("refuses an empty body", () => {
    expect(updateItemSchema.safeParse({}).success).toBe(false);
  });

  it("takes a check alone", () => {
    expect(updateItemSchema.safeParse({ checked: true }).success).toBe(true);
  });

  it("LST-7.3: takes a noteBase with a note, also null, and keeps it as it is", () => {
    for (const noteBase of [null, "  old  "]) {
      expect(updateItemSchema.parse({ note: "new", noteBase })).toEqual({
        note: "new",
        noteBase,
      });
    }
  });

  it("LST-7.3: refuses a noteBase without a note", () => {
    for (const body of [
      { noteBase: null },
      { noteBase: "old" },
      { noteBase: "old", checked: true },
    ]) {
      expect(updateItemSchema.safeParse(body).success).toBe(false);
    }
  });
});

describe("createItemsSchema", () => {
  const item = (n: number) => ({
    id: `0198a000-0000-7000-8000-${String(n).padStart(12, "0")}`,
    name: "Milk",
  });
  const batch = (n: number) => ({
    items: Array.from({ length: n }, (_, i) => item(i + 1)),
  });

  it("refuses a batch of 0 and of 501", () => {
    expect(createItemsSchema.safeParse(batch(0)).success).toBe(false);
    expect(createItemsSchema.safeParse(batch(501)).success).toBe(false);
  });

  it("refuses a repeated ID", () => {
    expect(
      createItemsSchema.safeParse({ items: [item(1), item(1)] }).success,
    ).toBe(false);
  });

  it("refuses a repeated ID in upper and lower case", () => {
    const lower = "0198a000-0000-7000-8000-00000000000a";
    expect(
      createItemsSchema.safeParse({
        items: [
          { id: lower, name: "Milk" },
          { id: lower.toUpperCase(), name: "Milk" },
        ],
      }).success,
    ).toBe(false);
  });

  it("accepts a batch of 500", () => {
    expect(createItemsSchema.safeParse(batch(500)).success).toBe(true);
  });
});

describe("increaseItemSchema", () => {
  it("refuses by: 0", () => {
    expect(increaseItemSchema.safeParse({ by: 0 }).success).toBe(false);
  });

  it("accepts by within the quantity limits", () => {
    expect(increaseItemSchema.safeParse({ by: 1 }).success).toBe(true);
    expect(increaseItemSchema.safeParse({ by: 9_999_000 }).success).toBe(true);
    expect(increaseItemSchema.safeParse({ by: 9_999_001 }).success).toBe(false);
  });
});

describe("checkItemsSchema", () => {
  const nth = (i: number) =>
    `0198a000-0000-7000-8000-${String(i).padStart(12, "0")}`;
  const batch = (n: number) => ({
    items: Array.from({ length: n }, (_, i) => ({
      id: nth(i),
      checkedAt: null,
    })),
  });

  it("takes checked and unchecked items", () => {
    const body = {
      items: [
        { id: nth(1), checkedAt: "2026-12-19T10:00:00.000Z" },
        { id: nth(2), checkedAt: null },
      ],
    };
    expect(checkItemsSchema.parse(body)).toEqual(body);
    expect(
      checkItemsSchema.safeParse({ items: [{ id: nth(1), checkedAt: "now" }] })
        .success,
    ).toBe(false);
  });

  it("refuses a batch of 0 and of 501, and accepts 500", () => {
    expect(checkItemsSchema.safeParse(batch(0)).success).toBe(false);
    expect(checkItemsSchema.safeParse(batch(501)).success).toBe(false);
    expect(checkItemsSchema.safeParse(batch(500)).success).toBe(true);
  });

  it("refuses a repeated ID, also in upper and lower case", () => {
    const lower = "0198a000-0000-7000-8000-00000000000a";
    const items = (second: string) => ({
      items: [
        { id: lower, checkedAt: null },
        { id: second, checkedAt: null },
      ],
    });
    expect(checkItemsSchema.safeParse(items(lower)).success).toBe(false);
    expect(checkItemsSchema.safeParse(items(lower.toUpperCase())).success).toBe(
      false,
    );
  });
});

describe("unitText", () => {
  it("gives the unit's name, else the label, else nothing", () => {
    const names = new Map([[id, "kg"]]);
    expect(unitText({ unitId: id, unitLabel: null }, names)).toBe("kg");
    expect(unitText({ unitId: null, unitLabel: "pack" }, names)).toBe("pack");
    expect(unitText({ unitId: null, unitLabel: null }, names)).toBe("");
  });
});
