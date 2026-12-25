// Purpose: the page at /forgot-password/sent, "Check your inbox".
// Logic: shows the address from the navigation's state and sends the link
// again; without one it goes to /forgot-password. It never says whether the
// address has an account.
// Exports: `ForgotSentPage`, through pages.ts.

import { useState } from "react";
import { Link, Navigate, useLocation } from "react-router";
import mailbox from "@/brand/mailbox.svg";
import { buttonVariants } from "@/components/ui/button.tsx";
import { Card } from "@/components/ui/card.tsx";
import { FormError } from "@/components/ui/form-error.tsx";
import { TextAction } from "@/components/ui/text-action.tsx";
import { requestReset } from "../api/auth.ts";
import { refusalText } from "../api/client.ts";
import { showError, toastManager } from "../shell/toasts.tsx";
import { linkUnavailable } from "./resend-page.tsx";
import { useOnline } from "../shell/use-online.ts";

export function ForgotSentPage() {
  const online = useOnline();
  const email = (useLocation().state as { email?: string } | null)?.email;
  const [sending, setSending] = useState(false);
  const [refused, setRefused] = useState<string>();

  if (!email) return <Navigate to="/forgot-password" replace />;

  const again = async () => {
    setSending(true);
    setRefused(undefined);
    try {
      await requestReset(email);
      toastManager.add({
        description:
          "If this address has an account, a new link is on its way.",
      });
    } catch (error) {
      const stay = refusalText(error, linkUnavailable);
      if (stay) setRefused(stay);
      else {
        showError("The link wasn't sent. Check your connection and try again.");
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <Card picture={{ src: mailbox, alt: "" }}>
      <p className="text-center">
        If <b className="wrap-anywhere">{email}</b> has an account, we sent it a
        link to set a new password.
      </p>
      <p className="text-center text-xs text-muted-foreground">
        The link works once, for 1 hour.
      </p>
      {refused && <FormError>{refused}</FormError>}
      <Link to="/login" className={buttonVariants()}>
        Back to log in
      </Link>
      <TextAction
        busy={sending}
        disabled={!online}
        className="justify-center"
        onClick={() => {
          void again();
        }}
      >
        Send the link again
      </TextAction>
    </Card>
  );
}
