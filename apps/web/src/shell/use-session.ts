// Purpose: the React hooks that tell who is logged in.
// Logic: loads the session; a guest counts as nobody, but for their language.
// Exports: `useSession`, used by the account box, the import redirect, the
// settings page, the guest's panel and the keyboard; `useSessionUser`, for the
// language and the live changes.

import { useQuery } from "@tanstack/react-query";
import { getSession } from "../api/auth.ts";

// The key is the one the registration page reads, so the two share one answer.
const useSessionQuery = () =>
  useQuery({ queryKey: ["session"], queryFn: getSession, retry: false });

// The session's user (null for a guest or while it loads, which `loading`
// tells; `known` once an answer came).
export function useSession() {
  const { data, isPending } = useSessionQuery();
  return {
    user: data?.user && !data.user.isAnonymous ? data.user : null,
    loading: isPending,
    known: data !== undefined,
  };
}

// An account or a guest; null with no session, undefined while it loads.
export function useSessionUser() {
  const { data } = useSessionQuery();
  return data && data.user;
}
