import { LoaderCircle } from "lucide-react";
import { useState } from "react";
import { Link, Navigate, useLocation } from "react-router";
import mailbox from "@/brand/mailbox.svg";
import { buttonVariants } from "@/components/ui/button.tsx";
import { Card } from "@/components/ui/card.tsx";
import { TextAction } from "@/components/ui/text-action.tsx";
import { resendLink } from "../api/auth.ts";
import { showError, toastManager } from "../shell/toasts.tsx";
import { registeredAddress } from "./registered-address.ts";

// /register/sent: "Check your inbox". The address is the one this browser
// saved at the sign-up, not one the server sent back.
export function SentPage() {
  const address = registeredAddress();
  const name = (useLocation().state as { name?: string } | null)?.name;
  const [sending, setSending] = useState(false);

  if (address === null) return <Navigate to="/register" replace />;

  const again = async () => {
    setSending(true);
    try {
      await resendLink(address);
      toastManager.add({ description: `Link sent to ${address}.` });
    } catch {
      showError("The link wasn't sent. Wait a minute and try again.");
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
        <Link to="/" className={buttonVariants()}>
          Back to my lists
        </Link>
        <TextAction to="/register" state={{ name }} className="justify-center">
          Wrong address? Start again
        </TextAction>
        <TextAction
          aria-busy={sending || undefined}
          className="justify-center"
          onClick={() => {
            if (!sending) void again();
          }}
        >
          {sending && (
            <LoaderCircle
              aria-hidden="true"
              className="mr-2 size-4 motion-safe:animate-spin"
            />
          )}
          Send the link again
        </TextAction>
      </Card>
    </>
  );
}
