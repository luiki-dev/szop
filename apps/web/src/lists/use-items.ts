// Purpose: the React hooks that change the items of a list.
// Logic: show the change at once, send it in order with the list's other
// changes, and on a failure put the old value back and tell the user: the last
// state the server is known to hold, also when changes waiting behind each
// other fail (pass-on.ts). An add that fails takes the item's waiting updates
// with it, and one refused by the quota all its waiting changes. The list is
// loaded again only when the last change has finished.
// `useAddItems` is the exception: the catalog browser's batch waits for the
// answer and then writes the answered items into the list. A template has no
// increase route: its Increase sends the quantity the screen already shows.
// Exports:
// - `useAddItem`, `useUpdateItem`, `useIncreaseItem`, `useRemoveItem`,
//   `useRestoreItem`: one change each, for the parts of the list page
// - `useAddItems`: the catalog browser's batch
// - `useSortByCategory`, `useSetCurrency`: the settings of a list or template,
//   which hold no screen

import { t } from "@lingui/core/macro";
import {
  useMutation,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import {
  increased,
  itemLimits,
  type CreateItem,
  type CreateItems,
  type List,
  type ListItem,
  type ListWithItems,
  type UpdateItem,
} from "@szop/shared";
import {
  ApiRequestError,
  createItem,
  createItems,
  deleteItem,
  increaseItem,
  isTemplateOwner,
  updateItem,
  updateList,
} from "../api/client.ts";
import { passOn } from "../lib/pass-on.ts";
import { othersWait, refetchIfLast } from "./last-change.ts";
import { showError, showFailed, showNotSaved } from "../shell/toasts.tsx";

// Every change shows on the screen at once (onMutate), is sent in the order
// made (one mutation scope per list, so TanStack Query runs the list's changes
// one after the other: room made by a remove is there when the next add
// arrives, LIM-3.1), and goes back, with a toast, when the server refuses
// it. Only the changed item goes back: another item's change in flight keeps
// its state. The cache holds the list with its items (ADR 0071).
const listKey = (listId: string) => ["lists", listId];

type Items = (items: ListItem[]) => ListItem[];

function writeItems(queryClient: QueryClient, listId: string, change: Items) {
  queryClient.setQueryData<ListWithItems>(
    listKey(listId),
    (list) => list && { ...list, items: change(list.items) },
  );
}

// What an item's change is: how the list shows it, and what its name is in
// the failure toast.
interface Change<Variables, Answer> {
  kind: "add" | "update" | "remove";
  send: (variables: Variables) => Promise<Answer>;
  apply: (items: ListItem[], variables: Variables) => ListItem[];
  name: (variables: Variables, previous: ListItem | undefined) => string;
  // True when the screen shows this failure itself, so no toast.
  shown?: (error: Error, variables: Variables) => boolean;
}

function useItemMutation<Variables, Answer extends ListItem | undefined>(
  listId: string,
  itemId: string,
  change: Change<Variables, Answer>,
  // A refused add: true when the screen showed the reason, so no toast.
  onRefused?: (name: string, message: string) => boolean,
  onFailed?: () => void,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: change.send,
    // Stryker disable next-line StringLiteral: any value but "online" behaves as "always", so `""` is the same
    networkMode: "always",
    scope: { id: `list-${listId}` },
    meta: { kind: change.kind, itemId },
    mutationKey: listKey(listId),
    onMutate: async (variables: Variables) => {
      await queryClient.cancelQueries({ queryKey: listKey(listId) });
      const items =
        // Stryker disable next-line ArrayDeclaration: a stand-in item has another ID, so `find` misses it as it misses in `[]`
        queryClient.getQueryData<ListWithItems>(listKey(listId))?.items ?? [];
      const previous = items.find((item) => item.id === itemId);
      writeItems(queryClient, listId, (current) =>
        change.apply(current, variables),
      );
      return { previous };
    },
    onSuccess: (answer) => {
      if (!answer) return;
      if (othersWait(queryClient, itemId)) {
        passOn(queryClient, itemId, answer);
        return;
      }
      writeItems(queryClient, listId, (items) =>
        items.map((item) => (item.id === answer.id ? answer : item)),
      );
    },
    onError: (error, variables, context) => {
      // Stryker disable next-line OptionalChaining: onMutate always returns a context; the `?` only guards a failed onMutate
      const previous = context?.previous;
      if (previous) passOn(queryClient, itemId, previous);
      writeItems(queryClient, listId, (items) => {
        const rest = items.filter((item) => item.id !== itemId);
        if (!previous) return rest;
        // In place when still there; else by ID, which is the list's order.
        if (rest.length < items.length)
          return items.map((item) => (item.id === itemId ? previous : item));
        // Gone meanwhile (a failed add, say): only a failed removal brings it
        // back.
        if (change.kind !== "remove") return rest;
        // Stryker disable next-line EqualityOperator: `rest` never holds itemId, so `>=` finds the same place
        const at = rest.findIndex((item) => item.id > itemId);
        return rest.toSpliced(at < 0 ? rest.length : at, 0, previous);
      });
      const name = change.name(variables, previous);
      const quota =
        error instanceof ApiRequestError &&
        error.code === "quota_exceeded" &&
        error.message !== "";
      // The item is off the screen again: an update sent now would fail too and
      // bring it back. A remove still goes, since the server may hold the item
      // when only the answer was lost; after the quota's refusal it does not.
      if (change.kind === "add") {
        const mutations = queryClient.getMutationCache();
        for (const waiting of mutations.getAll()) {
          if (waiting.meta?.itemId !== itemId || !waiting.state.isPaused)
            continue;
          if (!quota && waiting.meta.kind !== "update") break;
          mutations.remove(waiting);
        }
      }
      onFailed?.();
      if (quota && onRefused?.(name, error.message)) return;
      if (change.shown?.(error, variables)) return;
      // Trying again would not help: another person removed it.
      const gone =
        error instanceof ApiRequestError && error.code === "not_found";
      if (gone && change.kind !== "add")
        showError(
          `${t`${name} wasn't saved.`} ${t`This item is no longer on the list`}.`,
        );
      else showNotSaved(name, error);
    },
    onSettled: () => {
      refetchIfLast(queryClient, listId);
    },
  });
}

// A full list shows no row before the answer: the server would refuse it, and
// the row would flash. If the server takes it, the refetch brings the row.
const withItem = (items: ListItem[], item: ListItem) =>
  items.length < itemLimits.perList ? [...items, item] : items;

export function useAddItem(
  listId: string,
  itemId: string,
  onRefused?: (name: string, message: string) => boolean,
  // Any failure, the refusals included.
  onFailed?: () => void,
) {
  return useItemMutation<Omit<CreateItem, "id">, ListItem>(
    listId,
    itemId,
    {
      kind: "add",
      send: (fields) => createItem(listId, { id: itemId, ...fields }),
      apply: (items, fields) =>
        withItem(items, {
          id: itemId,
          quantity: null,
          unitId: null,
          price: null,
          categoryId: null,
          note: null,
          checkedAt: null,
          checkedBy: null,
          ...fields,
          unitLabel: fields.unitLabel ?? null,
        }),
      name: ({ name }) => name,
    },
    onRefused,
    onFailed,
  );
}

// The catalog browser's batch: not optimistic, since the page waits for the
// answer. On success the answered items go into the cached list (once each),
// after a refetch in flight is cancelled so its older answer cannot take them
// out again.
export function useAddItems(listId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateItems) => createItems(listId, body),
    // The browser goes back to the list by itself: a waiting Esc would go back
    // once more.
    meta: { leaves: true },
    // Stryker disable next-line StringLiteral: any value but "online" behaves as "always", so `""` is the same
    networkMode: "always",
    mutationKey: listKey(listId),
    onSuccess: async (added) => {
      await queryClient.cancelQueries({ queryKey: listKey(listId) });
      writeItems(queryClient, listId, (items) => [
        ...items,
        ...added.filter((one) => !items.some((item) => item.id === one.id)),
      ]);
    },
    // A lost answer may have been stored, a deleted list answers 404, and an
    // item's change that failed beside this batch left its reload to the last
    // one: only the server's word settles them.
    onSettled: () => {
      refetchIfLast(queryClient, listId);
    },
  });
}

export function useUpdateItem(
  listId: string,
  itemId: string,
  shown?: Change<UpdateItem, ListItem>["shown"],
) {
  const queryClient = useQueryClient();
  return useItemMutation<UpdateItem, ListItem>(listId, itemId, {
    kind: "update",
    shown,
    send: (changes) => updateItem(listId, itemId, changes),
    apply: (items, { checked, ...fields }) => {
      // Who I am on the list: the box I tick is mine before the answer.
      const me = queryClient
        .getQueryData<ListWithItems>(listKey(listId))
        ?.people.find((person) => person.you)?.id;
      // The server's alone: the text a new note was written from.
      delete fields.noteBase;
      return items.map((item) =>
        item.id === itemId
          ? {
              ...item,
              ...fields,
              // Sending a unit or "no unit" clears the label, as the API does (UNT-1.3).
              ...(fields.unitId === undefined ? {} : { unitLabel: null }),
              // The browser's now stands in until the answer brings the server's.
              ...(checked === undefined
                ? {}
                : {
                    checkedAt: checked ? new Date().toISOString() : null,
                    checkedBy: checked ? (me ?? null) : null,
                  }),
            }
          : item,
      );
    },
    // Stryker disable next-line StringLiteral: an update starts from an item shown in the list, so `previous` is never missing
    // Stryker disable next-line OptionalChaining: same, `previous` is never missing
    name: (changes, previous) => changes.name ?? previous?.name ?? "",
  });
}

// The step is sent, not the new total, so two increases at once both count.
export function useIncreaseItem(listId: string, itemId: string) {
  const queryClient = useQueryClient();
  return useItemMutation<number, ListItem>(listId, itemId, {
    kind: "update",
    // A template has no increase route: it sends the quantity the screen
    // already shows, which also covers two increases at once.
    send: (by) =>
      isTemplateOwner(listId)
        ? updateItem(listId, itemId, {
            // Stryker disable next-line OptionalChaining: the item is on the screen, so the cache holds it
            quantity: queryClient
              .getQueryData<ListWithItems>(listKey(listId))
              ?.items.find((item) => item.id === itemId)?.quantity,
          })
        : increaseItem(listId, itemId, by),
    apply: (items, by) =>
      items.map((item) =>
        item.id === itemId
          ? {
              ...item,
              // The server stops at the largest quantity too.
              quantity: Math.min(
                increased(item.quantity, by),
                itemLimits.quantity.max,
              ),
            }
          : item,
      ),
    // Stryker disable next-line StringLiteral: an increase starts from an item shown in the list, so `previous` is never missing
    // Stryker disable next-line OptionalChaining: same, `previous` is never missing
    name: (_, previous) => previous?.name ?? "",
  });
}

export function useRemoveItem(listId: string, itemId: string) {
  // eslint-disable-next-line @typescript-eslint/no-invalid-void-type -- `mutate()` takes no argument only when the variables are void
  return useItemMutation<void, undefined>(listId, itemId, {
    kind: "remove",
    send: async () => {
      await deleteItem(listId, itemId);
      return undefined;
    },
    apply: (items) => items.filter((item) => item.id !== itemId),
    // Stryker disable next-line StringLiteral: a remove starts from an item shown in the list, so `previous` is never missing
    // Stryker disable next-line OptionalChaining: same, `previous` is never missing
    name: (_, previous) => previous?.name ?? "",
  });
}

// Undo: a create with every field.
export function useRestoreItem(listId: string, itemId: string) {
  return useItemMutation<ListItem, ListItem>(listId, itemId, {
    kind: "add",
    send: (item) => createItem(listId, item),
    apply: withItem,
    name: (item) => item.name,
  });
}

export function useSortByCategory(listId: string) {
  return useListSetting(
    listId,
    "sortByCategory",
    () => t`Sorting wasn't saved.`,
  );
}

export function useSetCurrency(listId: string) {
  return useListSetting(
    listId,
    "currency",
    () => t`The currency wasn't saved.`,
  );
}

// One setting of the list or template: shown at once, put back when refused.
function useListSetting<Field extends "sortByCategory" | "currency">(
  listId: string,
  field: Field,
  failure: () => string,
) {
  const queryClient = useQueryClient();
  const scope = `list-${listId}`;
  const write = (value: List[Field] | undefined) => {
    // Stryker disable next-line ConditionalExpression: only `if (false)` survives (the `true` variant is killed): undefined comes only with no cached list, where setQueryData's updater leaves the cache alone
    if (value === undefined) return;
    queryClient.setQueryData<ListWithItems>(
      listKey(listId),
      (list) => list && { ...list, [field]: value },
    );
  };
  return useMutation({
    mutationFn: (value: List[Field]) => updateList(listId, { [field]: value }),
    // Stryker disable next-line StringLiteral: any value but "online" behaves as "always", so `""` is the same
    networkMode: "always",
    scope: { id: scope },
    mutationKey: listKey(listId),
    meta: { mayLeave: true },
    onMutate: async (value: List[Field]) => {
      await queryClient.cancelQueries({ queryKey: listKey(listId) });
      // Stryker disable next-line OptionalChaining: a setting is changed from a list on the screen, so it is cached
      const previous = queryClient.getQueryData<ListWithItems>(
        listKey(listId),
      )?.[field];
      write(value);
      return { previous };
    },
    onSuccess: (list) => {
      if (!othersWait(queryClient, scope)) write(list[field]);
    },
    onError: (_, __, context) => {
      // Stryker disable next-line OptionalChaining: onMutate always returns a context; the `?` only guards a failed onMutate
      const previous = context?.previous;
      write(previous);
      passOn(queryClient, scope, previous);
      showFailed(failure());
    },
    onSettled: () => {
      refetchIfLast(queryClient, listId);
    },
  });
}
