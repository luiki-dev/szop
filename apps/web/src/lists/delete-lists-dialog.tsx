// Purpose: asks for a confirmation before one or more lists are deleted.
// Logic: sends the request, cannot be closed while it runs, and stays open
// after a failure. When the answer was lost but the lists read afterwards show
// that the delete worked, it closes as after a success. Offline, Delete is
// disabled.
// Exports: `DeleteListsDialog`, for the lists page and the list page.

import { useEffect, useRef } from "react";
import { plural, t } from "@lingui/core/macro";
import type { List } from "@szop/shared";
import { FormError } from "@/components/ui/form-error.tsx";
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
import { withAdvice } from "../api/client.ts";
import { useDeleteLists, useLists } from "./use-lists.ts";
import { useOnline } from "../shell/use-online.ts";

// The confirmation before lists are deleted. It owns the request: while it
// runs both buttons and Esc are off, and a failure keeps the dialog open.
export function DeleteListsDialog({
  lists,
  open,
  onOpenChange,
  onDeleted,
}: {
  lists: Pick<List, "id" | "name">[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted: () => void;
}) {
  const online = useOnline();
  const remove = useDeleteLists();
  const cancel = useRef<HTMLButtonElement>(null);
  // Only lists fetched after the delete was sent can tell whether it was applied.
  const fresh = useLists(remove.isError);
  const applied =
    remove.isError &&
    fresh.dataUpdatedAt > remove.submittedAt &&
    // Stryker disable next-line ConditionalExpression: dataUpdatedAt above submittedAt is false until the data exists; the line narrows the type
    fresh.data !== undefined &&
    !fresh.data.some((list) => remove.variables.includes(list.id));
  const [first] = lists;
  const title =
    lists.length === 1
      ? // Stryker disable next-line StringLiteral: first exists when lists.length is 1
        // Stryker disable next-line OptionalChaining: first exists when lists.length is 1
        t`Delete list "${{ name: first?.name ?? "" }}"?`
      : plural(lists.length, {
          one: "Delete # list?",
          other: "Delete # lists?",
        });

  // The answer was lost but the lists are gone: do what onSuccess does. The
  // mutation has settled here, so the shell's blocker does not hold the
  // navigation onDeleted starts.
  useEffect(() => {
    if (!applied) return;
    remove.reset();
    onOpenChange(false);
    onDeleted();
  }, [applied, remove, onOpenChange, onDeleted]);

  return (
    <AlertDialog
      open={open}
      busy={remove.isPending}
      onOpenChange={(next) => {
        // Stryker disable next-line ConditionalExpression: the dialog never calls onOpenChange(true), so `true` behaves as `!next`
        if (!next) remove.reset();
        onOpenChange(next);
      }}
    >
      <AlertDialogContent initialFocus={cancel}>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{t`This can't be undone.`}</AlertDialogDescription>
        </AlertDialogHeader>
        {remove.isError ? (
          <FormError>
            {withAdvice(
              lists.length === 1
                ? t`Couldn't delete the list.`
                : t`Couldn't delete the lists.`,
              remove.error,
            )}
          </FormError>
        ) : null}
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
                remove.mutate(
                  lists.map((list) => list.id),
                  {
                    onSuccess: () => {
                      // Stryker disable next-line CallExpression: a successful mutation renders nothing, and the next line closes the dialog
                      remove.reset();
                      onOpenChange(false);
                      onDeleted();
                    },
                  },
                );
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
