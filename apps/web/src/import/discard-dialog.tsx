// Purpose: asks for a confirmation before all of the guest's lists are deleted.
// Logic: words one list or several, shows a failure, and cannot be closed while
// the request runs. The request itself belongs to the page.
// Exports: `DiscardDialog`, for the import page.

import { listOf } from "../i18n/counts.ts";
import { useRef } from "react";
import { t } from "@lingui/core/macro";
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
import { guestThings } from "./guest-things.ts";
import { withAdvice } from "../api/client.ts";
import { useOnline } from "../shell/use-online.ts";

// The confirmation before every guest list is deleted. The page owns the
// request: while it runs both buttons and Esc are off, and a failure keeps it
// open, as Delete lists does.
export function DiscardDialog({
  lists,
  templates,
  products,
  open,
  pending,
  error,
  onOpenChange,
  onConfirm,
}: {
  lists: number;
  templates: number;
  products: boolean;
  open: boolean;
  pending: boolean;
  error?: Error;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}) {
  const online = useOnline();
  const cancel = useRef<HTMLButtonElement>(null);
  // "3 lists and 1 template", "your own products": what is deleted, only what there is.
  const things = listOf([
    ...guestThings(lists, templates),
    ...(products
      ? [t({ context: "after Discard", message: "your own products" })]
      : []),
  ]);
  const one = lists === 1 && templates === 0 && !products;
  const onlyLists = templates === 0 && !products;

  return (
    <AlertDialog
      open={open}
      busy={pending}
      onOpenChange={(next) => {
        onOpenChange(next);
      }}
    >
      <AlertDialogContent initialFocus={cancel}>
        <AlertDialogHeader>
          <AlertDialogTitle>{t`Discard ${things}?`}</AlertDialogTitle>
          <AlertDialogDescription>
            {one
              ? t`It and its items are deleted for good.`
              : t`They and their items are deleted for good.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error ? (
          <FormError>
            {withAdvice(
              one
                ? t`The list wasn't discarded.`
                : onlyLists
                  ? t`The lists weren't discarded.`
                  : t`Nothing was discarded.`,
              error,
            )}
          </FormError>
        ) : null}
        <ActionRow
          cancel={
            <AlertDialogCancel ref={cancel} disabled={pending}>
              {t`Cancel`}
            </AlertDialogCancel>
          }
          primary={
            <Button
              variant="destructive"
              busy={pending}
              disabled={!online}
              onClick={onConfirm}
            >
              {t`Discard`}
            </Button>
          }
        />
      </AlertDialogContent>
    </AlertDialog>
  );
}
