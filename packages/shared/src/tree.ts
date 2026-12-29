// Purpose: the rules of the category tree, shared by the browser (to refuse
// before sending) and the API (to refuse inside its lock).
// Logic: measures a category's depth, height and subtree, and tells why a
// move or a create would break the tree: a loop, more than five levels, or a
// name taken under the same parent.
// Exports: `depthOf`, `heightOf`, `subtreeOf`, `moveRefusal` and
// `createRefusal`.

import { categoryLimits } from "./catalog.ts";
import { sameNameKey } from "./names.ts";

type Category = { id: string; parentId: string | null; name: string };

// The top level is 1. The walk stops after more steps than categories, so a
// broken tree with a loop still ends.
export function depthOf(id: string, categories: readonly Category[]): number {
  const byId = new Map(categories.map((c) => [c.id, c]));
  let depth = 1;
  let parentId = byId.get(id)?.parentId ?? null;
  while (parentId !== null && depth <= categories.length) {
    depth++;
    parentId = byId.get(parentId)?.parentId ?? null;
  }
  return depth;
}

// Itself included.
export function subtreeOf(
  id: string,
  categories: readonly Category[],
): Set<string> {
  const subtree = new Set([id]);
  for (const member of subtree) {
    for (const c of categories) {
      if (c.parentId === member) subtree.add(c.id);
    }
  }
  return subtree;
}

// A leaf is 1: the levels a category occupies with its subtree.
export function heightOf(id: string, categories: readonly Category[]): number {
  const subtree = subtreeOf(id, categories);
  const top = depthOf(id, categories);
  let deepest = top;
  for (const member of subtree) {
    deepest = Math.max(deepest, depthOf(member, categories));
  }
  return deepest - top + 1;
}

const nameTaken = (
  id: string | null,
  parentId: string | null,
  name: string,
  categories: readonly Category[],
) =>
  categories.some(
    (c) =>
      c.id !== id &&
      c.parentId === parentId &&
      sameNameKey(c.name) === sameNameKey(name),
  );

const parentDepth = (
  parentId: string | null,
  categories: readonly Category[],
) => (parentId === null ? 0 : depthOf(parentId, categories));

// Why moving (and renaming) a category under parentId would break the tree,
// checked in this order; null when it may. A parentId equal to the current
// parent is no move: on a valid tree it passes the first two checks.
export function moveRefusal(
  id: string,
  parentId: string | null,
  name: string,
  categories: readonly Category[],
): "inside_itself" | "too_deep" | "name_taken" | null {
  if (parentId !== null && subtreeOf(id, categories).has(parentId)) {
    return "inside_itself";
  }
  if (
    parentDepth(parentId, categories) + heightOf(id, categories) >
    categoryLimits.depth
  ) {
    return "too_deep";
  }
  if (nameTaken(id, parentId, name, categories)) return "name_taken";
  return null;
}

// moveRefusal for a new category: a leaf, so no loop is possible.
export function createRefusal(
  parentId: string | null,
  name: string,
  categories: readonly Category[],
): "too_deep" | "name_taken" | null {
  if (parentDepth(parentId, categories) + 1 > categoryLimits.depth) {
    return "too_deep";
  }
  if (nameTaken(null, parentId, name, categories)) return "name_taken";
  return null;
}
