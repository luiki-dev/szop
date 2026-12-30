// What is tested: the rules of the category tree (tree.ts), also on random
// sequences of creates, moves and deletes.
//
// Cases:
// - depthOf:
//   - is 1 at the top level and counts the levels below
// - heightOf:
//   - is 1 for a leaf and 3 for a chain of three
// - subtreeOf:
//   - holds the category itself and everything below it
// - moveRefusal:
//   - refuses a move into itself and into a grandchild
//   - refuses a category of height 3 under a parent at depth 3
//   - allows a category of height 3 under a parent at depth 2
//   - refuses MILK beside Milk under the same parent, not under another
//   - allows a move to its own parent with its own name
//   - checks inside itself first, then the depth, then the name
// - createRefusal:
//   - refuses a sixth level and allows a fifth
//   - refuses a name taken at the top level
// - the rules as a property:
//   - any sequence of accepted creates, moves and deletes keeps a tree with no
//     loop, depth at most 5 and names unique per parent

import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { sameNameKey } from "./names.ts";
import {
  createRefusal,
  depthOf,
  heightOf,
  moveRefusal,
  subtreeOf,
} from "./tree.ts";

type Node = { id: string; parentId: string | null; name: string };

// A chain a > b > c > d > e, and f, g at the top level.
const chain: Node[] = [
  { id: "a", parentId: null, name: "A" },
  { id: "b", parentId: "a", name: "B" },
  { id: "c", parentId: "b", name: "C" },
  { id: "d", parentId: "c", name: "D" },
  { id: "e", parentId: "d", name: "E" },
  { id: "f", parentId: null, name: "F" },
  { id: "g", parentId: "f", name: "Milk" },
];

describe("depthOf", () => {
  it("is 1 at the top level and counts the levels below", () => {
    expect(depthOf("a", chain)).toBe(1);
    expect(depthOf("c", chain)).toBe(3);
    expect(depthOf("e", chain)).toBe(5);
  });
});

describe("heightOf", () => {
  it("is 1 for a leaf and 3 for a chain of three", () => {
    expect(heightOf("e", chain)).toBe(1);
    expect(heightOf("c", chain)).toBe(3);
  });
});

describe("subtreeOf", () => {
  it("holds the category itself and everything below it", () => {
    expect(subtreeOf("c", chain)).toEqual(new Set(["c", "d", "e"]));
    expect(subtreeOf("g", chain)).toEqual(new Set(["g"]));
  });
});

describe("moveRefusal", () => {
  it("refuses a move into itself and into a grandchild", () => {
    expect(moveRefusal("b", "b", "B", chain)).toBe("inside_itself");
    expect(moveRefusal("b", "d", "B", chain)).toBe("inside_itself");
  });

  it("refuses a category of height 3 under a parent at depth 3", () => {
    const tree = [
      ...chain,
      { id: "h", parentId: "g", name: "H" },
      { id: "i", parentId: null, name: "I" },
      { id: "j", parentId: "i", name: "J" },
      { id: "k", parentId: "j", name: "K" },
    ];
    expect(depthOf("h", tree)).toBe(3);
    expect(heightOf("i", tree)).toBe(3);
    expect(moveRefusal("i", "h", "I", tree)).toBe("too_deep");
  });

  it("allows a category of height 3 under a parent at depth 2", () => {
    expect(moveRefusal("c", "g", "C", chain)).toBeNull();
  });

  it("refuses MILK beside Milk under the same parent, not under another", () => {
    expect(moveRefusal("c", "f", "MILK", chain)).toBe("name_taken");
    expect(moveRefusal("e", "f", " MILK ", chain)).toBe("name_taken");
    expect(moveRefusal("e", "a", "MILK", chain)).toBeNull();
    expect(moveRefusal("e", null, "MILK", chain)).toBeNull();
  });

  it("allows a move to its own parent with its own name", () => {
    expect(moveRefusal("g", "f", "Milk", chain)).toBeNull();
    expect(moveRefusal("a", null, "A", chain)).toBeNull();
  });

  it("checks inside itself first, then the depth, then the name", () => {
    // a under e is both inside itself and too deep.
    expect(moveRefusal("a", "e", "A", chain)).toBe("inside_itself");
    // b (height 4) under g (depth 2) is too deep and its name taken there.
    const tree = [...chain, { id: "h", parentId: "g", name: "H" }];
    expect(moveRefusal("b", "g", "h", tree)).toBe("too_deep");
  });
});

describe("createRefusal", () => {
  it("refuses a sixth level and allows a fifth", () => {
    expect(createRefusal("e", "New", chain)).toBe("too_deep");
    expect(createRefusal("d", "New", chain)).toBeNull();
  });

  it("refuses a name taken at the top level", () => {
    expect(createRefusal(null, "a", chain)).toBe("name_taken");
    expect(createRefusal("f", "milk", chain)).toBe("name_taken");
    expect(createRefusal("a", "milk", chain)).toBeNull();
  });
});

type Op =
  | { kind: "create"; parent: number; name: string }
  | { kind: "move"; who: number; parent: number; name: string }
  | { kind: "delete"; who: number };

// Indices pick among the existing categories; past the end means the top
// level. Few names, so collisions are common.
const name = fc.constantFrom("Milk", "MILK", "milk ", "Bread", "Eggs");
const op: fc.Arbitrary<Op> = fc.oneof(
  fc.record({ kind: fc.constant("create"), parent: fc.nat(30), name }),
  fc.record({
    kind: fc.constant("move"),
    who: fc.nat(30),
    parent: fc.nat(30),
    name,
  }),
  fc.record({ kind: fc.constant("delete"), who: fc.nat(30) }),
);

describe("the rules as a property", () => {
  it("any sequence of accepted creates, moves and deletes keeps a tree with no loop, depth at most 5 and names unique per parent", async () => {
    await fc.assert(
      fc.property(fc.array(op, { maxLength: 80 }), (ops) => {
        let tree: Node[] = [];
        let next = 0;
        const pick = (i: number) => tree[i]?.id ?? null;
        for (const o of ops) {
          if (o.kind === "create") {
            const parentId = pick(o.parent);
            if (createRefusal(parentId, o.name, tree) === null) {
              tree.push({ id: String(next++), parentId, name: o.name });
            }
          } else if (o.kind === "move") {
            const id = pick(o.who);
            if (id === null) continue;
            const parentId = pick(o.parent);
            if (moveRefusal(id, parentId, o.name, tree) === null) {
              tree = tree.map((c) =>
                c.id === id ? { ...c, parentId, name: o.name } : c,
              );
            }
          } else {
            const id = pick(o.who);
            if (id === null) continue;
            const gone = subtreeOf(id, tree);
            tree = tree.filter((c) => !gone.has(c.id));
          }
        }

        const byId = new Map(tree.map((c) => [c.id, c]));
        for (const c of tree) {
          // Walking up reaches the top within 5 levels: no loop, no orphan.
          let depth = 1;
          let parentId = c.parentId;
          while (parentId !== null && depth <= 5) {
            const parent = byId.get(parentId);
            expect(parent).toBeDefined();
            parentId = parent?.parentId ?? null;
            depth++;
          }
          expect(depth).toBeLessThanOrEqual(5);
        }
        const keys = tree.map(
          (c) => `${String(c.parentId)}/${sameNameKey(c.name)}`,
        );
        expect(new Set(keys).size).toBe(keys.length);
      }),
    );
  });
});
