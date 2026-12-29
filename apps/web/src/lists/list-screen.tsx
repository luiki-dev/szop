// Purpose: the frame shared by a list's screen and the New list screen.
// Logic: layout only; what fills the frame is in list-parts.tsx.
// Exports:
// - `ListHeader`: the header with the back link (to the lists page with the
//   filter it was opened under, or the one `back` names), also for the shell's
//   first frame.
// - `BottomBar`: the bar pinned at the bottom on a phone, also for the lists
//   page.
// - `useBarOffset`: the ref callback that keeps scrolling a focused element
//   into view clear of a pinned bar (APP-1.8).
// - `renaming`: the history state that opens the page with its title field
//   ready, for a row's Rename, and `isRenaming`, which reads it.
// - `openedFrom`: the filter of Lists the page was opened under.

import { ArrowLeft } from "lucide-react";
import { useCallback, type ReactNode } from "react";
import { t } from "@lingui/core/macro";
import { useIsMutating } from "@tanstack/react-query";
import { Link, useLocation } from "react-router";
import { holdsScreen } from "../shell/holds-screen.ts";
import logo from "@/brand/logo.svg";
import { buttonVariants } from "@/components/ui/button.tsx";
import { cn } from "@/lib/utils.ts";

// The bar's real height goes to --bar-offset, which index.css turns into the
// page's scroll padding: Tab never leaves the focused row under the bar. Not
// --toast-offset, which also moves the toasts. The bar needs data-pinned-bar.
export function useBarOffset() {
  return useCallback((bar: HTMLElement | null) => {
    if (!bar || typeof ResizeObserver === "undefined") return;
    const root = document.documentElement.style;
    const observer = new ResizeObserver(() => {
      root.setProperty("--bar-offset", `${String(bar.offsetHeight)}px`);
    });
    observer.observe(bar);
    return () => {
      observer.disconnect();
      root.removeProperty("--bar-offset");
    };
    // Stryker disable next-line ArrayDeclaration: the callback uses nothing from the render, so a constant item gives the same stable callback
  }, []);
}

// A bar pinned to the bottom of a phone's screen, within the thumb's reach,
// with a spacer that keeps the page's last item clear of it.
export function BottomBar({
  children,
  tall = false,
}: {
  children: ReactNode;
  // A box stands above the button, up to three lines: the spacer grows.
  tall?: boolean;
}) {
  const barRef = useBarOffset();
  return (
    <>
      {/* The button's 48 px and the bar's py-3. */}
      <div className={tall ? "h-44" : "h-18"} />
      <div
        ref={barRef}
        data-pinned-bar
        className="fixed inset-x-0 bottom-0 mx-auto flex max-w-column bg-background px-4 py-3 md:px-6"
      >
        {children}
      </div>
    </>
  );
}

// The header of a list's screen, which stands in for the shell's: ← to the
// lists page, the name field, an optional ⋮ menu and the raccoon tile.
export function ListHeader({
  field,
  menu,
  back: given,
  marked = false,
}: {
  field: ReactNode;
  menu?: ReactNode;
  // The menu starts with the mark of a shared list, which takes the logo's
  // room on a phone, so the name keeps its own.
  marked?: boolean;
  back?: { to: string; label: string } | undefined;
}) {
  // While a change holds the screen ← looks and acts disabled; it stays a
  // link, so it keeps its place in the tab order.
  const busy = useIsMutating({ predicate: holdsScreen }) > 0;
  const location = useLocation();
  const back = given ?? {
    to: `/${openedFrom(location.state)?.lists ?? ""}`,
    label: t`Back to lists`,
  };
  return (
    <header className="-ml-2 flex items-start gap-3 pt-2 md:-ml-4 lg:ml-0 lg:pt-0">
      <Link
        to={back.to}
        data-shortcut="back"
        aria-label={back.label}
        {...(busy ? { "aria-disabled": true } : {})}
        onClick={(event) => {
          if (busy) event.preventDefault();
        }}
        className={cn(
          // Stryker disable next-line ObjectLiteral: class names only, no behavior
          // Stryker disable next-line StringLiteral: class names only, no behavior
          buttonVariants({ variant: "ghost", size: "icon" }),
          // Stryker disable next-line StringLiteral: Tailwind class name: jsdom applies no CSS, so no test can tell the change apart
          "aria-disabled:opacity-50",
        )}
      >
        <ArrowLeft aria-hidden="true" />
      </Link>
      {/* -ml-3 puts the name where the shell's phone header puts its title. */}
      <div className="-ml-3 min-w-0 flex-1">{field}</div>
      {menu}
      {/* From lg the sidebar shows the same tile, so the header does not repeat it. */}
      {!marked && (
        <img
          src={logo}
          alt=""
          className="size-12 shrink-0 rounded-control lg:hidden"
        />
      )}
    </header>
  );
}

// The state of the history entry a row's Rename makes.
export const renaming = { rename: true };
// The filter of Lists a row was opened from, which going back keeps: `lists`
// is the address's search, such as "?show=mine".
export const openedFrom = (state: unknown): { lists: string } | null =>
  typeof state === "object" &&
  state !== null &&
  "lists" in state &&
  typeof state.lists === "string"
    ? { lists: state.lists }
    : null;
export const isRenaming = (state: unknown) =>
  typeof state === "object" && state !== null && "rename" in state;
