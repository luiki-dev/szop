// Purpose: what fills the frame of a list's screen: the name as a title and
// the body of a list without items.
// Logic: the title field checks the name, saves it on Enter or on leaving the
// field, and Escape brings the old name back; it takes the focus when a row's
// Rename opened the page. Only a name that was typed is kept and saved: a field
// just in focus follows another person's change (SYN-1.5). Offline it is read
// only; a connection lost while it is edited puts the old name back instead of
// saving.
// Exports:
// - `TitleField`: the list's name as an editable title.
// - `EmptyList`: what a list or a template without items shows.

import { ArrowDown, CircleAlert } from "lucide-react";
import { useEffect, useId, useRef, useState, type RefObject } from "react";
import { t } from "@lingui/core/macro";
import { useLocation, useNavigate } from "react-router";
import { listNameSchema } from "@szop/shared";
import { useOnline } from "../shell/use-online.ts";
import raccoon from "@/brand/raccoon.svg";
import { cn } from "@/lib/utils.ts";
import { isRenaming, openedFrom } from "./list-screen.tsx";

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
  // What was typed and is not saved yet.
  const [typed, setTyped] = useState<string>();
  const [seen, setSeen] = useState(initial);
  const [focused, setFocused] = useState(false);
  const [tooLong, setTooLong] = useState<string>();
  const ownRef = useRef<HTMLInputElement>(null);
  const field = inputRef ?? ownRef;
  // Stryker disable next-line BooleanLiteral: onFocus resets it before any blur can happen, so the initial value is never read
  const cancelled = useRef(false);
  const forget = () => {
    setTyped(undefined);
    setTooLong(undefined);
  };
  // The server's answer replaces what the field shows, unless the person is
  // typing in it: a rename is optimistic, so a failure arrives while the field
  // is still editable.
  if (seen !== initial) {
    setSeen(initial);
    if (!focused || typed === initial) forget();
  }

  const online = useOnline();
  // Focused or typed in while online. A focus that starts offline does not
  // count, or the tap itself would make the field editable.
  const [editing, setEditing] = useState(false);
  function commit() {
    if (!online || typed === undefined) {
      forget();
      return;
    }
    const parsed = listNameSchema.safeParse(typed);
    if (!parsed.success) {
      if (typed.trim() === "") forget();
      else {
        // Stryker disable next-line OptionalChaining: a failed parse has at least one issue
        setTooLong(parsed.error.issues[0]?.message);
      }
      return;
    }
    forget();
    if (parsed.data === initial) return;
    // Until it comes back as the list's name.
    setTyped(parsed.data);
    onSave(parsed.data);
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
      state: openedFrom(location.state),
      preventScrollReset: true,
    });
  }, [asked, field, navigate, location]);

  const message = tooLong;
  const errorId = useId();
  const input = (
    <input
      ref={field}
      value={typed ?? initial}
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
        const next = event.target.value;
        setTyped(next === initial ? undefined : next);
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
          forget();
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
