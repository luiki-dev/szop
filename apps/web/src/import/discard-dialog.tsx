import { useRef } from "react";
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
import { notSaved } from "../api/client.ts";

// The confirmation before every guest list is deleted. The page owns the
// request: while it runs both buttons and Esc are off, and a failure keeps it
// open, as Delete lists does.
export function DiscardDialog({
  count,
  open,
  pending,
  error,
  onOpenChange,
  onConfirm,
}: {
  count: number;
  open: boolean;
  pending: boolean;
  error?: Error;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}) {
  const cancel = useRef<HTMLButtonElement>(null);
  const one = count === 1;

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!pending) onOpenChange(next);
      }}
    >
      <AlertDialogContent initialFocus={cancel}>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {one ? "Discard 1 list?" : `Discard ${String(count)} lists?`}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {one
              ? "It and its items are deleted for good."
              : "They and their items are deleted for good."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {one
              ? "The list wasn't discarded."
              : "The lists weren't discarded."}
            {notSaved(error) ? " Check your connection and try again." : ""}
          </p>
        ) : null}
        <ActionRow
          cancel={
            <AlertDialogCancel ref={cancel} disabled={pending}>
              Cancel
            </AlertDialogCancel>
          }
          primary={
            <Button
              variant="destructive"
              disabled={pending}
              aria-busy={pending}
              onClick={onConfirm}
            >
              {pending ? "Discarding…" : "Discard"}
            </Button>
          }
        />
      </AlertDialogContent>
    </AlertDialog>
  );
}
