// Purpose: the data of a list's sharing window, and what is said when a change
// of it is refused.
// Logic: the owner's data is asked for at every opening. After a change, a
// failed one too, it is asked for again, and so are Lists, the open list and
// the contacts.
// A refusal with its own words gives the server's message.
// Exports: `useSharing`, `whyNot` and `levelName`, for the sharing window, and
// `nameOf`, how a person is called there and in the cart.

import { t } from "@lingui/core/macro";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { ListRole, Person } from "@szop/shared";
import {
  ApiRequestError,
  getSharing,
  refusalText,
  withAdvice,
} from "../api/client.ts";

export function useSharing(listId: string, enabled = true) {
  const client = useQueryClient();
  // Not under ["lists", id]: the list's own page would ask for it too.
  const key = ["sharing", listId];
  const query = useQuery({
    queryKey: key,
    queryFn: () => getSharing(listId),
    enabled,
    gcTime: 0,
    // Offline it fails rather than waits.
    networkMode: "always",
    retry: false,
  });
  const change = async <T>(send: () => Promise<T>): Promise<T> => {
    try {
      return await send();
    } finally {
      // Not awaited: the lists behind the window may load after it.
      void client.invalidateQueries({ queryKey: ["lists"] });
      void client.invalidateQueries({ queryKey: ["contacts"] });
      await client.invalidateQueries({ queryKey: key });
    }
  };
  return { query, change };
}

// Codes whose message is the server's own, in the user's language.
const worded = [
  "list_full",
  "invitation_not_sent",
  "too_many_requests",
  "account_required",
];

export function whyNot(error: unknown, sentence: string): string {
  if (error instanceof ApiRequestError && worded.includes(error.code ?? ""))
    return error.message;
  return (
    refusalText(error, t`Not saved. Try again in a few minutes.`) ??
    withAdvice(sentence, error as Error)
  );
}

export const levelName = (role: ListRole) =>
  role === "shopper" ? t`Can shop` : t`Can edit`;

// A guest has no name: "Guest 1" (SHR-2.3).
export const nameOf = (person: Pick<Person, "name" | "guestNumber">) => {
  const number = String(person.guestNumber ?? 1);
  return person.name ?? t`Guest ${number}`;
};
