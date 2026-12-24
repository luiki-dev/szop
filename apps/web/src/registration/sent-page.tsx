// Purpose: the page at /register/sent, "Check your inbox".
// Logic: shows the address saved in this browser and sends the link again;
// without a saved address it goes to /register.
// Exports: `SentPage`, through pages.ts.

import { useState } from "react";
import { Link, Navigate, useLocation } from "react-router";
import mailbox from "@/brand/mailbox.svg";
import { buttonVariants } from "@/components/ui/button.tsx";
import { Card } from "@/components/ui/card.tsx";
import { TextAction } from "@/components/ui/text-action.tsx";
import { resendLink } from "../api/auth.ts";
import { refusalText } from "../api/client.ts";
import { FormError } from "@/components/ui/form-error.tsx";
import { showError, toastManager } from "../shell/toasts.tsx";
import { linkUnavailable } from "./resend-page.tsx";
import { registeredAddress } from "./registered-address.ts";
import { useOnline } from "../shell/use-online.ts";

// /register/sent: "Check your inbox". The address is the one this browser
// saved at the sign-up, not one the server sent back.
export function SentPage() {
  const online = useOnline();
  const address = registeredAddress();
  const name = (useLocation().state as { name?: string } | null)?.name;
  const [sending, setSending] = useState(false);
  const [refused, setRefused] = useState<string>();

  if (address === null) return <Navigate to="/register" replace />;

  const again = async () => {
    setSending(true);
    setRefused(undefined);
    try {
      await resendLink(address);
      toastManager.add({ description: `Link sent to ${address}.` });
    } catch (error) {
      const stay = refusalText(error, linkUnavailable);
      if (stay) setRefused(stay);
      else showError("The link wasn't sent. Wait a minute and try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <Card picture={{ src: mailbox, alt: "" }}>
        <p className="text-center">
          We sent a link to
          <br />
          <b className="wrap-anywhere">{address}</b>.
          <br />
          Open it to confirm your address.
        </p>
        <p className="text-center text-xs text-muted-foreground">
          Until then you stay a guest, and your lists stay in this browser.
        </p>
        {refused && <FormError>{refused}</FormError>}
        <Link to="/" className={buttonVariants()}>
          Back to my lists
        </Link>
        <TextAction to="/register" state={{ name }} className="justify-center">
          Wrong address? Start again
        </TextAction>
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
    </>
  );
}
