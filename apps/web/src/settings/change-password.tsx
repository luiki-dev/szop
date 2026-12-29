// Purpose: the button and the window that change the account's password.
// Logic: judges the fields as the registration does; the current password only
// for being empty. A refusal of the server stands at its field until the value
// changes, so the same is not sent twice. The window cannot be closed while the
// change runs, and its fields are empty when it opens again.
// Exports: `ChangePassword`, for the account card.

import { Info } from "lucide-react";
import { useRef, useState } from "react";
import { t } from "@lingui/core/macro";
import { flushSync } from "react-dom";
import { ActionRow } from "@/components/ui/action-row.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Field } from "@/components/ui/field.tsx";
import { FormError } from "@/components/ui/form-error.tsx";
import { FormWindow } from "@/components/ui/form-window.tsx";
import { InfoLine } from "@/components/ui/info-line.tsx";
import { changePassword } from "../api/auth.ts";
import { ApiRequestError, refusalText } from "../api/client.ts";
import { focusRefusal, usePasswordFields } from "../registration/form.tsx";
import { passwordError } from "../registration/register-page.tsx";
import { showNotice } from "../shell/toasts.tsx";
import { useOnline } from "../shell/use-online.ts";

export function ChangePassword({ email }: { email: string }) {
  const online = useOnline();
  const [open, setOpen] = useState(false);
  const sending = useRef(false);
  return (
    <>
      <Button
        disabled={!online}
        variant="outline"
        data-shortcut="password"
        data-stop
        onClick={() => {
          setOpen(true);
        }}
      >
        {t`Change password`}
      </Button>
      <FormWindow
        open={open}
        onOpenChange={(next) => {
          // Closing now would hide the refusal of a change still on its way.
          if (!sending.current) setOpen(next);
        }}
        title={t`Change password`}
        finalFocus={() => true}
        picking={false}
      >
        <ChangePasswordForm
          email={email}
          sending={sending}
          onClose={() => {
            setOpen(false);
          }}
        />
      </FormWindow>
    </>
  );
}

// Mounted with the window, so every opening starts empty.
function ChangePasswordForm({
  email,
  sending,
  onClose,
}: {
  email: string;
  sending: React.RefObject<boolean>;
  onClose: () => void;
}) {
  const online = useOnline();
  const { values, errors, field, check, refuse } = usePasswordFields("next", {
    current: (value) => (value === "" ? t`Enter your password.` : undefined),
    next: passwordError,
  });
  const [failed, setFailed] = useState<string>();
  const [busy, setBusy] = useState(false);
  const submit = async (form: HTMLFormElement) => {
    const passes = flushSync(() => {
      setFailed(undefined);
      return check();
    });
    if (!passes) {
      focusRefusal(form);
      return;
    }

    sending.current = true;
    setBusy(true);
    try {
      await changePassword({
        currentPassword: values.current,
        newPassword: values.next,
      });
      onClose();
      showNotice(t`Password changed. Your other devices are logged out.`);
    } catch (error) {
      const code = error instanceof ApiRequestError ? error.code : undefined;
      flushSync(() => {
        if (code === "wrong_password") {
          refuse("current", t`Wrong password.`);
        } else if (code === "password_breached") {
          refuse("next", (error as ApiRequestError).message);
        } else {
          setFailed(
            refusalText(
              error,
              t`Changing the password isn't working right now. Try again in a few minutes.`,
            ) ??
              t`Couldn't change the password. Check your connection and try again.`,
          );
        }
        setBusy(false);
      });
      focusRefusal(form);
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  return (
    <form
      noValidate
      className="mt-3 flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        void submit(event.currentTarget);
      }}
    >
      {/* For password managers: whose password this is. */}
      <input hidden readOnly autoComplete="username" value={email} />
      <Field
        label={t`Current password`}
        secret
        autoComplete="current-password"
        {...field("current")}
      />
      <Field
        label={t`New password`}
        secret
        hint={t`15 to 128 characters. A phrase works well.`}
        autoComplete="new-password"
        {...field("next")}
      />
      <Field
        label={t`Repeat new password`}
        secret
        autoComplete="new-password"
        {...field("repeat")}
      />
      <InfoLine icon={<Info />}>
        {t`Your other devices will be logged out.`}
      </InfoLine>
      <div className="mt-3 flex flex-col gap-3">
        {failed && <FormError>{failed}</FormError>}
        <ActionRow
          primary={
            <Button
              type="submit"
              busy={busy}
              disabled={!online}
              blocked={Object.values(errors).some(Boolean)}
            >
              {t`Change password`}
            </Button>
          }
          cancel={
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={onClose}
            >
              {t`Cancel`}
            </Button>
          }
        />
      </div>
    </form>
  );
}
