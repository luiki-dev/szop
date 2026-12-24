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
import { focusRefusal, shownError } from "./form.tsx";
import { saveRegisteredAddress } from "./registered-address.ts";
import { useCancel } from "./use-cancel.ts";

type Values = {
  name: string;
  email: string;
  password: string;
  repeat: string;
};
type Errors = Partial<Record<keyof Values, string>>;

export function emailError(email: string): string | undefined {
  // Stryker disable next-line MethodExpression: a value of spaces alone never arrives: the field strips them, and the saved address that fills the login's field was trimmed and checked before it was saved
  if (email.trim() === "") return "Enter an email address.";
  return registrationSchema.shape.email.safeParse(email.trim()).success
    ? undefined
    : "Enter a valid email address.";
}

// The password's length is counted in UTF-16 code units, as the server counts
// it (the schema's own refinements), so an emoji counts as 2.
export function passwordError(password: string): string | undefined {
  if (password.length < passwordLimits.min)
    return "Use at least 15 characters.";
  const issue =
    registrationSchema.shape.password.safeParse(password).error?.issues[0];
  return issue?.message;
}

const checks: { [K in keyof Values]: (values: Values) => string | undefined } =
  {
    name: ({ name }) => {
      const issue = displayNameSchema.safeParse(name).error?.issues[0];
      return issue?.message;
    },
    email: ({ email }) => emailError(email),
    password: ({ password }) => passwordError(password),
    repeat: ({ password, repeat }) =>
      repeat === password ? undefined : "The passwords don't match.",
  };

const fields = Object.keys(checks) as (keyof Values)[];

const unreachable =
  "Couldn't create the account. Check your connection and try again.";

// /register: the form of the mockup. Errors show under their field when it is
// left and on submit; the breached-password refusal comes from the server.
export function RegisterPage() {
  const navigate = useNavigate();
  const cancel = useCancel();
  const location = useLocation();
  const [values, setValues] = useState<Values>({
    name: (location.state as { name?: string } | null)?.name ?? "",
    email: "",
    password: "",
    repeat: "",
  });
  const [errors, setErrors] = useState<Errors>({});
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
    // Stryker disable next-line ArrayDeclaration: no other query uses this key, so any other unique key behaves the same
    // Stryker disable next-line StringLiteral: no other query uses this key, so any other unique key behaves the same
    queryKey: ["workspace"],
    queryFn: getWorkspace,
    // Stryker disable next-line BooleanLiteral: a retry only repeats a failed request a second later; the page reads the same
    retry: false,
  });

  // An account's session (after a verification, then Back): nothing to register.
  if (session.data && !session.data.user.isAnonymous) {
    return <Navigate to="/" replace />;
  }

  const change = (field: keyof Values) => (value: string) => {
    const next = { ...values, [field]: value };
    setValues(next);
    // An error stays until the field is valid again or cleared.
    const shown: Errors = {
      ...errors,
      [field]: shownError("change", value, errors[field], checks[field](next)),
    };
    // A shown mismatch is judged again with the new password; none appears.
    if (field === "password" && errors.repeat) {
      shown.repeat = checks.repeat(next);
    }
    setErrors(shown);
  };
  const leave = (field: keyof Values) => () => {
    const verdict = checks[field](values);
    setErrors({
      ...errors,
      [field]: shownError("leave", values[field], errors[field], verdict),
    });
  };
  const field = (name: keyof Values) => ({
    value: values[name],
    error: errors[name],
    onChange: change(name),
    onBlur: leave(name),
  });

  const submit = async (form: HTMLFormElement) => {
    const found: Errors = {};
    for (const name of fields) {
      const message = checks[name](values);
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
          setErrors({ password: error.message });
        } else {
          setFailed(
            refusalText(
              error,
              "Creating an account isn't working right now. Try again in a few minutes.",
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
          label="Your name"
          hint="Shown to people you share lists with."
          autoComplete="name"
          {...field("name")}
        />
        <Field
          label="Email"
          type="email"
          autoComplete="email"
          {...field("email")}
        />
        <Field
          label="Password"
          secret
          hint="15 to 128 characters. A phrase works well."
          autoComplete="new-password"
          {...field("password")}
        />
        <Field
          label="Repeat password"
          secret
          autoComplete="new-password"
          {...field("repeat")}
        />
        {workspace.data?.hasWorkspace && (
          <Checkbox
            label="Keep this browser's lists"
            hint={`${lists(workspace.data.lists)} move into the account. Untick to start fresh.`}
            checked={keep}
            onCheckedChange={setKeep}
          />
        )}
        {failed && <FormError>{failed}</FormError>}
        <div className="mt-3">
          <ActionRow
            primary={
              <Button type="submit" busy={sending}>
                Create account
              </Button>
            }
            cancel={
              <Button type="button" variant="outline" onClick={cancel}>
                Cancel
              </Button>
            }
          />
        </div>
      </Card>
      <CardFooterLine question="Have an account?" to="/login">
        Log in
      </CardFooterLine>
    </>
  );
}

function lists(count: number): string {
  return count === 0
    ? "Your catalog"
    : `${String(count)} ${count === 1 ? "list" : "lists"} and your catalog`;
}
