// Purpose: the parts shared by a list's screen and the New list screen.
// Logic: the title field checks the name, saves it on Enter or on leaving the
// field, and Escape brings the old name back. The other parts are layout.
// Exports:
// - `TitleField`: the list's name as an editable title.
// - `ListHeader`: the header with the back link, also for the shell's first
//   frame.
// - `EmptyList`: what a list without items shows.
// - `BottomBar`: the bar pinned at the bottom on a phone, also for the lists
//   page.
// - `useBarOffset`: the ref callback that keeps scrolling a focused element
//   into view clear of a pinned bar (APP-1.8).

import { ArrowDown, ArrowLeft, CircleAlert } from "lucide-react";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { useIsMutating } from "@tanstack/react-query";
import { Link } from "react-router";
import { listNameSchema } from "@szop/shared";
import logo from "@/brand/logo.svg";
import raccoon from "@/brand/raccoon.svg";
import { Button, buttonVariants } from "@/components/ui/button.tsx";
import { FormError } from "@/components/ui/form-error.tsx";
import { cn } from "@/lib/utils.ts";
import { desktopQuery, useMediaQuery } from "../shell/use-media-query.ts";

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
}: {
  field: ReactNode;
  menu?: ReactNode;
}) {
  // While a change is in flight ← looks and acts disabled; it stays a link, so
  // it keeps its place in the tab order.
  const busy = useIsMutating() > 0;
  return (
    <header className="-ml-2 flex items-start gap-3 pt-2 md:-ml-4 lg:ml-0 lg:pt-0">
      <Link
        to="/"
        aria-label="Back to lists"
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
      <img
        src={logo}
        alt=""
        className="size-12 shrink-0 rounded-control lg:hidden"
      />
    </header>
  );
}

// The list's name: at rest it reads as the title, with a dotted underline as
// the only hint that it can be edited; focused it becomes a field. Enter
// saves, Esc puts the old name back, and, with saveOnBlur, so does leaving
// the field; Enter also leaves it (#416). An empty name is never saved. With create, the list does not
// exist yet: the field stays a bordered field, and a Create button does what
// Enter does (pinned at the bottom on a phone, beside the field on a desktop).
export function TitleField({
  initial,
  autoFocus,
  saveOnBlur,
  create,
  selectOnMount,
  inputRef,
  pending = false,
  error,
  onSave,
  onCancel,
}: {
  initial: string;
  autoFocus?: boolean;
  saveOnBlur?: boolean;
  create?: boolean;
  // The name given beforehand is selected, so typing replaces it (a duplicate).
  selectOnMount?: boolean;
  inputRef?: RefObject<HTMLInputElement | null>;
  pending?: boolean;
  error?: string;
  onSave: (name: string) => void;
  onCancel: () => void;
}) {
  const [value, setValue] = useState(initial);
  const [seen, setSeen] = useState(initial);
  const [focused, setFocused] = useState(false);
  const [tooLong, setTooLong] = useState<string>();
  const desktop = useMediaQuery(desktopQuery);
  const ownRef = useRef<HTMLInputElement>(null);
  const field = inputRef ?? ownRef;
  // Stryker disable next-line BooleanLiteral: onFocus resets it before any blur can happen, so the initial value is never read
  const cancelled = useRef(false);
  // The server's answer replaces what the field shows, unless the person is
  // typing in it: a rename is optimistic, so a failure arrives while the field
  // is still editable.
  if (seen !== initial) {
    setSeen(initial);
    if (!focused) setValue(initial);
  }

  function commit() {
    if (pending) return;
    const parsed = listNameSchema.safeParse(value);
    if (!parsed.success) {
      if (value.trim() === "") setValue(initial);
      else {
        // Stryker disable next-line OptionalChaining: a failed parse has at least one issue
        setTooLong(parsed.error.issues[0]?.message);
      }
      return;
    }
    setTooLong(undefined);
    // A new list is saved as it stands, also with the name it was given.
    if (create || parsed.data !== initial) onSave(parsed.data);
  }

  useEffect(() => {
    if (selectOnMount) field.current?.select();
    // Stryker disable next-line ArrayDeclaration: the dependency list of a run-once effect; a constant item behaves the same
  }, [selectOnMount, field]);

  const valid = listNameSchema.safeParse(value);
  // With create, the reason Create is disabled shows as soon as it is typed.
  const live =
    create && value.trim() !== "" && !valid.success
      ? // Stryker disable next-line OptionalChaining: a failed parse has at least one issue
        valid.error.issues[0]?.message
      : undefined;
  const message = tooLong ?? live ?? error;
  const errorId = useId();
  const createButton = create && (
    <Button
      disabled={!valid.success}
      busy={pending}
      // Stryker disable next-line StringLiteral: Tailwind class name: jsdom applies no CSS, so no test can tell the change apart
      className={desktop ? "shrink-0" : "w-full"}
      onClick={commit}
    >
      Create
    </Button>
  );
  const input = (
    <input
      ref={field}
      value={value}
      autoFocus={autoFocus}
      readOnly={pending}
      maxLength={100}
      placeholder="List name"
      aria-label="List name"
      aria-invalid={message ? true : undefined}
      aria-describedby={message ? errorId : undefined}
      className={cn(
        // Stryker disable next-line StringLiteral: Tailwind class name: jsdom applies no CSS, so no test can tell the change apart
        "h-12 w-full truncate rounded-control px-2 text-xl font-extrabold outline-none focus:ring-3 focus:ring-ring",
        create
          ? "border-2 border-input bg-card"
          : // Stryker disable next-line StringLiteral: Tailwind class name: jsdom applies no CSS, so no test can tell the change apart
            "bg-transparent underline decoration-input decoration-dotted decoration-2 underline-offset-2 placeholder:underline placeholder:decoration-input placeholder:decoration-dotted placeholder:decoration-2 placeholder:underline-offset-2 focus:bg-card focus:no-underline focus:placeholder:no-underline",
      )}
      onChange={(event) => {
        setValue(event.target.value);
      }}
      onFocus={() => {
        setFocused(true);
        cancelled.current = false;
      }}
      onKeyDown={(event) => {
        // With saveOnBlur, leaving the field is what saves.
        if (event.key === "Enter") {
          // Stryker disable next-line OptionalChaining: the ref is set while the field is mounted
          if (saveOnBlur) field.current?.blur();
          else commit();
        }
        if (event.key === "Escape" && !pending) {
          cancelled.current = true;
          setValue(initial);
          setTooLong(undefined);
          onCancel();
        }
      }}
      onBlur={() => {
        setFocused(false);
        if (saveOnBlur && !cancelled.current) commit();
      }}
    />
  );
  return (
    <>
      {create && desktop ? (
        <div className="flex gap-2">
          {input}
          {createButton}
        </div>
      ) : (
        input
      )}
      {/* The refusal of a send is the red box; a typing error stays a line. */}
      {message && message === error ? (
        <div className="mt-3">
          <FormError id={errorId} focus={false}>
            {message}
          </FormError>
        </div>
      ) : (
        message && (
          <p
            id={errorId}
            role="alert"
            className="flex items-start gap-1 px-2 pt-1 text-sm font-semibold text-destructive-text"
          >
            <CircleAlert
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0"
            />
            {message}
          </p>
        )
      )}
      {/* After the message: the bar's spacer would push it down the screen. */}
      {create && !desktop && <BottomBar>{createButton}</BottomBar>}
    </>
  );
}

// The empty list's body. The raccoon peeks in from the left edge, halfway
// down, so the add bar does not cover it; from lg, from under
// the sidebar's right edge (the sidebar is w-64 and paints over it). Only the
// top of its head shows, down to just below the eyes.
export function EmptyList() {
  return (
    <>
      <p className="mt-16 text-center text-xl font-semibold text-muted-foreground">
        Nothing on this list yet
      </p>
      <ArrowDown
        aria-hidden="true"
        className="mx-auto mt-3 size-6 text-muted-foreground"
      />
      <img
        src={raccoon}
        alt=""
        aria-hidden="true"
        width={200}
        height={200}
        className="pointer-events-none fixed top-1/2 decor-raccoon z-behind -translate-y-1/2 rotate-90 opacity-55 grayscale"
      />
    </>
  );
}
