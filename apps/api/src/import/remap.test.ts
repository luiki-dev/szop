// What is tested: preparing the copies of lists and items (remap.ts); no
// database.
//
// Cases:
// - remapTemplates:
//   - ACC-4.2: a taken name takes the next free number, in any letter case
//   - ACC-4.2: a name of 100 characters stays within 100 with its number
// - remapLists:
//   - ACC-4.2: new IDs in the originals' order
//   - ACC-4.2: lists of one moment and items keep the ID order, whatever order
//     they come in
//   - ACC-4.2: an item whose list is not among the lists is refused, naming the
//     list
//   - ACC-4.2: items move under their new lists
//   - UNT-1.3: a matched unit gives a null label, an unmatched one the guest
//     unit's name or the item's own label
//   - ACC-4.2, ACC-4.6: every field is copied and category and unit are mapped

import { describe, expect, it } from "vitest";
import {
  remapLists,
  remapTemplates,
  type GuestItem,
  type GuestList,
} from "./remap.ts";

const at = new Date("2026-01-01T10:00:00Z");
const list = (id: string, name: string, createdAt = at): GuestList => ({
  id,
  name,
  sortByCategory: false,
  archivedAt: null,
  templateName: null,
  currency: "EUR",
  note: null,
  createdAt,
});
const item = (id: string, listId: string): GuestItem => ({
  id,
  listId,
  name: `Item ${id}`,
  quantity: 2500,
  unitId: "gu",
  unitLabel: null,
  price: 199,
  categoryId: "gc",
  note: "a note",
  checkedAt: new Date("2026-01-02T10:00:00Z"),
  createdAt: new Date("2026-01-01T11:00:00Z"),
});
const same = {
  category: (id: string | null) => id,
  unit: (id: string | null) => id,
  unitName: () => null,
};
const start = 1_700_000_000_000;

describe("remapLists", () => {
  it("ACC-4.2: new IDs in the originals' order", () => {
    const lists = [
      list("b", "B"),
      list("a", "A"),
      list("c", "C", new Date(at.getTime() - 1)),
    ];
    const items = [item("z", "a"), item("y", "a"), item("x", "b")];
    const out = remapLists({ lists, items, start, ...same });
    // Originals' order: c (older), then a, b (same time, by id).
    expect(out.lists.map((l) => l.name)).toEqual(["C", "A", "B"]);
    expect(
      [...out.lists]
        .sort((p, q) => p.id.localeCompare(q.id))
        .map((l) => l.name),
    ).toEqual(["C", "A", "B"]);
    // Items by id: x, y, z.
    expect(out.items.map((i) => i.name)).toEqual([
      "Item x",
      "Item y",
      "Item z",
    ]);
    expect(
      [...out.items]
        .sort((p, q) => p.id.localeCompare(q.id))
        .map((i) => i.name),
    ).toEqual(["Item x", "Item y", "Item z"]);
  });

  it("ACC-4.2: lists of one moment and items keep the ID order, whatever order they come in", () => {
    const ids = ["a", "b", "c", "d"];
    const orders = [ids, [...ids].reverse(), ["c", "a", "d", "b"]];
    for (const order of orders) {
      const out = remapLists({
        lists: order.map((id) => list(id, id.toUpperCase())),
        items: order.map((id) => item(id, "a")),
        start,
        ...same,
      });
      expect(out.lists.map((l) => l.name)).toEqual(["A", "B", "C", "D"]);
      expect(out.items.map((i) => i.name)).toEqual([
        "Item a",
        "Item b",
        "Item c",
        "Item d",
      ]);
    }
  });

  it("ACC-4.2: an item whose list is not among the lists is refused, naming the list", () => {
    expect(() =>
      remapLists({
        lists: [list("a", "A")],
        items: [item("1", "other")],
        start,
        ...same,
      }),
    ).toThrow("Item of a list not copied: other");
  });

  it("ACC-4.2: items move under their new lists", () => {
    const out = remapLists({
      lists: [list("a", "A"), list("b", "B", new Date(at.getTime() + 1))],
      items: [item("1", "a"), item("2", "b")],
      start,
      ...same,
    });
    const [la, lb] = out.lists;
    expect(out.items.map((i) => i.listId)).toEqual([la?.id, lb?.id]);
    expect(la?.id).not.toBe("a");
  });

  it("UNT-1.3: a matched unit gives a null label, an unmatched one the guest unit's name or the item's own label", () => {
    const labelled = { ...item("2", "a"), unitLabel: "pack" };
    const out = remapLists({
      lists: [list("a", "A")],
      items: [labelled, item("1", "a"), { ...item("3", "a"), unitId: "gu2" }],
      start,
      category: () => null,
      unit: (id) => (id === "gu2" ? "au" : null),
      unitName: () => "box",
    });
    // Sorted by ID: "1" has no match, "2" has none and its own label, "3" matches.
    expect(out.items.map((i) => [i.unitId, i.unitLabel])).toEqual([
      [null, "box"],
      [null, "pack"],
      ["au", null],
    ]);
  });

  it("ACC-4.2, ACC-4.6: every field is copied and category and unit are mapped", () => {
    const original = item("1", "a");
    const out = remapLists({
      lists: [list("a", "A")],
      items: [original],
      start,
      category: (id) => (id === "gc" ? "ac" : null),
      unit: (id) => (id === "gu" ? "au" : null),
      unitName: () => null,
    });
    expect(out.lists[0]).toMatchObject({
      name: "A",
      sortByCategory: false,
      createdAt: at,
    });
    expect(out.items[0]).toEqual({
      ...original,
      id: out.items[0]?.id,
      listId: out.lists[0]?.id,
      categoryId: "ac",
      unitId: "au",
    });
    expect(out.items[0]?.id).not.toBe("1");
  });
});

describe("remapTemplates", () => {
  const template = (id: string, name: string) => ({
    id,
    name,
    sortByCategory: true,
    currency: "EUR" as const,
    createdAt: at,
  });
  const run = (names: string[], taken: string[]) =>
    remapTemplates({
      templates: names.map((n, i) => template(`t${String(i)}`, n)),
      items: [],
      taken,
      start: 1_700_000_000_000,
      category: () => null,
      unit: () => null,
      unitName: () => null,
    }).templates.map((t) => t.name);

  it("ACC-4.2: a taken name takes the next free number, in any letter case", () => {
    expect(run(["Weekly", "Party"], ["weekly", "Party", "PARTY 2"])).toEqual([
      "Weekly 2",
      "Party 3",
    ]);
  });

  it("ACC-4.2: a name of 100 characters stays within 100 with its number", () => {
    const [name] = run(["x".repeat(100)], ["x".repeat(100)]);
    expect(name).toBe(`${"x".repeat(98)} 2`);
  });
});
