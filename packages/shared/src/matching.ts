// Purpose: finds the category and unit of one catalog that correspond to
// another's: in an import, and when a product is added to someone else's list.
// Logic: a category matches by its full path, or else by its name when only one
// has it; a unit matches by a unique name. No clear match gives none.
// Exports: `categoryMatcher` and `unitMatcher`, used by the API's import and by
// the web app's items (lists/items/onto-list.ts).

import type { CatalogCategory, CatalogUnit } from "./catalog.ts";
import { sameNameKey } from "./names.ts";

// The ids that carry each key; a key counts only when exactly one does.
function index<T extends { id: string }>(
  rows: T[],
  key: (row: T) => string | null,
): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const row of rows) {
    const k = key(row);
    // Stryker disable next-line ConditionalExpression: a null key is stored but never looked up, since only a path that exists is read
    if (k === null) continue;
    map.set(k, [...(map.get(k) ?? []), row.id]);
  }
  return map;
}

const only = (ids: string[] | undefined): string | null =>
  ids?.length === 1 ? (ids[0] ?? null) : null;

// The names from the root as one key, or null for a chain with a missing
// parent or a cycle.
function pathKeys(rows: CatalogCategory[]): Map<string, string | null> {
  const byId = new Map(rows.map((c) => [c.id, c]));
  const keys = new Map<string, string | null>();
  for (const row of rows) {
    // Stryker disable next-line ArrayDeclaration: a name every path starts with changes no comparison between paths
    const names: string[] = [];
    const seen = new Set<string>();
    let current: CatalogCategory | undefined = row;
    let broken = false;
    while (current) {
      if (seen.has(current.id)) {
        broken = true;
        break;
      }
      seen.add(current.id);
      names.unshift(sameNameKey(current.name));
      if (current.parentId === null) break;
      current = byId.get(current.parentId);
      if (!current) broken = true;
    }
    keys.set(row.id, broken ? null : JSON.stringify(names));
  }
  return keys;
}

// A category ID of `from` -> one of `to`: the full path, else a unique name,
// else none. Never by ID: the two catalogs are separate
// copies (ADR 0083, decisions 3, 11 and 18).
export function categoryMatcher(
  from: CatalogCategory[],
  to: CatalogCategory[],
): (fromId: string | null) => string | null {
  const toPaths = pathKeys(to);
  const fromPaths = pathKeys(from);
  const byPath = index(to, (c) => toPaths.get(c.id) ?? null);
  const byName = index(to, (c) => sameNameKey(c.name));
  const fromById = new Map(from.map((c) => [c.id, c]));
  return (fromId) => {
    // Stryker disable next-line ConditionalExpression: `get(null)` finds nothing, as `undefined` does
    const row = fromId === null ? undefined : fromById.get(fromId);
    if (!row) return null;
    const path = fromPaths.get(row.id);
    return (
      (path ? only(byPath.get(path)) : null) ??
      only(byName.get(sameNameKey(row.name)))
    );
  };
}

// A unit ID of `from` -> one of `to`: a unique name, else none.
export function unitMatcher(
  from: CatalogUnit[],
  to: CatalogUnit[],
): (fromId: string | null) => string | null {
  const byName = index(to, (u) => sameNameKey(u.name));
  const fromById = new Map(from.map((u) => [u.id, u]));
  return (fromId) => {
    // Stryker disable next-line ConditionalExpression: `get(null)` finds nothing, as `undefined` does
    const row = fromId === null ? undefined : fromById.get(fromId);
    return row ? only(byName.get(sameNameKey(row.name))) : null;
  };
}
