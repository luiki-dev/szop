// Purpose: the page at /reset-password, which sets a new password with the
// token from the email.
// Logic: takes the token out of the address bar at once. It judges the two
// passwords as the registration does. After a reset nothing of an account stays
// in this browser and the login page opens. Without a token, or with one that
// no longer works, it says "Link not valid".
// Exports: `ResetPasswordPage`, through pages.ts.

import { useQueryClient } from "@tanstack/react-query";
import { Info } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Link, useNavigate, useSearchParams } from "react-router";
import brokenLink from "@/brand/broken-link.svg";
import { ActionRow } from "@/components/ui/action-row.tsx";
import { Button, buttonVariants } from "@/components/ui/button.tsx";
import { Card } from "@/components/ui/card.tsx";
import { Field } from "@/components/ui/field.tsx";
import { FormError } from "@/components/ui/form-error.tsx";
import { InfoLine } from "@/components/ui/info-line.tsx";
import { CardFooterLine } from "@/components/ui/text-action.tsx";
import { cn } from "@/lib/utils.ts";
import { forgetAccount } from "../api/account-marker.ts";
import { resetPassword } from "../api/auth.ts";
import { refusalText } from "../api/client.ts";
import { focusRefusal, shownError } from "./form.tsx";
import { passwordError } from "./register-page.tsx";
import { useCancel } from "./use-cancel.ts";

type Name = "password" | "repeat";
type Values = Record<Name, string>;
type Errors = Partial<Values>;

const verdict = (name: Name, { password, repeat }: Values) => {
  if (name === "password") return passwordError(password);
  return repeat === password ? undefined : "The passwords don't match.";
};

export function ResetPasswordPage() {
  const navigate = useNavigate();
  const cancel = useCancel();
  const queryClient = useQueryClient();
  const [params] = useSearchParams();
  const [token] = useState(params.get("token"));
  const [invalid, setInvalid] = useState(!token);
  const [values, setValues] = useState<Values>({ password: "", repeat: "" });
  const [errors, setErrors] = useState<Errors>({});
  const [failed, setFailed] = useState<string>();
  const [sending, setSending] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);

  // The token leaves the address (NFR-4.8): a reload is "Link not valid".
  useEffect(() => {
    window.history.replaceState(window.history.state, "", "/reset-password");
  }, []);

  // After a submit the form that held the focus is gone.
  useEffect(() => {
    if (invalid) heading.current?.focus();
  }, [invalid]);

  if (!token || invalid) {
    return (
      <>
        <Card picture={{ src: brokenLink, alt: "" }}>
          <h2
            // Opened without a token, the page takes no focus.
            ref={token ? heading : undefined}
            tabIndex={-1}
            className="text-center text-lg font-bold outline-none"
          >
            Link not valid
          </h2>
          <p className="text-center">
            This link no longer works. It may have expired, or you may have used
            it already.
          </p>
          <Link to="/forgot-password" className={cn(buttonVariants(), "mt-3")}>
            Send a new link
          </Link>
        </Card>
        <CardFooterLine question="Remember your password?" to="/login">
          Log in
        </CardFooterLine>
      </>
    );
  }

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
      if (name === "password" && errors.repeat) {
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
    for (const name of ["password", "repeat"] as const) {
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

    setSending(true);
    try {
      const result = await resetPassword(token, values.password);
      if (result === "done") {
        forgetAccount();
        void queryClient.resetQueries();
        // The link is spent: nothing to come Back to.
        await navigate("/login?reset", { replace: true });
      } else if (result === "invalid") {
        setInvalid(true);
      } else {
        flushSync(() => {
          setErrors({
            password:
              "This password appears in known data leaks. Choose another.",
          });
        });
        focusRefusal(form);
      }
    } catch (error) {
      flushSync(() => {
        setFailed(
          refusalText(
            error,
            "Setting the password isn't working right now. Try again in a few minutes.",
          ) ?? "The password wasn't set. Check your connection and try again.",
        );
      });
      focusRefusal(form);
    } finally {
      setSending(false);
    }
  };

  return (
    <Card
      as="form"
      onSubmit={(event) => {
        event.preventDefault();
        void submit(event.currentTarget);
      }}
    >
      <Field
        label="New password"
        secret
        hint="15 to 128 characters. A phrase works well."
        autoComplete="new-password"
        {...field("password")}
      />
      <Field
        label="Repeat new password"
        secret
        autoComplete="new-password"
        {...field("repeat")}
      />
      <InfoLine icon={<Info />}>
        You will be logged out on every device.
      </InfoLine>
      {failed && <FormError>{failed}</FormError>}
      <div className="mt-3">
        <ActionRow
          primary={
            <Button type="submit" busy={sending}>
              Set the password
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
  );
}
