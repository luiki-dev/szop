// Purpose: the email field of an invitation, with the contacts offered under it
// (CON-1.2).
// Logic: from the first letter the contacts whose name, a word of it, or
// address starts with it; an empty field in focus offers the ones invited last.
// Five at most. ↑ ↓ and Enter pick one, which fills the address; past either
// end the arrows go on to the window's other controls. Esc closes the offer, and
// only then what Esc does otherwise.
// Exports: `EmailSuggestions`, for the inviting step.

import { Autocomplete } from "@base-ui/react/autocomplete";
import { plural, t } from "@lingui/core/macro";
import type { Contact } from "@szop/shared";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { nameOfContact } from "../contacts/use-contacts.ts";
import { fieldControl } from "@/components/ui/form-field.tsx";

const shown = 5;

function matching(contacts: Contact[], text: string) {
  const typed = text.trim().toLowerCase();
  return contacts
    .filter((contact) => {
      if (contact.email === typed) return false;
      const name = nameOfContact(contact).toLowerCase();
      return [name, contact.email, ...name.split(/\s+/)].some((one) =>
        one.startsWith(typed),
      );
    })
    .slice(0, shown);
}

export function EmailSuggestions({
  contacts,
  value,
  onValueChange,
  invalid,
}: {
  // Those that may be offered, the ones invited last first.
  contacts: Contact[];
  value: string;
  onValueChange: (value: string) => void;
  invalid: boolean;
}) {
  const [focused, setFocused] = useState(false);
  // Closed by Esc or by a pick, until the text changes.
  const [closed, setClosed] = useState(false);
  const lastOption = useRef<HTMLDivElement>(null);
  const offered = matching(contacts, value);
  const open = focused && !closed && offered.length > 0;

  return (
    <Autocomplete.Root
      inline
      open={open}
      mode="none"
      items={offered}
      itemToStringValue={(contact: Contact) => contact.email}
      // Enter picks only what the arrows chose, never what the mouse is on.
      highlightItemOnHover={false}
      value={value}
      onValueChange={(next) => {
        onValueChange(next);
        setClosed(false);
      }}
    >
      <Autocomplete.Input
        id="share-email"
        type="email"
        autoComplete="off"
        aria-expanded={open}
        aria-invalid={invalid}
        {...(invalid && { "aria-describedby": "share-email-error" })}
        placeholder={t`e.g. name@example.com`}
        className={fieldControl}
        onFocus={() => {
          setFocused(true);
          setClosed(false);
        }}
        onBlur={() => {
          setFocused(false);
        }}
        onKeyDown={(event) => {
          if (!open) {
            // Base UI would keep the arrows to open an offer that is not there,
            // and empty the field on Esc.
            if (["ArrowUp", "ArrowDown", "Escape"].includes(event.key))
              event.preventBaseUIHandler();
            return;
          }
          const marked = event.currentTarget.getAttribute(
            "aria-activedescendant",
          );
          // ↑ with nothing marked, and ↓ on the last one, leave the field: else
          // the arrows go no further than the offer (KEY-1.9).
          if (
            (event.key === "ArrowUp" && !marked) ||
            (event.key === "ArrowDown" &&
              marked &&
              marked === lastOption.current?.id)
          ) {
            event.preventBaseUIHandler();
            // Before the app's keyboard reads whether the offer is open.
            flushSync(() => {
              setClosed(true);
            });
          } else if (event.key === "Escape") {
            // The window stays.
            event.preventBaseUIHandler();
            event.preventDefault();
            event.stopPropagation();
            setClosed(true);
          }
        }}
      />
      <Autocomplete.Status className="sr-only">
        {open &&
          plural(offered.length, {
            one: "# suggestion",
            other: "# suggestions",
          })}
      </Autocomplete.Status>
      {open && (
        <Autocomplete.List
          aria-label={t`Suggestions`}
          className="mt-1 overflow-hidden rounded-surface border border-border bg-card"
          // The field keeps the focus, so a press does not close the offer.
          onMouseDown={(event) => {
            event.preventDefault();
          }}
        >
          {offered.map((contact, at) => {
            const name = nameOfContact(contact);
            return (
              <Autocomplete.Item
                key={contact.id}
                value={contact}
                ref={at === offered.length - 1 ? lastOption : undefined}
                // A tap, and Enter on the marked one.
                onClick={() => {
                  onValueChange(contact.email);
                  setClosed(true);
                }}
                // The border follows the box's corners, which would cut it.
                className="flex min-h-12 cursor-pointer items-center border-t border-border px-4 py-1 first:rounded-t-surface first:border-t-0 last:rounded-b-surface hover:bg-hover data-highlighted:bg-hover data-highlighted:inset-ring-2 data-highlighted:inset-ring-primary"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{name}</span>
                  {name !== contact.email && (
                    <span className="block truncate text-sm text-muted-foreground">
                      {contact.email}
                    </span>
                  )}
                </span>
              </Autocomplete.Item>
            );
          })}
        </Autocomplete.List>
      )}
    </Autocomplete.Root>
  );
}
