// Purpose: the page at /reset-password, which sets a new password with the
// token from the email.
// Logic: takes the token out of the address bar at once and asks the server
// whether the link still works, with the form already open. It judges the two
// passwords as the registration does. After a reset nothing of an account stays
// in this browser and the login page opens. Without a token, or with one that
// no longer works, it says "Link not valid".
// Exports: `ResetPasswordPage`, through pages.ts.

import { useQueryClient } from "@tanstack/react-query";
import { Info } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { t } from "@lingui/core/macro";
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
import { isResetLinkDead, resetPassword } from "../api/auth.ts";
import { refusalText } from "../api/client.ts";
import { focusRefusal, usePasswordFields } from "./form.tsx";
import { passwordError } from "./register-page.tsx";
import { useCancel } from "./use-cancel.ts";
import { useOnline } from "../shell/use-online.ts";

export function ResetPasswordPage() {
  const online = useOnline();
  const navigate = useNavigate();
  const cancel = useCancel();
  const queryClient = useQueryClient();
  const [params] = useSearchParams();
  const [token] = useState(params.get("token"));
  const [invalid, setInvalid] = useState(!token);
  const { values, field, check, refuse } = usePasswordFields("password", {
    password: passwordError,
  });
  const [failed, setFailed] = useState<string>();
  const [sending, setSending] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);

  // The token leaves the address (NFR-4.8): a reload is "Link not valid".
  useEffect(() => {
    window.history.replaceState(window.history.state, "", "/reset-password");
  }, []);

  // A check that fails changes nothing: the submit tells it too.
  useEffect(() => {
    if (!token) return;
    isResetLinkDead(token).then(
      (dead) => {
        if (dead) setInvalid(true);
      },
      () => undefined,
    );
  }, [token]);

  // The form that held the focus is gone.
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
            {t`Link not valid`}
          </h2>
          <p className="text-center">
            {t`This link no longer works. It may have expired, or you may have used it already.`}
          </p>
          <Link to="/forgot-password" className={cn(buttonVariants(), "mt-3")}>
            {t`Send a new link`}
          </Link>
        </Card>
        <CardFooterLine question={t`Remember your password?`} to="/login">
          {t`Log in`}
        </CardFooterLine>
      </>
    );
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
          refuse(
            "password",
            t`This password appears in known data leaks. Choose another.`,
          );
        });
        focusRefusal(form);
      }
    } catch (error) {
      flushSync(() => {
        setFailed(
          refusalText(
            error,
            t`Setting the password isn't working right now. Try again in a few minutes.`,
          ) ?? t`The password wasn't set. Check your connection and try again.`,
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
        label={t`New password`}
        secret
        hint={t`15 to 128 characters. A phrase works well.`}
        autoComplete="new-password"
        {...field("password")}
      />
      <Field
        label={t`Repeat new password`}
        secret
        autoComplete="new-password"
        {...field("repeat")}
      />
      <InfoLine icon={<Info />}>
        {t`You will be logged out on every device.`}
      </InfoLine>
      {failed && <FormError>{failed}</FormError>}
      <div className="mt-3">
        <ActionRow
          primary={
            <Button type="submit" busy={sending} disabled={!online}>
              {t`Set the password`}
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
  );
}
