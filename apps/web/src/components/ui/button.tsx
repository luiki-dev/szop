// Purpose: the one button of the application.
// Logic: the looks and sizes, and the `busy` state: the label stays, a spinner
// shows, and clicks do nothing, also on a submit button. `blocked` looks
// disabled but keeps the focus and the click.
// Exports:
// - `Button`: used by nearly every screen.
// - `buttonVariants`: the same look as class names, for links that look like
//   buttons.

import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import { LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils.ts";

// Copied in by shadcn/ui (style base-nova) and restyled to Szop's roles:
// 48 px tap targets, the 12 px control radius and the sage focus ring
// (visual-design.md, sections 2 and 3). data-focused draws the focus ring
// without focus, for the sample on /design.
const buttonVariants = cva(
  // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
  "relative inline-flex shrink-0 items-center justify-center gap-2 rounded-control border text-base font-semibold whitespace-nowrap transition-colors outline-none select-none focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 aria-disabled:opacity-50 data-focused:ring-3 data-focused:ring-ring data-focused:ring-offset-2 data-focused:ring-offset-background [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-5",
  {
    variants: {
      variant: {
        default:
          "border-transparent bg-primary text-primary-foreground hover:bg-primary-hover",
        outline: "border-input bg-card text-card-foreground hover:bg-hover",
        ghost: "border-transparent text-link hover:bg-hover",
        destructive:
          "border-transparent bg-destructive text-destructive-foreground hover:bg-destructive-hover",
      },
      size: {
        default: "min-h-12 px-4",
        // Inside a taller row: the pill is smaller, its tap area is not.
        // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
        row: "min-h-9 px-3 after:absolute after:inset-x-0 after:-inset-y-1.5",
        icon: "size-12",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Button({
  className,
  variant,
  size,
  busy = false,
  blocked = false,
  onClick,
  children,
  ...props
}: ButtonPrimitive.Props &
  VariantProps<typeof buttonVariants> & {
    // Waiting on the network: full color, the label kept, a spinner before
    // it, clicks ignored. Not `disabled`, so it keeps its color and focus.
    busy?: boolean;
    // An error blocks the action: looks disabled, stays focusable, and the
    // click still runs so the form can move the focus to the error (OP-177).
    blocked?: boolean;
  }) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      aria-busy={busy || undefined}
      aria-disabled={blocked || undefined}
      onClick={(event) => {
        // preventDefault also stops a submit button from submitting.
        if (busy) event.preventDefault();
        else onClick?.(event);
      }}
      {...props}
    >
      {busy && (
        // Two looks, told apart by the button's own w-full: an intrinsic-width
        // button shows the spinner centered over its invisible label; a
        // full-width one shows it before the label, in a zero-size slot that
        // cancels the flex gap. Either way the width is unchanged.
        <span
          data-slot="button-spinner"
          className="absolute inset-0 grid place-items-center [.w-full>&]:relative [.w-full>&]:-mr-2 [.w-full>&]:block [.w-full>&]:size-0"
        >
          <LoaderCircle
            aria-hidden="true"
            className="motion-safe:animate-spin [.w-full>span>&]:absolute [.w-full>span>&]:top-1/2 [.w-full>span>&]:right-2 [.w-full>span>&]:-translate-y-1/2"
          />
        </span>
      )}
      <span
        data-slot="button-label"
        className={cn("contents", busy && "[button:not(.w-full)>&]:invisible")}
      >
        {children}
      </span>
    </ButtonPrimitive>
  );
}

export { Button, buttonVariants };
