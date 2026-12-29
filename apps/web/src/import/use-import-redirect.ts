// Purpose: the React hook that takes a logged-in user to the import, when the
// guest before them left lists.
// Logic: redirects once per login and once per start of the application, so
// leaving the import does not bring the user back to it, but a reload asks
// again. It waits on the pages of a forgotten password and at /join, and at the
// login and the confirmation while an invitation is kept.
// Exports: `useImportRedirect`, used by the app shell.

import { useEffect } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useLocation, useNavigate } from "react-router";
import { useSession } from "../shell/use-session.ts";
import { joinKept } from "../sharing/join-token.ts";
import { useImportSummary } from "./use-import.ts";

// The applications that acted on their answer. Not a ref: a change of the
// language draws the shell anew, and that is no new start.
const acted = new WeakSet<QueryClient>();

// The shell's question (ACC-4.8): an account session asks once whether this
// browser's guest has lists to import, and the first answer with lists sends
// the app to /import, replacing the page it opened on. `acted` is cleared
// whenever the session is not an account's, so a login, or a logout and a
// login, asks again. The pages of a forgotten password are not replaced: their
// token is already out of the address. An invitation is joined first, and one
// left behind holds nothing back elsewhere.
export function useImportRedirect(): void {
  const { user } = useSession();
  const account = user !== null;
  const summary = useImportSummary(account);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const waits =
    /^\/(forgot-password|reset-password|join)(\/|$)/i.test(pathname) ||
    // The join page's file may load longer than the question's answer.
    (/^\/(login|verify)(\/|$)/i.test(pathname) && joinKept());
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!account) {
      acted.delete(queryClient);
      return;
    }
    if (waits || acted.has(queryClient) || summary.isPending) return;
    acted.add(queryClient);
    if (summary.data) void navigate("/import", { replace: true });
  }, [queryClient, account, waits, summary.isPending, summary.data, navigate]);
}
