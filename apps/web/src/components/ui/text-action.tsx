// Purpose: an action that looks like a link: a real link, or a button.
// Logic: while `busy` it shows a spinner and ignores clicks; a link with
// `inertLink` on it cannot be used at all.
// Exports:
// - `inertLink`: the props that turn a link off, also for a link that looks
//   like a button.
// - `TextAction`: the action, for many screens.
// - `CardFooterLine`: the line below a card, such as "No account? Create
//   account", for the registration and import pages.

import type { ButtonHTMLAttributes, MouseEvent, ReactNode } from "react";
import { LoaderCircle } from "lucide-react";
import { Link, type LinkProps } from "react-router";
import { cn } from "@/lib/utils.ts";

// A link, or a button that reads as one (ADR 0086, decision 13): link color,
// semibold, underlined, the size of the text around it, 48 px of tap height
// and the buttons' focus ring.
const textActionClass = (
  tone: "default" | "destructive" | undefined,
  className?: string,
) =>
  cn(
    "inline-flex min-h-12 cursor-pointer items-center rounded-control font-semibold underline outline-none focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50",
    tone === "destructive" ? "text-destructive" : "text-link",
    className,
  );

// `busy`: the action waits on the network (ADR 0086, decision 7): a spinner
// before the label, clicks ignored, `aria-busy`.
type Tone = { tone?: "default" | "destructive"; busy?: boolean };

const spinner = (
  <LoaderCircle
    aria-hidden="true"
    className="mr-2 size-4 motion-safe:animate-spin"
  />
);

export function TextAction(
  props: (
    | ({ to: LinkProps["to"] } & LinkProps)
    | ({ to?: undefined } & ButtonHTMLAttributes<HTMLButtonElement>)
  ) &
    Tone,
) {
  const { tone, busy, className, children, ...rest } = props;
  const busyProps = { "aria-busy": busy || undefined };
  const content = (
    <>
      {busy && spinner}
      {children}
    </>
  );
  if (rest.to !== undefined) {
    return (
      <Link
        {...busyProps}
        {...rest}
        // preventDefault also stops the link from navigating.
        onClick={(event) => {
          if (busy) event.preventDefault();
          else rest.onClick?.(event);
        }}
        className={textActionClass(tone, className)}
      >
        {content}
      </Link>
    );
  }
  return (
    <button
      type="button"
      {...busyProps}
      {...rest}
      onClick={(event) => {
        // A type="button" has no default action to stop.
        if (!busy) rest.onClick?.(event);
      }}
      className={textActionClass(tone, className)}
    >
      {content}
    </button>
  );
}

// A link has no `disabled`: these leave it inert and say so. Assistive
// technology fires a click that CSS cannot stop.
export const inertLink = {
  "aria-disabled": true,
  tabIndex: -1,
  onClick: (event: MouseEvent) => {
    event.preventDefault();
  },
  className: "pointer-events-none opacity-50",
} as const;

// The line under a card: "No account? Create account". On a page whose card
// is a form it is a sibling of the card, never inside it.
export function CardFooterLine({
  question,
  to,
  disabled,
  busy,
  shortcut,
  children,
}: {
  question: string;
  to: LinkProps["to"];
  // Leaves the link inert.
  disabled?: boolean;
  // The move waits for its data (ADR 0086, decision 7): a spinner, no more clicks.
  busy?: boolean;
  // The keyboard's shortcut that clicks it.
  shortcut?: string;
  children: ReactNode;
}) {
  return (
    <p className="mt-3 flex flex-wrap items-center justify-center gap-x-1 text-center text-sm">
      {question}{" "}
      <TextAction
        to={to}
        busy={busy}
        data-shortcut={shortcut}
        {...(disabled ? inertLink : {})}
      >
        {children}
      </TextAction>
    </p>
  );
}
