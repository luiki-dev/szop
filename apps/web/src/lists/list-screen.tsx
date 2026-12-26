// Purpose: the parts shared by a list's screen and the New list screen.
// Logic: the title field checks the name, saves it on Enter or on leaving the
// field, and Escape brings the old name back; it takes the focus when a row's
// Rename opened the page. Offline it is read only; a
// connection lost while it is edited puts the old name back instead of saving.
// The other parts are layout.
// Exports:
// - `TitleField`: the list's name as an editable title.
// - `ListHeader`: the header with the back link (to the lists page, or the
//   one `back` names), also for the shell's first frame.
// - `EmptyList`: what a list or a template without items shows.
// - `BottomBar`: the bar pinned at the bottom on a phone, also for the lists
//   page.
// - `useBarOffset`: the ref callback that keeps scrolling a focused element
//   into view clear of a pinned bar (APP-1.8).
// - `renaming`: the history state that opens the page with its title field
//   ready, for a row's Rename.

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
import { t } from "@lingui/core/macro";
import { useIsMutating } from "@tanstack/react-query";
import { Link, useLocation, useNavigate } from "react-router";
import { listNameSchema } from "@szop/shared";
import { holdsScreen } from "../shell/holds-screen.ts";
import { useOnline } from "../shell/use-online.ts";
import logo from "@/brand/logo.svg";
import raccoon from "@/brand/raccoon.svg";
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
  back = { to: "/", label: t`Back to lists` },
}: {
  field: ReactNode;
  menu?: ReactNode;
  back?: { to: string; label: string } | undefined;
}) {
  // While a change holds the screen ← looks and acts disabled; it stays a
  // link, so it keeps its place in the tab order.
  const busy = useIsMutating({ predicate: holdsScreen }) > 0;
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
      <img
        src={logo}
        alt=""
        className="size-12 shrink-0 rounded-control lg:hidden"
      />
    </header>
  );
}

// The state of the history entry a row's Rename makes.
export const renaming = { rename: true };
const isRenaming = (state: unknown) =>
  typeof state === "object" && state !== null && "rename" in state;

// The list's name: at rest it reads as the title, with a dotted underline as
// the only hint that it can be edited; focused it becomes a field. Enter
// saves, Esc puts the old name back, and, with saveOnBlur, so does leaving
// the field; Enter also leaves it (#416). An empty name is never saved.
// Offline it is read only, without the underline; a connection lost while the
// name is edited puts the saved one back when the person finishes.
export function TitleField({
  initial,
  label = t`List name`,
  autoFocus,
  saveOnBlur,
  inputRef,
  onSave,
  onCancel,
}: {
  initial: string;
  label?: string;
  autoFocus?: boolean;
  saveOnBlur?: boolean;
  inputRef?: RefObject<HTMLInputElement | null>;
  onSave: (name: string) => void;
  onCancel: () => void;
}) {
  const [value, setValue] = useState(initial);
  const [seen, setSeen] = useState(initial);
  const [focused, setFocused] = useState(false);
  const [tooLong, setTooLong] = useState<string>();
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

  const online = useOnline();
  // Focused or typed in while online. A focus that starts offline does not
  // count, or the tap itself would make the field editable.
  const [editing, setEditing] = useState(false);
  function commit() {
    if (!online) {
      setValue(initial);
      setTooLong(undefined);
      return;
    }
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
    if (parsed.data !== initial) onSave(parsed.data);
  }

  // A row's Rename opens the page to rename it here; the state is spent, so
  // Back does not ask again.
  const location = useLocation();
  const navigate = useNavigate();
  const asked = isRenaming(location.state);
  useEffect(() => {
    if (!asked) return;
    field.current?.focus();
    field.current?.select();
    void navigate(location, {
      replace: true,
      state: null,
      preventScrollReset: true,
    });
  }, [asked, field, navigate, location]);

  const message = tooLong;
  const errorId = useId();
  const input = (
    <input
      ref={field}
      value={value}
      autoFocus={autoFocus}
      readOnly={!online && !editing}
      maxLength={100}
      placeholder={label}
      aria-label={label}
      aria-invalid={message ? true : undefined}
      aria-describedby={message ? errorId : undefined}
      className={cn(
        // Stryker disable next-line StringLiteral: Tailwind class name: jsdom applies no CSS, so no test can tell the change apart
        "h-12 w-full truncate rounded-control px-2 text-xl font-extrabold outline-none focus:ring-3 focus:ring-ring",
        // Stryker disable next-line StringLiteral: Tailwind class name: jsdom applies no CSS, so no test can tell the change apart
        "bg-transparent underline decoration-input decoration-dotted decoration-2 underline-offset-2 placeholder:underline placeholder:decoration-input placeholder:decoration-dotted placeholder:decoration-2 placeholder:underline-offset-2 read-only:no-underline focus:bg-card focus:no-underline focus:placeholder:no-underline",
      )}
      onChange={(event) => {
        setValue(event.target.value);
        // Focused offline, then the connection came back.
        setEditing(true);
      }}
      onFocus={() => {
        setFocused(true);
        setEditing(online);
        cancelled.current = false;
      }}
      onKeyDown={(event) => {
        // With saveOnBlur, leaving the field is what saves.
        if (event.key === "Enter") {
          // Stryker disable next-line OptionalChaining: the ref is set while the field is mounted
          if (saveOnBlur) field.current?.blur();
          else commit();
        }
        if (event.key === "Escape") {
          cancelled.current = true;
          setValue(initial);
          setTooLong(undefined);
          onCancel();
        }
      }}
      onBlur={() => {
        setFocused(false);
        setEditing(false);
        if (saveOnBlur && !cancelled.current) commit();
      }}
    />
  );
  return (
    <>
      {input}
      {message && (
        <p
          id={errorId}
          role="alert"
          className="flex items-start gap-1 px-2 pt-1 text-sm font-semibold text-destructive-text"
        >
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {message}
        </p>
      )}
    </>
  );
}

// The empty list's body. The raccoon peeks in from the left edge, halfway
// down, so the add bar does not cover it; from lg, from under
// the sidebar's right edge (the sidebar is w-64 and paints over it). Only the
// top of its head shows, down to just below the eyes.
export function EmptyList({
  text = t`Nothing on this list yet`,
}: {
  text?: string;
}) {
  return (
    <>
      <p className="mt-16 text-center text-xl font-semibold text-muted-foreground">
        {text}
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
