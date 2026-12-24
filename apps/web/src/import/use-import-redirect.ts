// Purpose: the React hook that takes a logged-in user to the import, when the
// guest before them left lists.
// Logic: redirects once per login and once per start of the application, so
// leaving the import does not bring the user back to it, but a reload asks
// again. On the pages of a forgotten password it waits for the next page.
// Exports: `useImportRedirect`, used by the app shell.

import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router";
import { useSession } from "../shell/use-session.ts";
import { useImportSummary } from "./use-import.ts";

// The shell's question (ACC-4.8): an account session asks once whether this
// browser's guest has lists to import, and the first answer with lists sends
// the app to /import, replacing the page it opened on. The ref says the answer
// was acted on; it is cleared whenever the session is not an account's, so a
// login, or a logout and a login, asks again. The pages of a forgotten password
// are not replaced: their token is already out of the address.
export function useImportRedirect(): void {
  const { user } = useSession();
  const account = user !== null;
  const summary = useImportSummary(account);
  const navigate = useNavigate();
  const waits = /^\/(forgot-password|reset-password)(\/|$)/.test(
    useLocation().pathname,
  );
  // Stryker disable next-line BooleanLiteral: the session is loading at first, and the effect clears the ref there
  const acted = useRef(false);

  useEffect(() => {
    if (!account) {
      acted.current = false;
      return;
    }
    if (waits || acted.current || summary.isPending) return;
    acted.current = true;
    if (summary.data) void navigate("/import", { replace: true });
  }, [account, waits, summary.isPending, summary.data, navigate]);
}
