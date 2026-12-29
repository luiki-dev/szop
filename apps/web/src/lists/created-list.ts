// Purpose: remembers, in memory only, the list that the New list page has just
// created, so that its add field takes the focus once (LST-1.10).
// Logic: holds one list ID. The memory is not in the history entry, so a
// reload finds it empty and Back does not navigate for it. The list page
// forgets the ID when it has focused the field or goes away; if that page never
// mounts, the mark stays.
// Exports: `markCreated`, `isCreated` and `forgetCreated`, for the New list
// page and the list page.

let created: string | undefined;

export function markCreated(id: string): void {
  created = id;
}

export function isCreated(id: string): boolean {
  return created === id;
}

// Forgets the ID only while it is the one held, so a later list is not cleared.
export function forgetCreated(id: string): void {
  if (created === id) created = undefined;
}
