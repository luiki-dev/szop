// Purpose: the account's part of the menu.
// Logic: a guest gets Log in and Create account; an account gets its name, its
// email and Log out, which leaves the account (leave-account.ts).
// Offline, all three are off.
// Exports: `AccountBox`, for menu.tsx.

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { t } from "@lingui/core/macro";
import { Link, useLocation, useNavigate } from "react-router";
import { Button, buttonVariants } from "@/components/ui/button.tsx";
import { inertLink, TextAction } from "@/components/ui/text-action.tsx";
import { cn } from "@/lib/utils.ts";
import { signOut } from "../api/auth.ts";
import { leaveAccount } from "./leave-account.ts";
import { showError } from "./toasts.tsx";
import { useSession } from "./use-session.ts";
import { useOnline } from "./use-online.ts";

// The bottom of the menu, above the API status (ph-18b-journey-v5.html): a
// guest's way in, or the account's name, email and "Log out".
export function AccountBox({ onNavigate }: { onNavigate?: () => void }) {
  const online = useOnline();
  const { user, loading } = useSession();
  const { pathname } = useLocation();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [leaving, setLeaving] = useState(false);
  // Nothing while the session loads: an account holder never sees the guest box.
  if (loading) return null;
  const inert = online ? undefined : inertLink;
  // Then Lists for a new visitor: the next write finds no session and signs in
  // a new guest (ADR 0081, decision 9). A failure changes nothing but the toast.
  const logOut = async () => {
    setLeaving(true);
    try {
      await signOut();
    } catch {
      showError(t`Couldn't log out. Check your connection and try again.`);
      setLeaving(false);
      return;
    }
    await leaveAccount(queryClient, navigate);
    onNavigate?.();
    // The button is gone (on a wide screen it is the menu's own): keep the
    // focus in the page, not on the body.
    // Stryker disable next-line OptionalChaining: the shell always renders main
    document.querySelector("main")?.focus();
    // On a wide screen the box stays mounted for the next login (#475).
    setLeaving(false);
  };
  if (user) {
    return (
      <div className="flex flex-col gap-1.5 rounded-surface bg-muted p-3">
        <span className="text-sm font-bold break-words">{user.name}</span>
        <span className="text-sm wrap-anywhere text-muted-foreground">
          {user.email}
        </span>
        <Button
          variant="outline"
          busy={leaving}
          disabled={!online}
          onClick={() => void logOut()}
        >
          {t`Log out`}
        </Button>
      </div>
    );
  }
  // On its own page an entry looks like the menu's current page, not a button.
  const current = (to: string) => (pathname === to ? "page" : undefined);
  return (
    <div className="flex flex-col gap-1.5 rounded-surface bg-muted p-3">
      <span className="text-sm">{t`Keep your lists on every device.`}</span>
      <Link
        to="/login"
        data-shortcut="go-login"
        onClick={onNavigate}
        {...inert}
        aria-current={current("/login")}
        className={cn(
          buttonVariants(),
          current("/login") && "bg-accent text-link hover:bg-accent",
          inert?.className,
        )}
      >
        {t`Log in`}
      </Link>
      <p className="mt-2 flex flex-wrap items-center justify-center gap-1 text-center text-sm">
        {t`No account?`}
        <TextAction
          to="/register"
          onClick={onNavigate}
          {...inert}
          aria-current={current("/register")}
          className={cn("text-sm", inert?.className)}
        >
          {t`Create account`}
        </TextAction>
      </p>
    </div>
  );
}
