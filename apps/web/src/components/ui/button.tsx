import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import { LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils.ts";

// Copied in by shadcn/ui (style base-nova) and restyled to Szop's roles:
// 48 px tap targets, the 12 px control radius and the sage focus ring
// (visual-design.md, sections 2 and 3). data-focused draws the focus ring
// without focus, for the sample on /design.
const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-control border border-transparent text-base font-semibold whitespace-nowrap transition-colors outline-none select-none focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 data-focused:ring-3 data-focused:ring-ring data-focused:ring-offset-2 data-focused:ring-offset-background [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-5",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary-hover",
        outline: "border-input bg-card text-card-foreground hover:bg-hover",
        ghost: "text-link hover:bg-hover",
        destructive:
          "bg-destructive text-destructive-foreground hover:bg-destructive-hover",
      },
      size: {
        default: "min-h-12 px-4",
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
  variant = "default",
  size = "default",
  busy = false,
  onClick,
  children,
  ...props
}: ButtonPrimitive.Props &
  VariantProps<typeof buttonVariants> & {
    // Waiting on the network: full color, the label kept, a spinner before
    // it, clicks ignored. Not `disabled`, so it keeps its color and focus.
    busy?: boolean;
  }) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      aria-busy={busy || undefined}
      onClick={(event) => {
        // preventDefault also stops a submit button from submitting.
        if (busy) event.preventDefault();
        else onClick?.(event);
      }}
      {...props}
    >
      {busy && (
        // A zero-size slot that cancels the gap: the spinner hangs before the
        // label without adding width, so the button keeps its size. On a
        // button narrower than the spinner it reaches into the padding.
        <span data-slot="button-spinner" className="relative -mr-2 size-0">
          <LoaderCircle
            aria-hidden="true"
            className="absolute top-1/2 right-2 -translate-y-1/2 motion-safe:animate-spin"
          />
        </span>
      )}
      {children}
    </ButtonPrimitive>
  );
}

export { Button, buttonVariants };
