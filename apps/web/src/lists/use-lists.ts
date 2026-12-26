// Purpose: the React hooks that load and change the shopping lists.
// Logic: keep the cached overview and the cached single lists in step after
// each change. A failed rename puts back the last name the server is known to
// hold (pass-on.ts).
// Exports: `useLists`, `useList`, `useCreateList`, `useRenameList`,
// `useDeleteLists`, `useArchiveLists`, `useUnarchiveLists`, used by the list
// pages and dialogs.

import { plural, t } from "@lingui/core/macro";
import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import type { List, ListWithItems } from "@szop/shared";
import {
  ApiRequestError,
  archiveLists,
  createList,
  deleteList,
  deleteLists,
  getList,
  getLists,
  renameList,
  unarchiveLists,
} from "../api/client.ts";
import { passOn } from "../lib/pass-on.ts";
import {
  showFailed,
  showNotice,
  showNotSaved,
  toastManager,
} from "../shell/toasts.tsx";
import { othersWait, refetchIfLast } from "./use-items.ts";

// No retries: the error card's "Try again" is the retry. A failed create or
// delete passes its isError as `enabled`: turning the observer on refetches
// the stale lists, to see whether the change was applied after all.
export function useLists(enabled = true) {
  return useQuery({
    queryKey: ["lists"],
    queryFn: getLists,
    enabled,
    retry: false,
  });
}

export function useList(id: string, enabled = true) {
  return useQuery({
    queryKey: ["lists", id],
    queryFn: () => getList(id),
    enabled,
    retry: false,
  });
}

// The list is known now: keep it for its screen (its items stay; a new list
// has none), refresh the lists page. `fields` is what the answer may write over
// a list already cached.
function remember(
  queryClient: QueryClient,
  list: List,
  fields: Partial<List> = list,
) {
  queryClient.setQueryData<ListWithItems>(["lists", list.id], (old) => ({
    items: [],
    categoryOrder: null,
    ...(old ?? list),
    ...fields,
  }));
  return queryClient.invalidateQueries({ queryKey: ["lists"], exact: true });
}

// networkMode "always": offline the write fails at once (`send`), so an error
// comes back to show, not a silent pause.
export function useCreateList() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createList,
    // Stryker disable next-line StringLiteral: any value but "online" behaves as "always", so `""` is the same
    networkMode: "always",
    onSuccess: (list) => {
      // The lists page, reached by Back, must not draw the old (empty) lists
      // while the refetch runs (NFR-3.4). Lists never loaded stay unknown.
      queryClient.setQueryData<List[]>(
        ["lists"],
        (lists) =>
          lists && [list, ...lists.filter((one) => one.id !== list.id)],
      );
      return remember(queryClient, list);
    },
  });
}

// Optimistic, as an item's change (ADR 0073, decision 4): the new name shows
// at once; a failure puts the old name back and shows the error toast. Renames
// run one after the other, and only the last answer writes the list.
export function useRenameList(id: string) {
  const queryClient = useQueryClient();
  const key = ["lists", id];
  const scope = `name-${id}`;
  const setName = (name: string | undefined) => {
    // Stryker disable next-line ConditionalExpression: undefined comes only with no cached list, where setQueryData's updater leaves the cache alone
    if (name === undefined) return;
    queryClient.setQueryData<ListWithItems>(
      key,
      (list) => list && { ...list, name },
    );
  };
  return useMutation({
    mutationFn: (name: string) => renameList(id, name),
    // Stryker disable next-line StringLiteral: any value but "online" behaves as "always", so `""` is the same
    networkMode: "always",
    scope: { id: scope },
    mutationKey: key,
    onMutate: async (name: string) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<ListWithItems>(key)?.name;
      setName(name);
      return { previous };
    },
    // Only the name: the answer's sort setting may be older than one on its
    // way.
    onSuccess: (list) => {
      const { name, createdAt } = list;
      if (!othersWait(queryClient, scope))
        return remember(queryClient, list, { name, createdAt });
    },
    // The answer may have been lost on its way: the refetches ask what the
    // server holds (NET-1.5).
    onError: (error, name, context) => {
      // Stryker disable next-line OptionalChaining: onMutate always returns a context; the `?` only guards a failed onMutate
      const previous = context?.previous;
      setName(previous);
      passOn(queryClient, scope, previous);
      showNotSaved(name, error);
      void queryClient.invalidateQueries({ queryKey: ["lists"], exact: true });
    },
    onSettled: () => {
      refetchIfLast(queryClient, id);
    },
  });
}

// A list that is already gone (404) is what the user asked for.
async function remove(ids: string[]) {
  if (ids.length > 1) return deleteLists(ids);
  try {
    // Stryker disable next-line StringLiteral: ids has at least one entry
    await deleteList(ids[0] ?? "");
  } catch (error) {
    if (!(error instanceof ApiRequestError && error.status === 404))
      throw error;
  }
}

export function useDeleteLists() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: remove,
    // Stryker disable next-line StringLiteral: any value but "online" behaves as "always", so `""` is the same
    networkMode: "always",
    onSuccess: (_, ids) => {
      // Inactive only: the list's screen still observes its list until the
      // navigation lands (it removes its own entry then, see ListPage).
      for (const id of ids)
        queryClient.removeQueries({
          queryKey: ["lists", id],
          type: "inactive",
        });
      // The deleted lists leave the cache at once, so they do not flash back;
      // the refetch runs in the background (awaiting it would keep the dialog
      // open and its Delete button busy).
      queryClient.setQueryData<List[]>(["lists"], (lists) =>
        lists?.filter((list) => !ids.includes(list.id)),
      );
      void queryClient.invalidateQueries({ queryKey: ["lists"], exact: true });
    },
  });
}

type Archived = { id: string; archivedAt: string | null };

// The lists' new archive state, in the overview and in each list's own entry.
function markArchived(queryClient: QueryClient, changes: Archived[]) {
  queryClient.setQueryData<List[]>(["lists"], (lists) =>
    lists?.map((list) => {
      const change = changes.find((one) => one.id === list.id);
      return change ? { ...list, archivedAt: change.archivedAt } : list;
    }),
  );
  for (const { id, archivedAt } of changes)
    queryClient.setQueryData<ListWithItems>(
      ["lists", id],
      (list) => list && { ...list, archivedAt },
    );
  void queryClient.invalidateQueries({ queryKey: ["lists"], exact: true });
}

// A toast with Undo for 10 seconds (LST-3.1); a failed Undo says so.
function showUndo(description: string, undo: () => Promise<void>) {
  const id = toastManager.add({
    description,
    actionProps: {
      children: t`Undo`,
      onClick: () => {
        toastManager.close(id);
        undo().catch((error: unknown) => {
          showFailed(t`Undo wasn't saved.`, error);
        });
      },
    },
  });
}

const unarchivedText = (count: number) =>
  plural(count, {
    1: "List unarchived",
    one: "# list unarchived",
    other: "# lists unarchived",
  });

export function useArchiveLists() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) => archiveLists(ids.map((id) => ({ id }))),
    // Stryker disable next-line StringLiteral: any value but "online" behaves as "always", so `""` is the same
    networkMode: "always",
    onSuccess: (_, ids) => {
      markArchived(
        queryClient,
        ids.map((id) => ({ id, archivedAt: new Date().toISOString() })),
      );
      const text = plural(ids.length, {
        1: "List archived",
        one: "# list archived",
        other: "# lists archived",
      });
      showUndo(text, async () => {
        await unarchiveLists(ids);
        markArchived(
          queryClient,
          ids.map((id) => ({ id, archivedAt: null })),
        );
      });
    },
    onError: (error) => {
      showFailed(t`Archive wasn't saved.`, error);
    },
  });
}

// Undo sends each list's earlier archive date, so it returns to its place in
// the Archive (LST-3.2). Inside the list, `undo: false`: it stays open, so
// there is nothing to undo (spec 1.4 point 3).
export function useUnarchiveLists({ undo = true } = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) => unarchiveLists(ids),
    // Stryker disable next-line StringLiteral: any value but "online" behaves as "always", so `""` is the same
    networkMode: "always",
    onMutate: (ids) => {
      // Stryker disable next-line ArrayDeclaration: a stand-in list has no ID, so `find` misses it as it misses in `[]`
      const overview = queryClient.getQueryData<List[]>(["lists"]) ?? [];
      const earlier: { id: string; archivedAt: string }[] = [];
      for (const id of ids) {
        const archivedAt = overview.find((list) => list.id === id)?.archivedAt;
        // Stryker disable next-line ConditionalExpression: only archived lists can be unarchived, so the date is there
        if (archivedAt) earlier.push({ id, archivedAt });
      }
      return { earlier };
    },
    onSuccess: (_, ids, { earlier }) => {
      markArchived(
        queryClient,
        ids.map((id) => ({ id, archivedAt: null })),
      );
      if (!undo) {
        showNotice(unarchivedText(ids.length));
        return;
      }
      showUndo(unarchivedText(ids.length), async () => {
        await archiveLists(earlier);
        markArchived(queryClient, earlier);
      });
    },
    onError: (error) => {
      showFailed(t`Unarchive wasn't saved.`, error);
    },
  });
}
