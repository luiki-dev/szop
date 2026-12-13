// Purpose: finds the account's category and unit that correspond to a guest's,
// when lists are imported.
// Logic: a category matches by its full path, or else by its name when only one
// has it; a unit matches by a unique name. No clear match gives none.
// Exports: `categoryMatcher` and `unitMatcher`, used by import/repository.ts.

import {
  sameNameKey,
  type CatalogCategory,
  type CatalogUnit,
} from "@szop/shared";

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

// Guest category id -> account category id: the full path, else a unique name,
// else none. Never by ID: the guest's and the account's catalogs are separate
// copies (ADR 0083, decisions 3, 11 and 18).
export function categoryMatcher(
  guest: CatalogCategory[],
  account: CatalogCategory[],
): (guestId: string | null) => string | null {
  const accountPaths = pathKeys(account);
  const guestPaths = pathKeys(guest);
  const byPath = index(account, (c) => accountPaths.get(c.id) ?? null);
  const byName = index(account, (c) => sameNameKey(c.name));
  const guestById = new Map(guest.map((c) => [c.id, c]));
  return (guestId) => {
    // Stryker disable next-line ConditionalExpression: `get(null)` finds nothing, as `undefined` does
    const row = guestId === null ? undefined : guestById.get(guestId);
    if (!row) return null;
    const path = guestPaths.get(row.id);
    return (
      (path ? only(byPath.get(path)) : null) ??
      only(byName.get(sameNameKey(row.name)))
    );
  };
}

// Guest unit id -> account unit id: a unique name, else none.
export function unitMatcher(
  guest: CatalogUnit[],
  account: CatalogUnit[],
): (guestId: string | null) => string | null {
  const byName = index(account, (u) => sameNameKey(u.name));
  const guestById = new Map(guest.map((u) => [u.id, u]));
  return (guestId) => {
    // Stryker disable next-line ConditionalExpression: `get(null)` finds nothing, as `undefined` does
    const row = guestId === null ? undefined : guestById.get(guestId);
    return row ? only(byName.get(sameNameKey(row.name))) : null;
  };
}
