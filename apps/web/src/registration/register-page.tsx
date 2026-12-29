// Purpose: the page at /register.
// Logic: checks the fields on leaving them and on submit, offers to keep the
// guest's lists when there are any, signs up, and words the errors, such as a
// password known from a data leak.
// Exports:
// - `RegisterPage`: the page, through pages.ts.
// - `emailError`: the check of an email address, also for the login and resend
//   pages.
// - `passwordError`: the check of a new password, also for the settings.

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { plural, t } from "@lingui/core/macro";
import { flushSync } from "react-dom";
import { Navigate, useLocation, useNavigate } from "react-router";
import {
  displayNameSchema,
  passwordLimits,
  registrationSchema,
} from "@szop/shared";
import { ActionRow } from "@/components/ui/action-row.tsx";
import { Button } from "@/components/ui/button.tsx";
import { CardFooterLine } from "@/components/ui/text-action.tsx";
import { getSession, getWorkspace, signUp } from "../api/auth.ts";
import { ApiRequestError, refusalText } from "../api/client.ts";
import { Card } from "@/components/ui/card.tsx";
import { Checkbox } from "@/components/ui/checkbox.tsx";
import { Field } from "@/components/ui/field.tsx";
import { FormError } from "@/components/ui/form-error.tsx";
import { focusRefusal, usePasswordFields } from "./form.tsx";
import { saveRegisteredAddress } from "./registered-address.ts";
import { useCancel } from "./use-cancel.ts";
import { useOnline } from "../shell/use-online.ts";

export function emailError(email: string): string | undefined {
  // Stryker disable next-line MethodExpression: a value of spaces alone never arrives: the field strips them, and the saved address that fills the login's field was trimmed and checked before it was saved
  if (email.trim() === "") return t`Enter an email address.`;
  return registrationSchema.shape.email.safeParse(email.trim()).success
    ? undefined
    : t`Enter a valid email address.`;
}

// The password's length is counted in UTF-16 code units, as the server counts
// it (the schema's own refinements), so an emoji counts as 2.
export function passwordError(password: string): string | undefined {
  if (password.length < passwordLimits.min)
    return t`Use at least 15 characters.`;
  const issue =
    registrationSchema.shape.password.safeParse(password).error?.issues[0];
  return issue?.message;
}

function nameError(name: string): string | undefined {
  return displayNameSchema.safeParse(name).error?.issues[0]?.message;
}

const unreachable = () =>
  t`Couldn't create the account. Check your connection and try again.`;

// /register: the form of the mockup. Errors show under their field when it is
// left and on submit; the breached-password refusal comes from the server.
export function RegisterPage() {
  const online = useOnline();
  const navigate = useNavigate();
  const cancel = useCancel();
  const location = useLocation();
  const { values, field, check, refuse } = usePasswordFields(
    "password",
    { name: nameError, email: emailError, password: passwordError },
    { name: (location.state as { name?: string } | null)?.name ?? "" },
  );
  const [keep, setKeep] = useState(true);
  const [failed, setFailed] = useState<string>();
  const [sending, setSending] = useState(false);

  const session = useQuery({
    queryKey: ["session"],
    queryFn: getSession,
    // Stryker disable next-line BooleanLiteral: a retry only repeats a failed request a second later; the page reads the same
    retry: false,
  });
  const workspace = useQuery({
    // The shell's guest panel reads this key too (use-guest-info.ts).
    queryKey: ["workspace"],
    queryFn: getWorkspace,
    // Stryker disable next-line BooleanLiteral: a retry only repeats a failed request a second later; the page reads the same
    retry: false,
  });

  // An account's session (after a verification, then Back): nothing to register.
  if (session.data && !session.data.user.isAnonymous) {
    return <Navigate to="/" replace />;
  }

  const submit = async (form: HTMLFormElement) => {
    const passes = flushSync(() => {
      setFailed(undefined);
      return check();
    });
    if (!passes) {
      focusRefusal(form);
      return;
    }

    // Stryker disable next-line ConditionalExpression: `true` is equivalent (the box is unticked only while it shows); `false` is killed by "ACC-2.7: the checkbox shows, ticked" (unticked sends keepGuestData: false), so a change that breaks that test shows up there
    const hasWorkspace = workspace.data?.hasWorkspace === true;
    const body = registrationSchema.parse({
      name: values.name,
      // Stryker disable next-line MethodExpression: an email field strips the spaces around its value itself, so the trim never changes what arrives
      email: values.email.trim(),
      password: values.password,
      // No checkbox: a workspace made before the link is opened is moved too.
      keepGuestData: hasWorkspace ? keep : true,
    });
    setSending(true);
    try {
      await signUp(body);
      saveRegisteredAddress(body.email);
      await navigate("/register/sent", { state: { name: body.name } });
    } catch (error) {
      flushSync(() => {
        if (
          error instanceof ApiRequestError &&
          error.code === "password_breached"
        ) {
          refuse("password", error.message);
        } else {
          setFailed(
            refusalText(
              error,
              t`Creating an account isn't working right now. Try again in a few minutes.`,
            ) ??
              (error instanceof ApiRequestError &&
              error.status < 500 &&
              error.status !== 401
                ? error.message
                : unreachable),
          );
        }
      });
      focusRefusal(form);
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <Card
        as="form"
        onSubmit={(event) => {
          event.preventDefault();
          void submit(event.currentTarget);
        }}
      >
        <Field
          label={t`Your name`}
          hint={t`Shown to people you share lists with.`}
          autoComplete="name"
          {...field("name")}
        />
        <Field
          label={t`Email`}
          type="email"
          autoComplete="email"
          {...field("email")}
        />
        <Field
          label={t`Password`}
          secret
          hint={t`15 to 128 characters. A phrase works well.`}
          autoComplete="new-password"
          {...field("password")}
        />
        <Field
          label={t`Repeat password`}
          secret
          autoComplete="new-password"
          {...field("repeat")}
        />
        {workspace.data?.hasWorkspace && (
          <Checkbox
            label={t`Keep this browser's lists`}
            hint={kept(workspace.data.lists)}
            checked={keep}
            onCheckedChange={setKeep}
          />
        )}
        {failed && <FormError>{failed}</FormError>}
        <div className="mt-3">
          <ActionRow
            primary={
              <Button type="submit" busy={sending} disabled={!online}>
                {t`Create account`}
              </Button>
            }
            cancel={
              <Button
                type="button"
                variant="outline"
                data-shortcut="back"
                onClick={cancel}
              >
                {t`Cancel`}
              </Button>
            }
          />
        </div>
      </Card>
      <CardFooterLine question={t`Have an account?`} to="/login">
        {t`Log in`}
      </CardFooterLine>
    </>
  );
}

function kept(lists: number): string {
  return lists === 0
    ? t`Your catalog moves into the account. Untick to start fresh.`
    : plural(lists, {
        one: "# list and your catalog move into the account. Untick to start fresh.",
        other:
          "# lists and your catalog move into the account. Untick to start fresh.",
      });
}
