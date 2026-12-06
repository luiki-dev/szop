import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { Button, buttonVariants } from "@/components/ui/button.tsx";
import { cn } from "@/lib/utils.ts";
import { signOut } from "../api/auth.ts";
import { showError } from "./toasts.tsx";
import { useSession } from "./use-session.ts";

// The bottom of the menu, above the API status (ph-18b-journey-v5.html): a
// guest's way in, or the account's name, email and "Log out".
export function AccountBox({ onNavigate }: { onNavigate?: () => void }) {
  const { user, loading } = useSession();
  const { pathname } = useLocation();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [leaving, setLeaving] = useState(false);
  // Nothing while the session loads: an account holder never sees the guest box.
  if (loading) return null;
  // The guest's session and no lists, then Lists: the next request finds no
  // session and signs in a new guest (ADR 0081, decision 9). Nothing is reset,
  // so Lists draws at once, with no skeleton (NFR-3.4). A failure changes
  // nothing but the toast.
  const logOut = async () => {
    setLeaving(true);
    try {
      await signOut();
    } catch {
      showError("Couldn't log out. Check your connection and try again.");
      setLeaving(false);
      return;
    }
    queryClient.setQueryData(["session"], null);
    queryClient.setQueryData(["lists"], []);
    await navigate("/");
    // The account's other answers are not in use any more.
    queryClient.removeQueries({
      predicate: ({ queryKey: [first, second] }) =>
        first === "import" || (first === "lists" && second !== undefined),
    });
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
      <div className="flex flex-col gap-1.5 rounded-surface bg-muted p-2.5">
        <span className="text-sm font-bold break-words">{user.name}</span>
        <span className="text-xs wrap-anywhere text-muted-foreground">
          {user.email}
        </span>
        <Button
          variant="outline"
          disabled={leaving}
          onClick={() => void logOut()}
        >
          Log out
        </Button>
      </div>
    );
  }
  // On its own page an entry looks like the menu's current page, not a button.
  const current = (to: string) => (pathname === to ? "page" : undefined);
  return (
    <div className="flex flex-col gap-1.5 rounded-surface bg-muted p-2.5">
      <span className="text-xs">Keep your lists on every device.</span>
      <Link
        to="/login"
        onClick={onNavigate}
        aria-current={current("/login")}
        className={cn(
          buttonVariants(),
          current("/login") && "bg-accent text-link hover:bg-accent",
        )}
      >
        Log in
      </Link>
      <p className="mt-2 flex flex-wrap items-center justify-center gap-1 text-center text-[13px]">
        No account?
        <Link
          to="/register"
          onClick={onNavigate}
          aria-current={current("/register")}
          className={cn(
            // Stryker disable next-line StringLiteral: jsdom applies no CSS
            "inline-flex min-h-12 items-center text-sm font-semibold underline",
            // Stryker disable next-line StringLiteral: jsdom applies no CSS; aria-current carries the behaviour
            current("/register") ? "text-accent-foreground" : "text-link",
          )}
        >
          Create account
        </Link>
      </p>
    </div>
  );
}
