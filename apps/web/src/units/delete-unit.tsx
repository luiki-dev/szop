// Purpose: asks before a unit is deleted, and says what it takes with it.
// Logic: counts the catalog products that use the unit once, when the dialog
// opens, and says they will have no unit and that the items on the lists
// keep the unit's name as their label. Delete is off offline. While the
// delete is on its way the dialog cannot be closed. It closes when the
// server answers; a refusal keeps it open with Delete back, and the hook
// tells the user. Without a live opener the focus goes to the page's main.
// Exports: `DeleteUnitDialog`, for the Units page.

import { useRef, useState } from "react";
import { plural, t } from "@lingui/core/macro";
import type { CatalogResponse, CatalogUnit } from "@szop/shared";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog.tsx";
import { ActionRow } from "@/components/ui/action-row.tsx";
import { Button } from "@/components/ui/button.tsx";
import { useOnline } from "../shell/use-online.ts";
import { useRemoveUnit } from "../catalog/use-units.ts";

export function DeleteUnitDialog({
  unit,
  catalog,
  opener,
  onOpenChange,
}: {
  unit: CatalogUnit;
  catalog: CatalogResponse;
  // The row or button that opened the dialog, where the focus goes back to.
  opener: HTMLElement | null;
  onOpenChange: (open: boolean) => void;
}) {
  const [products] = useState(
    () => catalog.products.filter((p) => p.unitId === unit.id).length,
  );
  const remove = useRemoveUnit();
  const online = useOnline();
  const cancel = useRef<HTMLButtonElement>(null);
  const used =
    products === 0
      ? t`No catalog product uses it.`
      : plural(products, {
          one: "# catalog product will have no unit.",
          other: "# catalog products will have no unit.",
        });

  return (
    <AlertDialog open busy={remove.isPending} onOpenChange={onOpenChange}>
      <AlertDialogContent
        initialFocus={cancel}
        finalFocus={() => {
          const target = opener?.isConnected
            ? opener
            : document.querySelector<HTMLElement>("main");
          target?.focus();
          return false;
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{t`Delete unit "${{ name: unit.name }}"?`}</AlertDialogTitle>
          <AlertDialogDescription>
            {used}{" "}
            {t`Items on your lists keep “${{ name: unit.name }}” as their label. This can't be undone.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <ActionRow
          cancel={
            <AlertDialogCancel ref={cancel} disabled={remove.isPending}>
              {t`Cancel`}
            </AlertDialogCancel>
          }
          primary={
            <Button
              variant="destructive"
              busy={remove.isPending}
              disabled={!online}
              onClick={() => {
                remove.mutate(unit, {
                  onSuccess: () => {
                    onOpenChange(false);
                  },
                });
              }}
            >
              {t`Delete`}
            </Button>
          }
        />
      </AlertDialogContent>
    </AlertDialog>
  );
}
