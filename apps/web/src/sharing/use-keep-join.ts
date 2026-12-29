// Purpose: keeps the invitation's token on the way from /join to a login or a
// new account (SHR-2.3).
// Logic: watches the address, so every control and shortcut that leads there is
// covered, the shell's own too.
// Exports: `useKeepJoin`, used by the app shell.

import { useEffect, useRef } from "react";
import { useLocation } from "react-router";
import { keepJoin } from "./join-token.ts";

export function useKeepJoin(): void {
  const { pathname } = useLocation();
  const last = useRef(pathname);
  useEffect(() => {
    if (
      /^\/join\/?$/i.test(last.current) &&
      /^\/(login|register)\/?$/i.test(pathname)
    )
      keepJoin();
    last.current = pathname;
  }, [pathname]);
}
