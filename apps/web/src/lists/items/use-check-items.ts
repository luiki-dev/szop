// Purpose: the React hook that sets the checked time of many items at once.
// Logic: sends one request and, on the answer, writes the answered items into
// the list's cache; a refusal reaches the caller, which says it. The last
// change of the list to settle loads the list again.
// Exports: `useCheckItems`, used by "Put all back" and its Undo.

import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { CheckItems, ListWithItems } from "@szop/shared";
import { checkItems } from "../../api/client.ts";
import { refetchIfLast } from "../use-items.ts";

export function useCheckItems(listId: string) {
  const queryClient = useQueryClient();
  const key = ["lists", listId];
  return useMutation({
    mutationFn: (body: CheckItems) => checkItems(listId, body),
    // Stryker disable next-line StringLiteral: any value but "online" behaves as "always", so `""` is the same
    networkMode: "always",
    mutationKey: key,
    onSuccess: async (answered) => {
      await queryClient.cancelQueries({ queryKey: key });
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
    onSettled: () => {
      refetchIfLast(queryClient, listId);
    },
  });
}
