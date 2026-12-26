// Purpose: the React hooks of the saved orders of the categories: the list of
// them, saving, saving over, renaming and deleting one, putting one on lists
// or a template, and loading one into the current order.
// Logic: the saved orders are not written to the cache before the server
// answers (a dialog or the sheet waits for it); a change of an order's users
// asks the server for the lists, the templates and the orders again, since the
// positions of an order the client does not hold decide how a list sorts.
// Putting an order on lists stays pending until the lists and templates are
// read again (or the read fails, or waits for the connection), so what closes
// on success shows them sorted. Load reads the order's positions, sends them
// level by level to the category positions route and writes them into the
// cached catalog; its Undo sends the positions the catalog had, and says so
// when the server refuses it as stale.
// Exports: `useCategoryOrders`, `useSaveOrder`, `useOverwriteOrder`,
// `useRenameOrder`, `useDeleteOrder`, `useAssignOrder` and `useLoadOrder`.

import { t } from "@lingui/core/macro";
import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import {
  levelPositions,
  withSavedOrder,
  type CatalogResponse,
} from "@szop/shared";
import {
  ApiRequestError,
  createCategoryOrder,
  deleteCategoryOrder,
  getCategoryOrder,
  getCategoryOrders,
  putCategoryPositions,
  setListsCategoryOrder,
  updateCategoryOrder,
  updateList,
} from "../api/client.ts";
import { showError, showFailed, toastManager } from "../shell/toasts.tsx";

// The saved orders, for their names and counts. No retries, as for the
// templates.
export function useCategoryOrders(enabled = true) {
  return useQuery({
    queryKey: ["category-orders"],
    queryFn: getCategoryOrders,
    enabled,
    retry: false,
  });
}

// Stryker disable next-line StringLiteral: any value but "online" behaves as "always", so `""` is the same
const networkMode = "always";

// An order's users sort differently after a change of it. Resolves when lists
// and templates are read again, and also when a read fails or,
// offline, waits.
function refreshUsers(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: ["category-orders"] });
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: ["lists"] }),
    queryClient.invalidateQueries({ queryKey: ["templates"] }),
  ]);
}

// Saves the current order under a name; the dialog shows a refusal.
export function useSaveOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createCategoryOrder,
    networkMode,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["category-orders"] });
    },
  });
}

// Saves the current order over a saved one (its users change at once).
export function useOverwriteOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => updateCategoryOrder(id, { overwrite: true }),
    networkMode,
    onSuccess: () => {
      void refreshUsers(queryClient);
    },
    onError: (error) => {
      showFailed(t`The saved order wasn't saved.`, error);
    },
  });
}

export function useRenameOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      updateCategoryOrder(id, { name }),
    networkMode,
    onSuccess: () => {
      void refreshUsers(queryClient);
    },
  });
}

// Its lists and templates go back to the current order.
export function useDeleteOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteCategoryOrder,
    networkMode,
    onSuccess: () => {
      void refreshUsers(queryClient);
    },
    onError: (error) => {
      showFailed(t`The deletion wasn't saved.`, error);
    },
  });
}

// `owners`: list IDs, or one `template/<id>` owner key; `orderId` null puts
// back the current order. One owner goes through its own update route, many
// lists through the batch route.
export function useAssignOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      owners,
      orderId,
    }: {
      owners: string[];
      orderId: string | null;
    }) =>
      owners.length === 1 && owners[0] !== undefined
        ? updateList(owners[0], { categoryOrderId: orderId }).then(
            () => undefined,
          )
        : setListsCategoryOrder(owners, orderId),
    networkMode,
    onSuccess: () => refreshUsers(queryClient),
    onError: (error) => {
      showFailed(t`The categories order wasn't saved.`, error);
    },
  });
}

function writePositions(
  queryClient: QueryClient,
  positions: { id: string; position: number }[],
) {
  const at = new Map(positions.map((p) => [p.id, p.position]));
  queryClient.setQueryData<CatalogResponse>(
    ["catalog"],
    (catalog) =>
      catalog && {
        ...catalog,
        categories: catalog.categories.map((c) => ({
          ...c,
          position: at.get(c.id) ?? c.position,
        })),
      },
  );
}

// CAT-4.2: puts a saved order into the current order, with the toast "Loaded
// «name»" and an Undo that sends the positions the catalog had before.
export function useLoadOrder() {
  const queryClient = useQueryClient();
  const send = async (
    positions: { id: string; position: number }[],
    refused: string,
  ) => {
    try {
      await putCategoryPositions({ positions });
      writePositions(queryClient, positions);
      return true;
    } catch (error) {
      if (error instanceof ApiRequestError && error.code === "order_stale")
        showError(refused);
      else showFailed(t`The order wasn't saved.`, error);
      void queryClient.invalidateQueries({ queryKey: ["catalog"] });
      return false;
    }
  };
  return useMutation({
    mutationFn: async ({ id, name }: { id: string; name: string }) => {
      const catalog = queryClient.getQueryData<CatalogResponse>(["catalog"]);
      const saved = await getCategoryOrder(id);
      const categories = catalog?.categories ?? [];
      const before = categories.map((c) => ({
        id: c.id,
        position: c.position,
      }));
      const next = levelPositions(
        withSavedOrder(
          categories,
          Object.fromEntries(saved.positions.map((p) => [p.id, p.position])),
        ),
      );
      if (
        !(await send(next, t`The categories changed, so this can't be loaded.`))
      ) {
        return;
      }
      toastManager.add({
        description: t`Loaded «${name}»`,
        actionProps: {
          children: t`Undo`,
          onClick: () => {
            void send(
              before,
              t`The categories changed, so this can't be undone.`,
            );
          },
        },
      });
    },
    networkMode,
    onError: (error) => {
      showFailed(t`The order wasn't saved.`, error);
    },
  });
}
