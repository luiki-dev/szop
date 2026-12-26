// Purpose: the page at /forgot-password, which asks for a link that sets a new
// password.
// Logic: goes to "Check your inbox" with the address in the navigation's state.
// The server answers the same for every address, so any failure keeps the form
// and says so.
// Exports: `ForgotPasswordPage`, through pages.ts.

import { useState } from "react";
import { t } from "@lingui/core/macro";
import { flushSync } from "react-dom";
import { useLocation, useNavigate } from "react-router";
import { ActionRow } from "@/components/ui/action-row.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Card } from "@/components/ui/card.tsx";
import { Field } from "@/components/ui/field.tsx";
import { FormError } from "@/components/ui/form-error.tsx";
import { CardFooterLine } from "@/components/ui/text-action.tsx";
import { requestReset } from "../api/auth.ts";
import { refusalText } from "../api/client.ts";
import { focusRefusal, shownError } from "./form.tsx";
import { emailError } from "./register-page.tsx";
import { linkUnavailable } from "./resend-page.tsx";
import { useCancel } from "./use-cancel.ts";
import { useOnline } from "../shell/use-online.ts";

export function ForgotPasswordPage() {
  const online = useOnline();
  const navigate = useNavigate();
  const cancel = useCancel();
  const state = useLocation().state as { email?: string } | null;
  const [email, setEmail] = useState(state?.email ?? "");
  const [error, setError] = useState<string>();
  const [failed, setFailed] = useState<string>();
  const [sending, setSending] = useState(false);

  const submit = async (form: HTMLFormElement) => {
    const message = emailError(email);
    flushSync(() => {
      setError(message);
      setFailed(undefined);
    });
    if (message) {
      focusRefusal(form);
      return;
    }
    setSending(true);
    const address = email.trim();
    try {
      await requestReset(address);
      await navigate("/forgot-password/sent", { state: { email: address } });
    } catch (error) {
      flushSync(() => {
        setFailed(
          refusalText(error, linkUnavailable()) ??
            t`The link wasn't sent. Check your connection and try again.`,
        );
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
        <p>
          {t`Enter your account's email. We'll send you a link to set a new password.`}
        </p>
        <Field
          label={t`Email`}
          type="email"
          autoComplete="email"
          value={email}
          error={error}
          onChange={(value) => {
            setEmail(value);
            setError(shownError("change", value, error, emailError(value)));
          }}
          onBlur={() => {
            setError(shownError("leave", email, error, emailError(email)));
          }}
        />
        {failed && <FormError>{failed}</FormError>}
        <div className="mt-3">
          <ActionRow
            primary={
              <Button type="submit" busy={sending} disabled={!online}>
                {t`Send the link`}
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
      <CardFooterLine question={t`Remember it?`} to="/login">
        {t`Log in`}
      </CardFooterLine>
    </>
  );
}
