// Purpose: the window of a contact: a new one, or one to change (CON-1.1,
// CON-1.3).
// Logic: Name (optional) and Email; a contact whose account gives a name shows
// it as text. A new contact starts in Name and gets a fresh ID kept for a
// second try; a change sends only what changed, and nothing when nothing did.
// A bad or a taken address stands at its field, any other refusal above Save.
// While a save is on its way nothing closes the window; offline nothing is
// sent. A contact shows the user's lists it is on, each a link to the list, and
// can be deleted here.
// Exports: `ContactWindow`, for the Contacts page and the sharing window.

import { t } from "@lingui/core/macro";
import {
  addressSchema,
  contactNameSchema,
  uuidv7,
  type Contact,
  type UpdateContact,
} from "@szop/shared";
import { ChevronRight } from "lucide-react";
import { useRef, useState } from "react";
import { Link } from "react-router";
import { ActionRow } from "@/components/ui/action-row.tsx";
import { Button } from "@/components/ui/button.tsx";
import { FormError } from "@/components/ui/form-error.tsx";
import {
  FormField,
  fieldControl,
  noPasswordManager,
} from "@/components/ui/form-field.tsx";
import { FormWindow } from "@/components/ui/form-window.tsx";
import { TextAction } from "@/components/ui/text-action.tsx";
import {
  ApiRequestError,
  createContact,
  updateContact,
} from "../api/client.ts";
import { levelName, whyNot } from "../sharing/use-sharing.ts";
import { useOnline } from "../shell/use-online.ts";
import { nameOfContact, useChangeContact } from "./use-contacts.ts";

export function ContactWindow({
  contact,
  address = "",
  typed = "",
  finalFocus,
  onClose,
  onDelete,
}: {
  // The contact to change; missing for a new one.
  contact?: Contact;
  // What a new contact starts with.
  address?: string;
  typed?: string;
  finalFocus: () => boolean;
  onClose: () => void;
  onDelete?: () => void;
}) {
  const online = useOnline();
  const save = useChangeContact();
  const id = useRef(uuidv7());
  const accountName = contact?.accountName ?? null;
  const [name, setName] = useState(contact?.name ?? typed);
  const [email, setEmail] = useState(contact?.email ?? address);
  const [errors, setErrors] = useState<{
    name?: string | undefined;
    email?: string | undefined;
  }>({});
  const [refused, setRefused] = useState<string>();

  const send = async () => {
    setRefused(undefined);
    const parsedName = contactNameSchema.safeParse(name);
    const parsedEmail = addressSchema.safeParse(email);
    setErrors({
      name: parsedName.error?.issues[0]?.message,
      email: parsedEmail.error?.issues[0]?.message,
    });
    if (!parsedName.success || !parsedEmail.success) {
      document
        .getElementById(parsedName.success ? "contact-email" : "contact-name")
        ?.focus();
      return;
    }
    const changes: UpdateContact = {};
    if (contact) {
      if (parsedEmail.data !== contact.email) changes.email = parsedEmail.data;
      if (accountName === null && parsedName.data !== contact.name)
        changes.name = parsedName.data;
      if (Object.keys(changes).length === 0) {
        onClose();
        return;
      }
    }
    try {
      await save.mutateAsync({
        send: () =>
          contact
            ? updateContact(contact.id, changes)
            : createContact({
                id: id.current,
                email: parsedEmail.data,
                name: parsedName.data,
              }),
      });
      onClose();
    } catch (error) {
      if (error instanceof ApiRequestError && error.code === "contact_exists")
        setErrors({ email: error.message });
      else setRefused(whyNot(error, t`The contact wasn't saved.`));
    }
  };

  return (
    <FormWindow
      open
      onOpenChange={(next) => {
        if (!next && !save.isPending) onClose();
      }}
      title={contact ? nameOfContact(contact) : t`New contact`}
      initialFocus={
        contact ? undefined : () => document.getElementById("contact-name")
      }
      finalFocus={finalFocus}
      picking={false}
    >
      <form
        noValidate
        className="mt-3 flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (online && !save.isPending) void send();
        }}
      >
        {accountName === null ? (
          <FormField
            label={t({ context: "of a person", message: "Name" })}
            htmlFor="contact-name"
            optional
            error={errors.name}
          >
            <input
              id="contact-name"
              {...noPasswordManager}
              value={name}
              autoComplete="off"
              aria-invalid={!!errors.name}
              {...(errors.name && {
                "aria-describedby": "contact-name-error",
              })}
              className={fieldControl}
              onChange={(event) => {
                setName(event.target.value);
                setErrors((before) => ({ ...before, name: undefined }));
              }}
            />
          </FormField>
        ) : (
          <div>
            <p className="mb-1 text-sm font-semibold">
              {t({ context: "of a person", message: "Name" })}
            </p>
            <p className="break-words">{accountName}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {t`From this person's account.`}
            </p>
          </div>
        )}
        <FormField
          label={t`Email`}
          htmlFor="contact-email"
          error={errors.email}
        >
          <input
            id="contact-email"
            type="email"
            value={email}
            autoComplete="off"
            aria-required="true"
            aria-invalid={!!errors.email}
            {...(errors.email && {
              "aria-describedby": "contact-email-error",
            })}
            className={fieldControl}
            onChange={(event) => {
              setEmail(event.target.value);
              setErrors((before) => ({ ...before, email: undefined }));
            }}
          />
        </FormField>
        {contact && contact.lists.length > 0 && (
          <div>
            <p className="text-sm font-semibold">{t`Shared lists`}</p>
            <ul className="flex flex-col divide-y divide-border">
              {contact.lists.map((list) => (
                <li key={list.id}>
                  <Link
                    to={`/lists/${list.id}`}
                    className="flex min-h-14 items-center justify-between gap-2 pressable py-2 outline-none focus-visible:ring-3 focus-visible:ring-ring"
                  >
                    <span className="min-w-0 break-words">
                      <span className="block font-semibold">{list.name}</span>
                      <small className="text-muted-foreground">
                        {levelName(list.role)}
                      </small>
                    </span>
                    <ChevronRight
                      aria-hidden="true"
                      className="size-5 shrink-0 text-muted-foreground"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="mt-3 flex flex-col gap-3">
          {refused && <FormError>{refused}</FormError>}
          <ActionRow
            side={
              contact && (
                <TextAction
                  tone="destructive"
                  disabled={!online || save.isPending}
                  onClick={onDelete}
                >
                  {t`Delete contact`}
                </TextAction>
              )
            }
            primary={
              <Button type="submit" busy={save.isPending} disabled={!online}>
                {t`Save`}
              </Button>
            }
            cancel={
              <Button
                type="button"
                variant="outline"
                disabled={save.isPending}
                onClick={onClose}
              >
                {t`Cancel`}
              </Button>
            }
          />
        </div>
      </form>
    </FormWindow>
  );
}
