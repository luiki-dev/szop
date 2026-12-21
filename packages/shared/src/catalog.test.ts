// What is tested: the catalog's shape and the order of its categories
// (catalog.ts), also on randomly generated trees.
//
// Cases:
// - catalogSchema:
//   - accepts categories, products with and without a unit, and units
//   - rejects a category name of 101 characters
//   - rejects an empty name
//   - rejects a negative position
// - createProductSchema:
//   - parses an ID and a name, with three nulls
//   - rejects a price of -1 and of 10,000,000
//   - rejects a name of 101 characters
// - updateProductSchema:
//   - rejects an empty update
//   - leaves a missing field missing
// - category and unit schemas:
//   - createCategorySchema trims the name and takes a null parent
//   - category and unit IDs are read in lower case
//   - updateCategorySchema refuses an empty change and takes a move alone
//   - orderCategoriesSchema takes 1 to 300 distinct IDs
//   - createUnitSchema refuses a step of 0 and above the quantity limit
//   - updateUnitSchema refuses an empty change
//   - LIM-2.1: a category or unit name of 101 characters is refused, 100 is
//     taken
// - ORD-2.1, ORD-3.1: orderCategories:
//   - returns an empty list for an empty list
//   - orders one level by position
//   - breaks a tie in position by name
//   - walks five levels with depths 0 to 4
//   - puts each parent directly before its own subtree
//   - treats a category whose parent does not exist as top-level
//   - drops categories reachable only through a cycle
// - ORD-2.1, ORD-3.1: orderCategories properties:
//   - returns a permutation of its input
//   - puts every category after its parent
//   - keeps a subtree contiguous, right after its root
//   - lists siblings by position, then by name
//   - sets depth to the number of ancestors
//   - gives the same output for two shuffles of the same forest
// - CAT-4.2: withSavedOrder and levelPositions:
//   - puts saved categories by their saved positions, unknown ones after
//   - leaves the order on a null
//   - levelPositions numbers each level 0 to n-1
//   - levelPositions numbers a category whose parent is missing in the top
//     level
//   - property: a permutation where each child follows its parent
// - CAT-4.4, CAT-4.5: saved order schemas:
//   - updateCategoryOrderSchema refuses an empty body
//   - createCategoryOrderSchema refuses a name over 100 characters
//   - categoryPositionsSchema takes 1 to 300 entries and refuses 0, 301, a
//     repeated ID and a negative position
//   - CAT-4.2: categoryOrderPositionsSchema takes positions from 0 up, as the
//     positions PUT does

import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  catalogSchema,
  createCategorySchema,
  createProductSchema,
  createUnitSchema,
  orderCategories,
  orderCategoriesSchema,
  updateCategorySchema,
  updateProductSchema,
  updateUnitSchema,
  categoryOrderLimits,
  categoryOrderPositionsSchema,
  categoryPositionsSchema,
  createCategoryOrderSchema,
  levelPositions,
  updateCategoryOrderSchema,
  withSavedOrder,
  type CatalogCategory,
} from "./catalog.ts";
import { compareNames } from "./names.ts";

const cat = (
  id: string,
  parentId: string | null,
  position: number,
  name: string = id,
): CatalogCategory => ({ id, parentId, position, name });

describe("catalogSchema", () => {
  const valid = {
    categories: [
      { id: "c1", parentId: null, position: 0, name: "Dairy" },
      { id: "c2", parentId: "c1", position: 0, name: "Milk" },
    ],
    products: [
      {
        id: "p1",
        name: "Oat milk",
        categoryId: "c2",
        unitId: "u1",
        price: 129,
      },
      { id: "p2", name: "Bread", categoryId: null, unitId: null, price: null },
    ],
    units: [{ id: "u1", name: "l", step: 100000 }],
  };

  it("accepts categories, products with and without a unit, and units", () => {
    expect(catalogSchema.safeParse(valid).success).toBe(true);
  });

  it("rejects a category name of 101 characters", () => {
    const body = {
      ...valid,
      categories: [cat("c1", null, 0, "x".repeat(101))],
    };
    expect(catalogSchema.safeParse(body).success).toBe(false);
  });

  it("rejects an empty name", () => {
    const body = { ...valid, categories: [cat("c1", null, 0, "")] };
    expect(catalogSchema.safeParse(body).success).toBe(false);
  });

  it("rejects a negative position", () => {
    const body = { ...valid, categories: [cat("c1", null, -1)] };
    expect(catalogSchema.safeParse(body).success).toBe(false);
  });
});

describe("createProductSchema", () => {
  const id = "0198a000-0000-7000-8000-000000000001";
  const parse = (extra: object = {}) =>
    createProductSchema.safeParse({ id, name: "Milk", ...extra });

  it("parses an ID and a name, with three nulls", () => {
    expect(parse().data).toEqual({
      id,
      name: "Milk",
      categoryId: null,
      unitId: null,
      price: null,
    });
  });

  it("rejects a price of -1 and of 10,000,000", () => {
    expect(parse({ price: -1 }).success).toBe(false);
    expect(parse({ price: 10_000_000 }).success).toBe(false);
  });

  it("rejects a name of 101 characters", () => {
    expect(parse({ name: "x".repeat(101) }).success).toBe(false);
  });
});

describe("updateProductSchema", () => {
  it("rejects an empty update", () => {
    expect(updateProductSchema.safeParse({}).success).toBe(false);
  });

  it("leaves a missing field missing", () => {
    expect(updateProductSchema.parse({ name: "Milk" })).toEqual({
      name: "Milk",
    });
  });
});

describe("category and unit schemas", () => {
  const uuid = (i: number) =>
    `0198a000-0000-7000-8000-${String(i).padStart(12, "0")}`;

  it("category and unit IDs are read in lower case", () => {
    const upper = "AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA";
    const lower = upper.toLowerCase();
    expect(
      createCategorySchema.parse({ id: upper, name: "A", parentId: upper }),
    ).toEqual({ id: lower, name: "A", parentId: lower });
    expect(updateCategorySchema.parse({ parentId: upper })).toEqual({
      parentId: lower,
    });
    expect(
      orderCategoriesSchema.safeParse({ parentId: null, ids: [upper, lower] })
        .success,
    ).toBe(false);
    expect(
      createUnitSchema.parse({ id: upper, name: "kg", step: 1000 }).id,
    ).toBe(lower);
  });

  it("createCategorySchema trims the name and takes a null parent", () => {
    expect(
      createCategorySchema.parse({
        id: uuid(1),
        name: " Dairy ",
        parentId: null,
      }),
    ).toEqual({ id: uuid(1), name: "Dairy", parentId: null });
    expect(
      createCategorySchema.safeParse({
        id: uuid(1),
        name: "x".repeat(101),
        parentId: null,
      }).success,
    ).toBe(false);
  });

  it("updateCategorySchema refuses an empty change and takes a move alone", () => {
    expect(updateCategorySchema.safeParse({}).success).toBe(false);
    expect(updateCategorySchema.parse({ parentId: null })).toEqual({
      parentId: null,
    });
  });

  it("orderCategoriesSchema takes 1 to 300 distinct IDs", () => {
    const ids = (n: number) => Array.from({ length: n }, (_, i) => uuid(i));
    const ok = (list: string[]) =>
      orderCategoriesSchema.safeParse({ parentId: null, ids: list }).success;
    expect(ok(ids(0))).toBe(false);
    expect(ok(ids(1))).toBe(true);
    expect(ok(ids(300))).toBe(true);
    expect(ok(ids(301))).toBe(false);
    expect(ok([uuid(1), uuid(1)])).toBe(false);
  });

  it("createUnitSchema refuses a step of 0 and above the quantity limit", () => {
    const ok = (step: number) =>
      createUnitSchema.safeParse({ id: uuid(1), name: "kg", step }).success;
    expect(ok(0)).toBe(false);
    expect(ok(1)).toBe(true);
    expect(ok(9_999_000)).toBe(true);
    expect(ok(9_999_001)).toBe(false);
  });

  it("LIM-2.1: a category or unit name of 101 characters is refused, 100 is taken", () => {
    const named = (name: string) => [
      createCategorySchema.safeParse({ id: uuid(1), name, parentId: null })
        .success,
      createUnitSchema.safeParse({ id: uuid(1), name, step: 1000 }).success,
    ];
    expect(named("x".repeat(100))).toEqual([true, true]);
    expect(named("x".repeat(101))).toEqual([false, false]);
  });

  it("updateUnitSchema refuses an empty change", () => {
    expect(updateUnitSchema.safeParse({}).success).toBe(false);
    expect(updateUnitSchema.parse({ step: 500 })).toEqual({ step: 500 });
  });
});

describe("ORD-2.1, ORD-3.1: orderCategories", () => {
  const ids = (xs: readonly { id: string }[]) => xs.map((x) => x.id);

  it("returns an empty list for an empty list", () => {
    expect(orderCategories([])).toEqual([]);
  });

  it("orders one level by position", () => {
    const out = orderCategories([
      cat("a", null, 2),
      cat("b", null, 0),
      cat("c", null, 1),
    ]);
    expect(ids(out)).toEqual(["b", "c", "a"]);
    expect(out.map((c) => c.depth)).toEqual([0, 0, 0]);
  });

  it("breaks a tie in position by name", () => {
    const out = orderCategories([
      cat("x", null, 0, "tofu"),
      cat("y", null, 0, "śmietana"),
      cat("z", null, 0, "ser"),
    ]);
    expect(ids(out)).toEqual(["z", "y", "x"]);
  });

  it("walks five levels with depths 0 to 4", () => {
    const out = orderCategories([
      cat("e", "d", 0),
      cat("d", "c", 0),
      cat("c", "b", 0),
      cat("b", "a", 0),
      cat("a", null, 0),
    ]);
    expect(ids(out)).toEqual(["a", "b", "c", "d", "e"]);
    expect(out.map((c) => c.depth)).toEqual([0, 1, 2, 3, 4]);
  });

  it("puts each parent directly before its own subtree", () => {
    const out = orderCategories([
      cat("p2c", "p2s", 0),
      cat("p1c", "p1s", 0),
      cat("p2s", "p", 1),
      cat("p1s", "p", 0),
      cat("p", null, 0),
    ]);
    expect(ids(out)).toEqual(["p", "p1s", "p1c", "p2s", "p2c"]);
  });

  it("treats a category whose parent does not exist as top-level", () => {
    const out = orderCategories([cat("a", null, 0), cat("o", "missing", 1)]);
    expect(ids(out)).toEqual(["a", "o"]);
    expect(out.map((c) => c.depth)).toEqual([0, 0]);
  });

  it("drops categories reachable only through a cycle", () => {
    const out = orderCategories([
      cat("a", "b", 0),
      cat("b", "a", 0),
      cat("ok", null, 0),
    ]);
    expect(ids(out)).toEqual(["ok"]);
  });
});

// A forest of up to 50 categories: each has a parent among the ones before it
// or none, positions are drawn per sibling group (ties allowed), names are
// unique; the array is then shuffled.
const forest = fc
  .integer({ min: 0, max: 50 })
  .chain((n) =>
    fc.tuple(
      fc.array(fc.nat(), { minLength: n, maxLength: n }),
      fc.array(fc.nat({ max: 4 }), { minLength: n, maxLength: n }),
    ),
  )
  .map(([parents, positions]): CatalogCategory[] =>
    parents.map((p, i) => {
      // p % (i + 1) is 0..i: an earlier category, or i itself meaning none.
      const pick = p % (i + 1);
      return {
        id: `c${String(i)}`,
        parentId: pick === i ? null : `c${String(pick)}`,
        position: positions[i] ?? 0,
        name: `name ${String(i)}`,
      };
    }),
  )
  .chain((xs) => fc.shuffledSubarray(xs, { minLength: xs.length }));

const childrenOf = (xs: readonly CatalogCategory[], id: string | null) =>
  xs.filter((c) => c.parentId === id);

const descendants = (xs: readonly CatalogCategory[], id: string): string[] =>
  childrenOf(xs, id).flatMap((c) => [c.id, ...descendants(xs, c.id)]);

describe("ORD-2.1, ORD-3.1: orderCategories properties", () => {
  it("returns a permutation of its input", () => {
    fc.assert(
      fc.property(forest, (xs) => {
        const out = orderCategories(xs).map((c) => c.id);
        expect([...out].sort()).toEqual(xs.map((c) => c.id).sort());
      }),
    );
  });

  it("puts every category after its parent", () => {
    fc.assert(
      fc.property(forest, (xs) => {
        const out = orderCategories(xs).map((c) => c.id);
        for (const c of xs) {
          if (c.parentId !== null) {
            expect(out.indexOf(c.parentId)).toBeLessThan(out.indexOf(c.id));
          }
        }
      }),
    );
  });

  it("keeps a subtree contiguous, right after its root", () => {
    fc.assert(
      fc.property(forest, (xs) => {
        const out = orderCategories(xs).map((c) => c.id);
        for (const c of xs) {
          const subtree = descendants(xs, c.id);
          const at = out.indexOf(c.id);
          expect(out.slice(at + 1, at + 1 + subtree.length).sort()).toEqual(
            [...subtree].sort(),
          );
        }
      }),
    );
  });

  it("lists siblings by position, then by name", () => {
    fc.assert(
      fc.property(forest, (xs) => {
        const out = orderCategories(xs).map((c) => c.id);
        const byId = new Map(xs.map((c) => [c.id, c]));
        for (const parent of [null, ...xs.map((c) => c.id)]) {
          const expected = childrenOf(xs, parent)
            .sort(
              (a, b) => a.position - b.position || compareNames(a.name, b.name),
            )
            .map((c) => c.id);
          const actual = out.filter((id) => byId.get(id)?.parentId === parent);
          expect(actual).toEqual(expected);
        }
      }),
    );
  });

  it("sets depth to the number of ancestors", () => {
    fc.assert(
      fc.property(forest, (xs) => {
        const byId = new Map(xs.map((c) => [c.id, c]));
        const depth = (c: CatalogCategory): number =>
          c.parentId === null ? 0 : 1 + depth(byId.get(c.parentId) ?? c);
        for (const c of orderCategories(xs)) {
          expect(c.depth).toBe(depth(c));
        }
      }),
    );
  });

  it("gives the same output for two shuffles of the same forest", () => {
    fc.assert(
      fc.property(
        forest.chain((xs) =>
          fc.tuple(
            fc.constant(xs),
            fc.shuffledSubarray(xs, { minLength: xs.length }),
          ),
        ),
        ([a, b]) => {
          expect(orderCategories(a)).toEqual(orderCategories(b));
        },
      ),
    );
  });
});

describe("CAT-4.2: withSavedOrder and levelPositions", () => {
  const ids = (xs: readonly CatalogCategory[]) =>
    orderCategories(xs).map((c) => c.id);

  it("puts saved categories by their saved positions, unknown ones after", () => {
    const xs = [cat("a", null, 0), cat("b", null, 1), cat("c", null, 2)];
    // c is saved first, a second; b is unknown and goes after, in today's order.
    expect(ids(withSavedOrder(xs, { c: 0, a: 1 }))).toEqual(["c", "a", "b"]);
  });

  it("keeps today's order among the unknown ones", () => {
    const xs = [cat("a", null, 2), cat("b", null, 0), cat("c", null, 1)];
    expect(ids(withSavedOrder(xs, { a: 0 }))).toEqual(["a", "b", "c"]);
  });

  it("leaves the order on a null", () => {
    const xs = [cat("a", null, 1), cat("b", null, 0)];
    expect(ids(withSavedOrder(xs, null))).toEqual(["b", "a"]);
  });

  it("levelPositions numbers each level 0 to n-1 in walking order", () => {
    const xs = [
      cat("a", null, 5),
      cat("b", null, 9),
      cat("a1", "a", 7),
      cat("a2", "a", 3),
    ];
    expect(levelPositions(xs)).toEqual([
      { id: "a", position: 0 },
      { id: "a2", position: 0 },
      { id: "a1", position: 1 },
      { id: "b", position: 1 },
    ]);
  });

  it("levelPositions numbers a category whose parent is missing in the top level", () => {
    const xs = [cat("a", null, 0), cat("o", "gone", 1), cat("a1", "a", 0)];
    expect(levelPositions(xs)).toEqual([
      { id: "a", position: 0 },
      { id: "a1", position: 0 },
      { id: "o", position: 1 },
    ]);
  });

  it("property: a permutation where each child follows its parent", () => {
    fc.assert(
      fc.property(
        forest,
        fc.dictionary(
          fc.integer({ min: 0, max: 60 }).map((i) => `c${String(i)}`),
          fc.nat({ max: 60 }),
        ),
        (xs, saved) => {
          const out = ids(withSavedOrder(xs, saved));
          expect([...out].sort()).toEqual(xs.map((c) => c.id).sort());
          for (const c of xs) {
            if (c.parentId !== null) {
              expect(out.indexOf(c.parentId)).toBeLessThan(out.indexOf(c.id));
            }
          }
        },
      ),
    );
  });
});

describe("CAT-4.4, CAT-4.5: saved order schemas", () => {
  const uuid = (i: number) =>
    `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`;
  const entries = (n: number) =>
    Array.from({ length: n }, (_, i) => ({ id: uuid(i), position: i }));

  it("updateCategoryOrderSchema refuses an empty body, takes either field", () => {
    expect(updateCategoryOrderSchema.safeParse({}).success).toBe(false);
    expect(updateCategoryOrderSchema.safeParse({ name: "Shop" }).success).toBe(
      true,
    );
    expect(
      updateCategoryOrderSchema.safeParse({ overwrite: true }).success,
    ).toBe(true);
    expect(
      updateCategoryOrderSchema.safeParse({ overwrite: false }).success,
    ).toBe(false);
  });

  it("createCategoryOrderSchema refuses a name over the limit", () => {
    const name = (n: number) => "a".repeat(n);
    const id = uuid(1);
    expect(categoryOrderLimits).toEqual({ name: 100, perWorkspace: 100 });
    expect(
      createCategoryOrderSchema.safeParse({ id, name: name(100) }).success,
    ).toBe(true);
    expect(
      createCategoryOrderSchema.safeParse({ id, name: name(101) }).success,
    ).toBe(false);
  });

  it("CAT-4.2: categoryOrderPositionsSchema takes positions from 0 up, as the positions PUT does", () => {
    const parse = (position: number) =>
      categoryOrderPositionsSchema.safeParse({
        id: uuid(1),
        name: "Lidl",
        positions: [{ id: uuid(2), position }],
      }).success;
    expect(parse(0)).toBe(true);
    expect(parse(7)).toBe(true);
    expect(parse(-1)).toBe(false);
  });

  it("CAT-4.5: an empty order name and an empty update say what to do", () => {
    const messages = (r: { error?: { issues: { message: string }[] } }) =>
      r.error?.issues.map((i) => i.message);
    expect(
      messages(createCategoryOrderSchema.safeParse({ id: uuid(1), name: "" })),
    ).toEqual(["Enter a name."]);
    expect(messages(updateCategoryOrderSchema.safeParse({ name: "" }))).toEqual(
      ["Enter a name."],
    );
    expect(messages(updateCategoryOrderSchema.safeParse({}))).toEqual([
      "Send at least one field",
    ]);
  });

  it("CAT-4.5: a repeated category ID in a positions body says so", () => {
    const result = categoryPositionsSchema.safeParse({
      positions: [
        { id: uuid(1), position: 0 },
        { id: uuid(1), position: 1 },
      ],
    });
    expect(result.error?.issues.map((i) => i.message)).toEqual([
      "Category IDs must be distinct",
    ]);
  });

  it("categoryPositionsSchema takes 1 to 300 entries", () => {
    const parse = (positions: unknown) =>
      categoryPositionsSchema.safeParse({ positions }).success;
    expect(parse([])).toBe(false);
    expect(parse(entries(1))).toBe(true);
    expect(parse(entries(300))).toBe(true);
    expect(parse(entries(301))).toBe(false);
  });

  it("categoryPositionsSchema refuses a repeated ID and a negative position", () => {
    const parse = (positions: unknown) =>
      categoryPositionsSchema.safeParse({ positions }).success;
    expect(
      parse([
        { id: uuid(1), position: 0 },
        { id: uuid(1), position: 1 },
      ]),
    ).toBe(false);
    expect(parse([{ id: uuid(1), position: -1 }])).toBe(false);
  });
});
