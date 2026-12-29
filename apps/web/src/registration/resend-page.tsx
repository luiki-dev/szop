// Purpose: the page at /register/resend, which asks for a new confirmation
// link.
// Logic: goes to "Check your inbox" whatever the server answers, except for a
// limit (429 [Too many requests]) or an outage (503 [Service unavailable]),
// which it shows.
// Exports:
// - `ResendPage`: the page, through pages.ts.
// - `linkUnavailable`: the text for a link that cannot be sent now, also for
//   the login and sent pages.

import { useState } from "react";
import { t } from "@lingui/core/macro";
import { flushSync } from "react-dom";
import { useNavigate } from "react-router";
import { ActionRow } from "@/components/ui/action-row.tsx";
import { Button } from "@/components/ui/button.tsx";
import { resendLink } from "../api/auth.ts";
import { refusalText } from "../api/client.ts";
import { Card } from "@/components/ui/card.tsx";
import { FormError } from "@/components/ui/form-error.tsx";
import { Field } from "@/components/ui/field.tsx";
import { focusRefusal, shownError } from "./form.tsx";
import { emailError } from "./register-page.tsx";
import { saveRegisteredAddress } from "./registered-address.ts";
import { useCancel } from "./use-cancel.ts";
import { useOnline } from "../shell/use-online.ts";

export const linkUnavailable = () =>
  t`The link wasn't sent. Try again in a few minutes.`;

// /register/resend: asks for the address and goes to "Check your inbox"
// whatever the answer, so the page never says whether the address has an
// account waiting. Only a limit (429) or an outage (503) stays: they say
// nothing about the address.
export function ResendPage() {
  const online = useOnline();
  const navigate = useNavigate();
  const cancel = useCancel();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string>();
  const [refused, setRefused] = useState<string>();
  const [sending, setSending] = useState(false);

  const submit = async (form: HTMLFormElement) => {
    const message = emailError(email);
    flushSync(() => {
      setError(message);
      setRefused(undefined);
    });
    if (message) {
      focusRefusal(form);
      return;
    }
    setSending(true);
    // Stryker disable next-line MethodExpression: an email field strips the spaces around its value itself, so the trim never changes what arrives
    const address = email.trim();
    saveRegisteredAddress(address);
    try {
      await resendLink(address);
    } catch (error) {
      const stay = refusalText(error, linkUnavailable());
      if (stay) {
        flushSync(() => {
          setRefused(stay);
          setSending(false);
        });
        focusRefusal(form);
        return;
      }
    }
    await navigate("/register/sent");
  };

  return (
    <Card
      as="form"
      onSubmit={(event) => {
        event.preventDefault();
        void submit(event.currentTarget);
      }}
    >
      <p className="text-xs text-muted-foreground">
        {t`Enter the address you registered with. If it has an account waiting for confirmation, we'll send it a new link.`}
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
      {refused && <FormError>{refused}</FormError>}
      <div className="mt-3">
        <ActionRow
          primary={
            <Button type="submit" busy={sending} disabled={!online}>
              {t`Send link`}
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
