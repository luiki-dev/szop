// Purpose: the React hooks that tie the app's language to the user.
// Logic: a choice shows at once, and one that is not saved gives the screen
// back its old language, unless a later choice is already on it. A user who was
// not here a moment ago (the start, a login) brings their own language; a later
// answer about the same user changes nothing. Taking the user's language waits
// while a page for people without a session is open, which the change would
// empty. A saved choice is also written into the session already loaded, which
// the app may read again. The catalog of a visitor comes in the app's language,
// so it is asked for anew.
// Exports: `useSaveLanguage` and its `languageMutation` key, for the Language
// card; `useSessionLanguage`, for the app shell.

import { useEffect } from "react";
import { t } from "@lingui/core/macro";
import {
  useMutation,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { useLocation } from "react-router";
import type { Language } from "@szop/shared";
import { isVisitorPath } from "../api/account-marker.ts";
import { type getSession, updateLanguage } from "../api/auth.ts";
import { passOn } from "../lib/pass-on.ts";
import { showFailed } from "../shell/toasts.tsx";
import { useSessionUser } from "../shell/use-session.ts";
import { currentLanguage, switchLanguage } from "./language.ts";

const scope = "language";
export const languageMutation = [scope];

async function change(queryClient: QueryClient, language: Language) {
  await switchLanguage(language);
  void queryClient.invalidateQueries({ queryKey: ["catalog"] });
}

export function useSaveLanguage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: updateLanguage,
    // Stryker disable next-line StringLiteral: any value but "online" behaves as "always", so `""` is the same
    networkMode: "always",
    mutationKey: languageMutation,
    scope: { id: scope },
    onSuccess: async (_, language) => {
      const key = ["session"];
      type Session = Awaited<ReturnType<typeof getSession>>;
      if (!queryClient.getQueryData<Session>(key)?.user) return;
      // One on its way may still carry the old language.
      await queryClient.cancelQueries({ queryKey: key });
      queryClient.setQueryData<Session>(
        key,
        (session) =>
          session && { ...session, user: { ...session.user, language } },
      );
    },
    onMutate: async (language) => {
      const previous = currentLanguage();
      await change(queryClient, language);
      return { previous };
    },
    // No context: the texts did not load, and nothing changed.
    onError: async (error, language, context) => {
      if (context) {
        passOn(queryClient, scope, context.previous);
        if (currentLanguage() === language)
          await change(queryClient, context.previous).catch(() => {
            // The old texts do not load either: the new language stays.
          });
      }
      showFailed(t`The language wasn't changed.`, error);
    },
  });
}

// The user whose language the app has taken. Not a ref: the change of the
// language draws the shell anew.
const taken = new WeakMap<QueryClient, string>();

export function useSessionLanguage(): void {
  const queryClient = useQueryClient();
  const user = useSessionUser();
  const waits = isVisitorPath(useLocation().pathname);
  const email = user?.email;
  const language = user?.language;

  useEffect(() => {
    if (user === null) taken.delete(queryClient);
    if (waits || !email || taken.get(queryClient) === email) return;
    taken.set(queryClient, email);
    if (language && language !== currentLanguage())
      change(queryClient, language).catch(() => {
        // The texts did not load: the next start asks again.
      });
  }, [queryClient, user, waits, email, language]);
}
