// Purpose: asks for a confirmation before one or more templates are deleted.
// Logic: sends the request, cannot be closed while it runs, and stays open
// after a failure. It says that lists made from the templates stay as they are.
// Exports: `DeleteTemplatesDialog`, for the Templates page and the editor.

import { useRef } from "react";
import { plural, t } from "@lingui/core/macro";
import type { Template } from "@szop/shared";
import { ActionRow } from "@/components/ui/action-row.tsx";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog.tsx";
import { Button } from "@/components/ui/button.tsx";
import { FormError } from "@/components/ui/form-error.tsx";
import { withAdvice } from "../api/client.ts";
import { useDeleteTemplates } from "./use-templates.ts";
import { useOnline } from "../shell/use-online.ts";

export function DeleteTemplatesDialog({
  templates,
  open,
  onOpenChange,
  onDeleted,
}: {
  templates: Pick<Template, "id" | "name">[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted: () => void;
}) {
  const online = useOnline();
  const remove = useDeleteTemplates();
  const cancel = useRef<HTMLButtonElement>(null);
  const [first] = templates;
  const title =
    templates.length === 1
      ? t`Delete template "${{ name: first?.name ?? "" }}"?`
      : plural(templates.length, {
          one: "Delete # template?",
          other: "Delete # templates?",
        });

  return (
    <AlertDialog
      open={open}
      busy={remove.isPending}
      onOpenChange={(next) => {
        if (!next) remove.reset();
        onOpenChange(next);
      }}
    >
      <AlertDialogContent initialFocus={cancel}>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>
            {templates.length === 1
              ? t`Lists made from it stay as they are.`
              : t`Lists made from them stay as they are.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {remove.isError ? (
          <FormError>{withAdvice(t`Couldn't delete.`, remove.error)}</FormError>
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
                  templates.map((one) => one.id),
                  {
                    onSuccess: () => {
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
