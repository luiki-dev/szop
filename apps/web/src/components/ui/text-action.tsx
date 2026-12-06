import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Link, type LinkProps } from "react-router";
import { cn } from "@/lib/utils.ts";

// A link, or a button that reads as one (ADR 0086, decision 13): link color,
// semibold, underlined, the size of the text around it, 48 px of tap height
// and the buttons' focus ring.
const textActionClass = (tone: "default" | "destructive", className?: string) =>
  cn(
    "inline-flex min-h-12 cursor-pointer items-center rounded-control font-semibold underline outline-none focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50",
    tone === "destructive" ? "text-destructive" : "text-link",
    className,
  );

type Tone = { tone?: "default" | "destructive" };

export function TextAction(
  props: (
    | ({ to: LinkProps["to"] } & LinkProps)
    | ({ to?: undefined } & ButtonHTMLAttributes<HTMLButtonElement>)
  ) &
    Tone,
) {
  const { tone = "default", className, ...rest } = props;
  if (rest.to !== undefined) {
    return <Link {...rest} className={textActionClass(tone, className)} />;
  }
  return (
    <button
      type="button"
      {...rest}
      className={textActionClass(tone, className)}
    />
  );
}

// The line under a card: "No account? Create account". On a page whose card
// is a form it is a sibling of the card, never inside it.
export function CardFooterLine({
  question,
  to,
  disabled,
  children,
}: {
  question: string;
  to: LinkProps["to"];
  // A link has no `disabled`: it is left inert and says so.
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <p className="mt-3 flex flex-wrap items-center justify-center gap-x-1 text-center text-sm">
      {question}{" "}
      <TextAction
        to={to}
        aria-disabled={disabled ? true : undefined}
        tabIndex={disabled ? -1 : undefined}
        className={disabled ? "pointer-events-none opacity-50" : undefined}
      >
        {children}
      </TextAction>
    </p>
  );
}
