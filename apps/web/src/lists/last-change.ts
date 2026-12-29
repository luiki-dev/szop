// Purpose: the rule about the last change to settle.
// Logic: only the last change of a list, or of one thing on it, asks the server
// or takes its answer; an earlier one would wipe the state of those waiting. It
// stands apart so that use-lists.ts, part of the first screen, can use it
// without the item hooks (NFR-3.1).
// Exports: `refetchIfLast` and `othersWait`, for use-items.ts, use-lists.ts and
// the check of many items at once.

import type { QueryClient } from "@tanstack/react-query";
import { subjectOf } from "../lib/pass-on.ts";

// The last change of the list to settle, success or failure, asks the server
// what it holds: a refetch earlier would answer without the changes still on
// their way and wipe their optimistic state, and a lost answer or a rollback
// next to a queued change is only settled by the server's word. Lists shows the
// list's counts, so it is out of date too.
export function refetchIfLast(queryClient: QueryClient, listId: string) {
  if (queryClient.isMutating({ mutationKey: ["lists", listId] }) !== 1) return;
  void queryClient.invalidateQueries({ queryKey: ["lists", listId] });
  void queryClient.invalidateQueries({ queryKey: ["lists"], exact: true });
}

// True when more changes of this item (or scope) wait behind the one that just
// ended: its answer must not put an older state back over theirs.
export function othersWait(queryClient: QueryClient, id: string) {
  return (
    queryClient.isMutating({
      predicate: (mutation) => subjectOf(mutation) === id,
    }) > 1
  );
}
