// Purpose: the React hook that tells who is logged in.
// Logic: loads the session; a guest counts as nobody.
// Exports: `useSession`, used by the account box, the import redirect, the
// settings page and the guest's panel.

import { useQuery } from "@tanstack/react-query";
import { getSession } from "../api/auth.ts";

// The session's user (null for a guest or while it loads, which `loading`
// tells; `known` once an answer came). The key is the one the registration
// page reads, so the two share one answer.
export function useSession() {
  const { data, isPending } = useQuery({
    queryKey: ["session"],
    queryFn: getSession,
    retry: false,
  });
  return {
    user: data?.user && !data.user.isAnonymous ? data.user : null,
    loading: isPending,
    known: data !== undefined,
  };
}
