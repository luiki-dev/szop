// Purpose: the button and the window that change the account's password.
// Logic: judges the fields as the registration does; the current password only
// for being empty. A refusal of the server stands at its field until the value
// changes, so the same is not sent twice. The window cannot be closed while the
// change runs, and its fields are empty when it opens again.
// Exports: `ChangePassword`, for the account card.

import { Info } from "lucide-react";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ActionRow } from "@/components/ui/action-row.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Field } from "@/components/ui/field.tsx";
import { FormError } from "@/components/ui/form-error.tsx";
import { FormWindow } from "@/components/ui/form-window.tsx";
import { InfoLine } from "@/components/ui/info-line.tsx";
import { changePassword } from "../api/auth.ts";
import { ApiRequestError, refusalText } from "../api/client.ts";
import { focusRefusal, shownError } from "../registration/form.tsx";
import { passwordError } from "../registration/register-page.tsx";
import { showNotice } from "../shell/toasts.tsx";

type Name = "current" | "next" | "repeat";
type Values = Record<Name, string>;
type Errors = Partial<Values>;

const empty: Values = { current: "", next: "", repeat: "" };

export function ChangePassword({ email }: { email: string }) {
  const [open, setOpen] = useState(false);
  const sending = useRef(false);
  return (
    <>
      <Button
        variant="outline"
        onClick={() => {
          setOpen(true);
        }}
      >
        Change password
      </Button>
      <FormWindow
        open={open}
        onOpenChange={(next) => {
          // Closing now would hide the refusal of a change still on its way.
          if (!sending.current) setOpen(next);
        }}
        title="Change password"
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
  const [values, setValues] = useState(empty);
  const [errors, setErrors] = useState<Errors>({});
  const [failed, setFailed] = useState<string>();
  const [busy, setBusy] = useState(false);
  // The values the server refused, with what it said.
  const [refused, setRefused] = useState<{
    current?: string;
    next?: { value: string; message: string };
  }>({});

  const verdict = (name: Name, all: Values, no = refused) => {
    if (name === "current") {
      if (all.current === "") return "Enter your password.";
      return all.current === no.current ? "Wrong password." : undefined;
    }
    if (name === "next") {
      return (
        passwordError(all.next) ??
        (all.next === no.next?.value ? no.next.message : undefined)
      );
    }
    return all.repeat === all.next ? undefined : "The passwords don't match.";
  };

  const field = (name: Name) => ({
    value: values[name],
    error: errors[name],
    onChange: (value: string) => {
      const all = { ...values, [name]: value };
      setValues(all);
      const next: Errors = {
        ...errors,
        [name]: shownError("change", value, errors[name], verdict(name, all)),
      };
      // A shown mismatch is judged again with the new password; none appears.
      if (name === "next" && errors.repeat) {
        next.repeat = verdict("repeat", all);
      }
      setErrors(next);
    },
    onBlur: () => {
      setErrors({
        ...errors,
        [name]: shownError(
          "leave",
          values[name],
          errors[name],
          verdict(name, values),
        ),
      });
    },
  });

  const submit = async (form: HTMLFormElement) => {
    const found: Errors = {};
    for (const name of ["current", "next", "repeat"] as const) {
      const message = verdict(name, values);
      if (message) found[name] = message;
    }
    flushSync(() => {
      setErrors(found);
      setFailed(undefined);
    });
    if (Object.keys(found).length > 0) {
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
      showNotice("Password changed. Your other devices are logged out.");
    } catch (error) {
      const code = error instanceof ApiRequestError ? error.code : undefined;
      flushSync(() => {
        if (code === "wrong_password") {
          setRefused({ ...refused, current: values.current });
          setErrors({ current: "Wrong password." });
        } else if (code === "password_breached") {
          const message = (error as ApiRequestError).message;
          setRefused({ ...refused, next: { value: values.next, message } });
          setErrors({ next: message });
        } else {
          setFailed(
            refusalText(
              error,
              "Changing the password isn't working right now. Try again in a few minutes.",
            ) ??
              "Couldn't change the password. Check your connection and try again.",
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
        label="Current password"
        secret
        autoComplete="current-password"
        {...field("current")}
      />
      <Field
        label="New password"
        secret
        hint="15 to 128 characters. A phrase works well."
        autoComplete="new-password"
        {...field("next")}
      />
      <Field
        label="Repeat new password"
        secret
        autoComplete="new-password"
        {...field("repeat")}
      />
      <InfoLine icon={<Info />}>
        Your other devices will be logged out.
      </InfoLine>
      <div className="mt-3 flex flex-col gap-3">
        {failed && <FormError>{failed}</FormError>}
        <ActionRow
          primary={
            <Button
              type="submit"
              busy={busy}
              blocked={Object.values(errors).some(Boolean)}
            >
              Change password
            </Button>
          }
          cancel={
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={onClose}
            >
              Cancel
            </Button>
          }
        />
      </div>
    </form>
  );
}
