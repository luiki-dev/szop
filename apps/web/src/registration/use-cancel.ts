// Purpose: decides where Cancel leads from the login and registration pages:
// back to the page the user came from.
// Logic: remembers the last page that is not a part of that journey.
// Exports: `useRememberOrigin` (used by the app shell), `useCancel` (used by
// the pages), `journey` (the paths that belong to it) and `resetOrigin` (for
// the test setup).

import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router";

// The pages of the registration and login journey: Cancel on any of them
// leaves it, to the last page outside it.
export const journey: readonly string[] = [
  "/register",
  "/register/sent",
  "/register/resend",
  "/login",
  "/forgot-password",
  "/forgot-password/sent",
  "/reset-password",
  // Not a journey page, but not a page to go back to: its token is spent.
  "/verify",
];

// Lists when the journey is all the browser has opened (a reload, or a page
// opened directly, such as /login?confirmed from another tab).
const lists = "/";
let origin = lists;

// Tests only: the variable outlives a test's router.
export function resetOrigin(): void {
  origin = lists;
}

// Called once, in AppShell, which stays mounted across every navigation.
export function useRememberOrigin(): void {
  const { pathname, search } = useLocation();
  useEffect(() => {
    if (!journey.includes(pathname)) origin = pathname + search;
  }, [pathname, search]);
}

export function useCancel(): () => void {
  const navigate = useNavigate();
  return () => {
    void navigate(origin);
  };
}
