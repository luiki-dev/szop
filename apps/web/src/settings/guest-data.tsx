// Purpose: the "Your data as a guest" card and the confirmation before a
// guest's data is deleted.
// Logic: no password, since a guest has none. The dialog cannot be closed while
// it waits and stays open after a failure; a deletion leaves the guest
// (leave-account.ts) and says so. A converted guest waits, busy, for the login
// page to load.
// Exports: `GuestData`, for the settings page.

import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { t } from "@lingui/core/macro";
import { Link, useNavigate } from "react-router";
import { ActionRow } from "@/components/ui/action-row.tsx";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog.tsx";
import { Button, buttonVariants } from "@/components/ui/button.tsx";
import { FormError } from "@/components/ui/form-error.tsx";
import { Section } from "@/components/ui/section.tsx";
import { inertLink, TextAction } from "@/components/ui/text-action.tsx";
import { cn } from "@/lib/utils.ts";
import { deleteGuest } from "../api/auth.ts";
import { ApiRequestError, refusalText } from "../api/client.ts";
import { leaveAccount } from "../shell/leave-account.ts";
import { showNotice } from "../shell/toasts.tsx";
import { DeletedData } from "./delete-account.tsx";
import { useOnline } from "../shell/use-online.ts";

export function GuestData() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const online = useOnline();
  const inert = online ? undefined : inertLink;
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string>();
  const cancel = useRef<HTMLButtonElement>(null);

  const remove = async () => {
    setBusy(true);
    setFailed(undefined);
    try {
      await deleteGuest();
    } catch (error) {
      // /login?confirmed is loading: nothing to say.
      if (
        error instanceof ApiRequestError &&
        error.code === "guest_converted"
      ) {
        return;
      }
      setFailed(
        refusalText(
          error,
          t`Deleting your data isn't working right now. Try again in a few minutes.`,
        ) ?? t`Couldn't delete your data. Check your connection and try again.`,
      );
      setBusy(false);
      return;
    }
    await leaveAccount(queryClient, navigate);
    showNotice(t`Your data was deleted.`);
    // The button that opened the dialog is gone: keep the focus in the page.
    document.querySelector("main")?.focus();
  };

  return (
    <Section title={t`Your data as a guest`}>
      <p className="text-sm">
        {t`Only this browser can open it. If you don't open Szop for 30 days, it is deleted.`}
      </p>
      <Link
        to="/register"
        {...inert}
        className={cn(buttonVariants({ variant: "outline" }), inert?.className)}
      >
        {t`Create account`}
      </Link>
      <TextAction
        disabled={!online}
        tone="destructive"
        className="self-start"
        onClick={() => {
          setFailed(undefined);
          setOpen(true);
        }}
      >
        {t`Delete my data`}
      </TextAction>
      <AlertDialog open={open} busy={busy} onOpenChange={setOpen}>
        <AlertDialogContent initialFocus={cancel}>
          <AlertDialogHeader>
            <AlertDialogTitle>{t`Delete your data?`}</AlertDialogTitle>
            <AlertDialogDescription>
              {t`This can't be undone. It deletes at once:`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <DeletedData />
          <p className="text-sm">{t`You can keep using Szop and start again.`}</p>
          {failed && <FormError>{failed}</FormError>}
          <ActionRow
            cancel={
              <AlertDialogCancel ref={cancel} disabled={busy}>
                {t`Cancel`}
              </AlertDialogCancel>
            }
            primary={
              <Button
                variant="destructive"
                busy={busy}
                disabled={!online}
                onClick={() => void remove()}
              >
                {t`Delete my data`}
              </Button>
            }
          />
        </AlertDialogContent>
      </AlertDialog>
    </Section>
  );
}
