// Purpose: what happens after a log out and after a deletion: no answer of the
// account stays in memory, and Lists opens empty for a new visitor.
// Logic: removes the marker, stops the running loads (a late answer would fill
// the cache again), sets the guest's session and empty lists, and removes the
// other answers before the move, so Lists cannot draw from them.
// Exports: `leaveAccount`, for the account box and the two deletions.

import type { Query, QueryClient } from "@tanstack/react-query";
import type { NavigateFunction } from "react-router";
import { forgetAccount } from "../api/account-marker.ts";

// The session and the lists are set, not removed, so Lists draws at once, with
// no skeleton (NFR-3.4); the health is nobody's.
function accounts({ queryKey: [first, second] }: Query): boolean {
  return !(
    first === "session" ||
    first === "health" ||
    (first === "lists" && second === undefined)
  );
}

export async function leaveAccount(
  queryClient: QueryClient,
  navigate: NavigateFunction,
): Promise<void> {
  // Ended on purpose: this tab does not go to /login?ended.
  forgetAccount();
  await queryClient.cancelQueries();
  queryClient.setQueryData(["session"], null);
  queryClient.setQueryData(["lists"], []);
  queryClient.removeQueries({ predicate: accounts });
  // A page still on screen may load again: that answer is the new visitor's.
  await navigate("/", { state: { guestInfo: true } });
}
