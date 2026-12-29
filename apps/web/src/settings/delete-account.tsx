// Purpose: the "Delete account" card and its confirmation, which asks for the
// password.
// Logic: the question says how many people lose access to the lists, and its
// button waits until the lists are read; unreadable lists leave the number
// out. The dialog cannot be closed while it waits and stays open after a
// refusal or a failure; a deletion leaves the account (leave-account.ts) and
// says so. It remembers a try that got no answer, which lets the next try's
// 401 [Unauthorized] count as deleted; when the session ended elsewhere it
// waits, busy, for the login page to load.
// Exports: `DeleteAccount`, for the settings page; `DeletedData`, what every
// deletion takes, also for guest-data.tsx.

import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { plural, t } from "@lingui/core/macro";
import { flushSync } from "react-dom";
import { useNavigate } from "react-router";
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
import { useLists } from "../lists/use-lists.ts";
import { Field } from "@/components/ui/field.tsx";
import { FormError } from "@/components/ui/form-error.tsx";
import { Section } from "@/components/ui/section.tsx";
import { TextAction } from "@/components/ui/text-action.tsx";
import { hasAccount } from "../api/account-marker.ts";
import { deleteAccount } from "../api/auth.ts";
import { ApiRequestError, refusalText } from "../api/client.ts";
import { focusRefusal, shownError } from "../registration/form.tsx";
import { leaveAccount } from "../shell/leave-account.ts";
import { showNotice } from "../shell/toasts.tsx";
import { useOnline } from "../shell/use-online.ts";

export function DeletedData({ children }: { children?: React.ReactNode }) {
  return (
    <ul className="list-disc pl-5 text-sm">
      <li>{t`all your lists, archived ones too`}</li>
      <li>{t`your templates`}</li>
      <li>{t`your catalog: products, categories and units`}</li>
      {children}
    </ul>
  );
}

export function DeleteAccount() {
  const online = useOnline();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const cancel = useRef<HTMLButtonElement>(null);
  // All my lists, the archived ones too: a person on two of them counts once,
  // and the lists of others have no members here. Unread, no number is said.
  const lists = useLists(open);
  const losing = new Set((lists.data ?? []).flatMap((list) => list.members))
    .size;
  return (
    <Section title={t`Delete account`}>
      <p className="text-sm">
        {t`Deletes the account and everything in it, at once. This can't be undone.`}
      </p>
      <TextAction
        disabled={!online}
        tone="destructive"
        className="self-start"
        onClick={() => {
          setOpen(true);
        }}
      >
        {t`Delete my account`}
      </TextAction>
      <AlertDialog open={open} busy={busy} onOpenChange={setOpen}>
        <AlertDialogContent initialFocus={cancel}>
          <AlertDialogHeader>
            <AlertDialogTitle>{t`Delete your account?`}</AlertDialogTitle>
            <AlertDialogDescription>
              {losing > 0 &&
                `${plural(losing, {
                  one: "# person will lose access to your lists.",
                  other: "# people will lose access to your lists.",
                })} `}
              {t`This can't be undone. It deletes at once:`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <DeletedData>
            <li>{t`your name, email and password`}</li>
          </DeletedData>
          <DeleteAccountForm
            busy={busy}
            setBusy={setBusy}
            cancel={cancel}
            waiting={lists.isLoading}
          />
        </AlertDialogContent>
      </AlertDialog>
    </Section>
  );
}

// Mounted with the dialog, so every opening starts empty.
function DeleteAccountForm({
  busy,
  setBusy,
  cancel,
  waiting,
}: {
  // The lists, which the question counts, are still on their way.
  waiting: boolean;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  cancel: React.RefObject<HTMLButtonElement | null>;
}) {
  const online = useOnline();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string>();
  const [failed, setFailed] = useState<string>();
  // The password the server refused: not sent twice.
  const [wrong, setWrong] = useState<string>();
  // A try got no answer, so it may have deleted the account.
  const answerLost = useRef(false);

  const verdict = (value: string) => {
    if (value === "") return t`Enter your password.`;
    return value === wrong ? t`Wrong password.` : undefined;
  };

  const submit = async (form: HTMLFormElement) => {
    const found = verdict(password);
    flushSync(() => {
      setError(found);
      setFailed(undefined);
    });
    if (found) {
      focusRefusal(form);
      return;
    }

    setBusy(true);
    try {
      await deleteAccount(password, answerLost.current);
    } catch (thrown) {
      if (!(thrown instanceof ApiRequestError)) answerLost.current = true;
      // /login?ended is loading: nothing to say. With no marker (a storage
      // that throws) nothing loads, and the error below shows.
      else if (thrown.status === 401 && hasAccount()) return;
      flushSync(() => {
        if (
          thrown instanceof ApiRequestError &&
          thrown.code === "wrong_password"
        ) {
          setWrong(password);
          setError(t`Wrong password.`);
        } else {
          setFailed(
            refusalText(
              thrown,
              t`Deleting the account isn't working right now. Try again in a few minutes.`,
            ) ??
              t`Couldn't delete the account. Check your connection and try again.`,
          );
        }
        setBusy(false);
      });
      focusRefusal(form);
      return;
    }
    await leaveAccount(queryClient, navigate);
    showNotice(t`Your account was deleted.`);
    // The button that opened the dialog is gone: keep the focus in the page.
    document.querySelector("main")?.focus();
  };

  return (
    <form
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        void submit(event.currentTarget);
      }}
    >
      <Field
        label={t`Your password`}
        secret
        autoComplete="current-password"
        value={password}
        error={error}
        onChange={(value) => {
          setPassword(value);
          setError(shownError("change", value, error, verdict(value)));
        }}
        onBlur={() => {
          setError(shownError("leave", password, error, verdict(password)));
        }}
      />
      {failed && <FormError>{failed}</FormError>}
      <ActionRow
        cancel={
          <AlertDialogCancel ref={cancel} disabled={busy}>
            {t`Cancel`}
          </AlertDialogCancel>
        }
        primary={
          <Button
            type="submit"
            variant="destructive"
            busy={busy}
            disabled={!online || waiting}
            blocked={Boolean(error)}
          >
            {t`Delete account`}
          </Button>
        }
      />
    </form>
  );
}
