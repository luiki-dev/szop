// Purpose: what happens after a log out and after a deletion: no answer of the
// account stays in memory, and Lists opens empty for a new visitor.
// Logic: removes the marker and an invitation saved for later, stops the
// running loads (a late answer would fill the cache again), sets the guest's
// session, empty lists and a browser without data (for the guest's panel), and
// removes the other answers before the move, so Lists cannot draw from them.
// Exports: `leaveAccount`, for the account box and the two deletions.

import type { Query, QueryClient } from "@tanstack/react-query";
import type { NavigateFunction } from "react-router";
import { forgetAccount } from "../api/account-marker.ts";
import { clearJoin } from "../sharing/join-token.ts";

// The session, the lists and the workspace are set, not removed, so Lists and
// the guest's panel draw at once (NFR-3.4); the health is nobody's.
function accounts({ queryKey: [first, second] }: Query): boolean {
  return !(
    first === "session" ||
    first === "health" ||
    first === "workspace" ||
    (first === "lists" && second === undefined)
  );
}

export async function leaveAccount(
  queryClient: QueryClient,
  navigate: NavigateFunction,
): Promise<void> {
  // Ended on purpose: this tab does not go to /login?ended.
  forgetAccount();
  clearJoin();
  await queryClient.cancelQueries();
  queryClient.setQueryData(["session"], null);
  queryClient.setQueryData(["lists"], []);
  queryClient.setQueryData(["workspace"], {
    lists: 0,
    hasWorkspace: false,
    empty: true,
  });
  queryClient.removeQueries({ predicate: accounts });
  // A page still on screen may load again: that answer is the new visitor's.
  await navigate("/", { state: { guestInfo: true } });
}
