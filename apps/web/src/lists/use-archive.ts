// Purpose: what the lists page and the Archive page need to tell active lists
// from archived ones.
// Logic: the lists query holds every list; these pick the active ones, pick
// the archived ones newest first, and write a list's archive date.
// Exports: `activeLists`, `archivedLists` and `archiveDate`, for the lists
// page, the Archive page and an archived list's screen.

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

// "18 Dec", with the year when it is not this year.
export function archiveDate(archivedAt: string): string {
  const at = new Date(archivedAt);
  return at.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: at.getFullYear() === new Date().getFullYear() ? undefined : "numeric",
  });
}
