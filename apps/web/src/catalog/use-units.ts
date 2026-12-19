// Purpose: the React hooks that save and remove catalog units.
// Logic: a save waits for the server's answer and writes it into the cached
// catalog, which keeps the units in alphabetical order, and shows no toast:
// the form says why it was refused. A removal shows at once and, when the
// server refuses, puts the unit back and tells the user. A removed unit
// leaves a label on the items that had it, so the lists' items are loaded
// again. The last write to settle asks the server for the catalog.
// Exports: `useSaveUnit` and `useRemoveUnit` (the Units page's).

import {
  useMutation,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import {
  compareNames,
  type CatalogResponse,
  type CatalogUnit,
  type CreateUnit,
  type UpdateUnit,
} from "@szop/shared";
import { createUnit, deleteUnit, updateUnit } from "../api/client.ts";
import { showNotSaved } from "../shell/toasts.tsx";

const key = ["catalog"];

function refetchIfLast(queryClient: QueryClient) {
  if (queryClient.isMutating({ mutationKey: key }) === 1)
    void queryClient.invalidateQueries({ queryKey: key, exact: true });
}

// Stryker disable next-line StringLiteral: any value but "online" behaves as "always", so `""` is the same
const networkMode = "always";

function writeUnits(
  queryClient: QueryClient,
  change: (units: CatalogUnit[]) => CatalogUnit[],
) {
  queryClient.setQueryData<CatalogResponse>(
    key,
    (catalog) => catalog && { ...catalog, units: change(catalog.units) },
  );
}

const byName = (a: CatalogUnit, b: CatalogUnit) => compareNames(a.name, b.name);

// A create (`create`) or a change (`id` and `changes`).
export type SaveUnit =
  { create: CreateUnit } | { id: string; changes: UpdateUnit };

export function useSaveUnit() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (save: SaveUnit) =>
      "create" in save
        ? createUnit(save.create)
        : updateUnit(save.id, save.changes),
    networkMode,
    mutationKey: key,
    onSuccess: async (unit) => {
      await queryClient.cancelQueries({ queryKey: key });
      writeUnits(queryClient, (units) =>
        (units.some((one) => one.id === unit.id)
          ? units.map((one) => (one.id === unit.id ? unit : one))
          : [...units, unit]
        ).toSorted(byName),
      );
    },
    onSettled: () => {
      refetchIfLast(queryClient);
    },
  });
}

export function useRemoveUnit() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (unit: CatalogUnit) => deleteUnit(unit.id),
    networkMode,
    mutationKey: key,
    onMutate: async (unit) => {
      await queryClient.cancelQueries({ queryKey: key });
      writeUnits(queryClient, (units) =>
        units.filter((one) => one.id !== unit.id),
      );
    },
    onError: (error, unit) => {
      writeUnits(queryClient, (units) =>
        units.some((one) => one.id === unit.id)
          ? units
          : [...units, unit].toSorted(byName),
      );
      showNotSaved(unit.name, error);
    },
    // The server wrote the unit's name as a label on the items that had it.
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["lists"] });
    },
    onSettled: () => {
      refetchIfLast(queryClient);
    },
  });
}
