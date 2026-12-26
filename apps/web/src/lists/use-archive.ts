// Purpose: what the lists page and the Archive page need to tell active lists
// from archived ones.
// Logic: the lists query holds every list; these pick the active ones, and the
// archived ones newest first.
// Exports: `activeLists` and `archivedLists`, for the lists page and the
// Archive page.

import type { List } from "@szop/shared";

export function activeLists(lists: List[]): List[] {
  return lists.filter((list) => list.archivedAt === null);
}

// LST-2.2: the most recently archived first.
export function archivedLists(lists: List[]): List[] {
  return lists
    .filter((list) => list.archivedAt !== null)
    .sort(
      (a, b) =>
        // Stryker disable next-line StringLiteral: the filter leaves only archived lists
        Date.parse(b.archivedAt ?? "") - Date.parse(a.archivedAt ?? ""),
    );
}
