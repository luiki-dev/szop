// Purpose: whether the information for guests shows, and whether it is open
// (ACC-7.3).
// Logic: none for an account, before the session is known, and on the pages for
// people without a session. It is open while the browser has no data and Lists
// is empty, until it is closed, the path changes or a change starts; after a log out or a deletion
// that rule starts again. What the user chose is kept in memory only.
// Exports: `useGuestInfo`, for app-shell.tsx, and `GuestInfoState`.

import { useEffect, useState } from "react";
import {
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { NavigationType, useLocation, useNavigationType } from "react-router";
import { isVisitorPath } from "../api/account-marker.ts";
import { getWorkspace } from "../api/auth.ts";
import { useSession } from "./use-session.ts";

export interface GuestInfoState {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

// The last choice. The state alone would be lost when a change of the language
// draws the shell anew.
const choices = new WeakMap<QueryClient, boolean | null>();

export function useGuestInfo(): GuestInfoState | undefined {
  const { user, known } = useSession();
  // Only read: the shell's loader asks on the first load, leaveAccount sets it.
  const { data: workspace } = useQuery({
    queryKey: ["workspace"],
    queryFn: getWorkspace,
    enabled: false,
  });
  const location = useLocation();
  const type = useNavigationType();
  const queryClient = useQueryClient();
  // null: open while the browser has no data.
  const [choice, setChoice] = useState(() => choices.get(queryClient) ?? null);
  useEffect(() => {
    choices.set(queryClient, choice);
  }, [queryClient, choice]);
  const [seen, setSeen] = useState(location);

  // Set while rendering, so the next page is never drawn with the panel first.
  if (seen.key !== location.key) {
    setSeen(location);
    const state = location.state as { guestInfo?: boolean } | null;
    // Back to the entry of a log out is a move like any other.
    if (state?.guestInfo && type !== NavigationType.Pop) setChoice(null);
    else if (seen.pathname !== location.pathname) setChoice(false);
  }
  // The cache's own event: a save quicker than a render would pass
  // useIsMutating by.
  useEffect(
    () =>
      queryClient.getMutationCache().subscribe((event) => {
        if (event.type === "added") setChoice(false);
      }),
    [queryClient],
  );

  if (!known || user || isVisitorPath(location.pathname)) return undefined;
  return {
    open: choice ?? (workspace?.hasWorkspace === false && workspace.empty),
    onOpenChange: setChoice,
  };
}
