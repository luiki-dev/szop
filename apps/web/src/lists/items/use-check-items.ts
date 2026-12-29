// Purpose: the React hook that sets the checked time of many items at once.
// Logic: writes the new times into the list's cache at once and sends one
// request; the calls of a list go one after another, so an Undo follows the
// call it undoes. A refusal puts back the last times the server is known to
// hold (pass-on.ts) and reaches the caller, which says it. The last change of
// the list to settle loads the list again.
// Exports: `useCheckItems`, used by "Put all back" and its Undo.

import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { CheckItems, ListItem, ListWithItems } from "@szop/shared";
import { checkItems } from "../../api/client.ts";
import { passOnEach } from "../../lib/pass-on.ts";
import { othersWait, refetchIfLast } from "../last-change.ts";

export function useCheckItems(listId: string) {
  const queryClient = useQueryClient();
  const key = ["lists", listId];
  const scope = `check-items-${listId}`;
  // Only the items sent change: another item's change in flight keeps its state.
  const setTimes = (times: Map<string, string | null>) => {
    queryClient.setQueryData<ListWithItems>(
      key,
      (list) =>
        list && {
          ...list,
          items: list.items.map((item) =>
            times.has(item.id)
              ? {
                  ...item,
                  checkedAt: times.get(item.id) ?? null,
                  checkedBy: null,
                }
              : item,
          ),
        },
    );
  };
  return useMutation({
    mutationFn: (body: CheckItems) => checkItems(listId, body),
    // Stryker disable next-line StringLiteral: any value but "online" behaves as "always", so `""` is the same
    networkMode: "always",
    scope: { id: scope },
    mutationKey: key,
    onMutate: async (body: CheckItems) => {
      await queryClient.cancelQueries({ queryKey: key });
      const sent = new Set(body.items.map((one) => one.id));
      const previous = new Map(
        (queryClient.getQueryData<ListWithItems>(key)?.items ?? [])
          .filter((item) => sent.has(item.id))
          .map((item) => [item.id, item.checkedAt]),
      );
      setTimes(new Map(body.items.map((one) => [one.id, one.checkedAt])));
      return { previous };
    },
    onSuccess: (answered: ListItem[]) => {
      if (othersWait(queryClient, scope)) return;
      queryClient.setQueryData<ListWithItems>(
        key,
        (list) =>
          list && {
            ...list,
            items: list.items.map(
              (item) => answered.find((one) => one.id === item.id) ?? item,
            ),
          },
      );
    },
    onError: (_, __, context) => {
      // Stryker disable next-line ConditionalExpression: onMutate always returns a context; the check only guards a failed onMutate
      if (!context) return;
      setTimes(context.previous);
      passOnEach(queryClient, scope, context.previous);
    },
    onSettled: () => {
      refetchIfLast(queryClient, listId);
    },
  });
}
