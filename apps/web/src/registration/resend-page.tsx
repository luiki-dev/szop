import { useState } from "react";
import { flushSync } from "react-dom";
import { useNavigate } from "react-router";
import { ActionRow } from "@/components/ui/action-row.tsx";
import { Button } from "@/components/ui/button.tsx";
import { resendLink } from "../api/auth.ts";
import { Card } from "@/components/ui/card.tsx";
import { Field } from "@/components/ui/field.tsx";
import { focusRefusal } from "./form.tsx";
import { emailError } from "./register-page.tsx";
import { saveRegisteredAddress } from "./registered-address.ts";
import { useCancel } from "./use-cancel.ts";

// /register/resend: asks for the address and goes to "Check your inbox"
// whatever the answer, so the page never says whether the address has an
// account waiting.
export function ResendPage() {
  const navigate = useNavigate();
  const cancel = useCancel();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string>();
  const [sending, setSending] = useState(false);

  const submit = async (form: HTMLFormElement) => {
    const message = emailError(email);
    flushSync(() => {
      setError(message);
    });
    if (message) {
      focusRefusal(form);
      return;
    }
    setSending(true);
    // Stryker disable next-line MethodExpression: an email field strips the spaces around its value itself, so the trim never changes what arrives
    const address = email.trim();
    saveRegisteredAddress(address);
    await resendLink(address).catch(() => undefined);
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
        Enter the address you registered with. If it has an account waiting for
        confirmation, we'll send it a new link.
      </p>
      <Field
        label="Email"
        type="email"
        autoComplete="email"
        value={email}
        error={error}
        onChange={(value) => {
          setEmail(value);
          if (error) setError(emailError(value));
        }}
        onBlur={() => {
          setError(emailError(email));
        }}
      />
      <div className="mt-3">
        <ActionRow
          primary={
            <Button type="submit" disabled={sending}>
              Send link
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
