// Purpose: the page at /verify, which confirms an address with the token from
// the email.
// Logic: takes the token out of the address bar first and makes the call once.
// Then it goes to Lists, or to /join when an invitation is saved, with a toast,
// says that the link is not valid, or offers to try again.
// Exports: `VerifyPage`, through pages.ts.

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { t } from "@lingui/core/macro";
import { Link, useNavigate, useSearchParams } from "react-router";
import brokenLink from "@/brand/broken-link.svg";
import hourglass from "@/brand/hourglass.svg";
import { Button, buttonVariants } from "@/components/ui/button.tsx";
import { Card } from "@/components/ui/card.tsx";
import { CardFooterLine } from "@/components/ui/text-action.tsx";
import { cn } from "@/lib/utils.ts";
import { useDelayedShow } from "@/components/ui/skeleton.tsx";
import { getWorkspace, verifyEmail } from "../api/auth.ts";
import { toastManager } from "../shell/toasts.tsx";
import { forgetRegisteredAddress } from "./registered-address.ts";
import { useOnline } from "../shell/use-online.ts";
import { moveJoin } from "../sharing/join-token.ts";

// /verify?token=…: the token leaves the address before the call (NFR-4.8),
// so a reload, or no token at all, is "Link not valid" with no call.
export function VerifyPage() {
  const online = useOnline();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [params] = useSearchParams();
  const [token] = useState(params.get("token"));
  const [status, setStatus] = useState<"pending" | "refused" | "failed">(
    token === null
      ? "refused"
      : // Stryker disable next-line StringLiteral: an unknown status renders as pending
        "pending",
  );
  const started = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  // A confirmation that comes within 300 ms shows no wait at all (NFR-3.4).
  const waiting = useDelayedShow(status === "pending");

  // The effect and "Try again" both run this, with the token kept in memory.
  const verify = useCallback(
    async (token: string) => {
      // Stryker disable next-line StringLiteral: an unknown status renders as pending
      setStatus("pending");
      const result = await verifyEmail(token);
      if (result !== "verified") {
        setStatus(result);
        return;
      }
      forgetRegisteredAddress();
      // The workspace was moved only when the guest's lists were kept, so an
      // account that has one now is the one holding them.
      const kept = await getWorkspace().then(
        (workspace) => workspace.hasWorkspace,
        // Stryker disable next-line ArrowFunction: only whether the lists were kept is read, and false and undefined both say no
        () => false,
      );
      toastManager.add({
        description: kept
          ? t`Welcome! Your lists are in your account now.`
          : t`Welcome!`,
      });
      // The cookie is the account's now: drop the guest's cached answers.
      void queryClient.resetQueries();
      await navigate(moveJoin() ? "/join" : "/", { replace: true });
    },
    // Stryker disable next-line ArrayDeclaration: both are stable for the page's life
    [navigate, queryClient],
  );

  useEffect(
    () => {
      if (token === null || started.current) return;
      started.current = true;
      window.history.replaceState(
        window.history.state,
        // Stryker disable next-line StringLiteral: browsers ignore replaceState's title
        "",
        "/verify",
      );
      void verify(token);
    },
    // Stryker disable next-line ArrayDeclaration: the token and verify are stable, and `started` guards the rerun
    [token, verify],
  );

  useEffect(() => {
    // Stryker disable next-line ConditionalExpression: the ref is empty only when the state is not shown
    // Stryker disable next-line OptionalChaining: the ref is empty only when the state is not shown
    if (status === "failed") heading.current?.focus();
  }, [status]);

  if (status === "refused") {
    return (
      <>
        <Card picture={{ src: brokenLink, alt: "" }}>
          <h2 className="text-center text-lg font-bold">{t`Link not valid`}</h2>
          <p className="text-center">
            {t`This link no longer works. It may have expired, or you may have used it already.`}
          </p>
          <Link
            to="/register/resend"
            // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
            className={cn(buttonVariants(), "mt-3")}
          >
            {t`Send a new link`}
          </Link>
        </Card>
        <CardFooterLine
          question={t`Already confirmed your address?`}
          to="/login"
        >
          {t`Log in`}
        </CardFooterLine>
      </>
    );
  }
  if (
    status === "failed" &&
    // Stryker disable next-line ConditionalExpression: only narrows the type
    token !== null
  ) {
    return (
      <Card picture={{ src: hourglass, alt: "" }}>
        <div role="alert" className="text-center">
          <h2
            ref={heading}
            tabIndex={-1}
            className="text-lg font-bold outline-none"
          >
            {t`Your address isn't confirmed yet.`}
          </h2>
          <p>{t`We couldn't reach Szop. Check your connection and try again.`}</p>
        </div>
        <Button
          disabled={!online}
          className="mt-3"
          onClick={() => {
            void verify(token);
          }}
        >
          {t`Try again`}
        </Button>
        <p className="text-center text-sm">
          {t`Your link still works: you can also open it from the email again.`}
        </p>
      </Card>
    );
  }
  if (!waiting) return null;
  return (
    <Card picture={{ src: hourglass, alt: "" }}>
      <p role="status" className="text-center">
        {t`Confirming your address…`}
      </p>
    </Card>
  );
}
