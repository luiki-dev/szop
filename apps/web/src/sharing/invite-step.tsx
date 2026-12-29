// Purpose: the step of the sharing window that invites by email or gives a
// link (SHR-1.1, SHR-2.1).
// Logic: "Can edit" is chosen at first. The contacts are offered at the
// address, and an address that is none of them can be saved as one with the
// invitation (CON-1.2). A refusal of the address stands at the
// field, any other in the form; the level and the address stay. While it is
// sent the window stays. Cancel is the way back when the step was reached from
// the people.
// Exports: `InviteStep`, for the sharing window.

import { t } from "@lingui/core/macro";
import {
  addressSchema,
  contactNameSchema,
  inviteSchema,
  uuidv7,
  type ShareRole,
} from "@szop/shared";
import { useRef, useState } from "react";
import { ActionRow } from "@/components/ui/action-row.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Checkbox } from "@/components/ui/checkbox.tsx";
import { FormError } from "@/components/ui/form-error.tsx";
import {
  FormField,
  fieldControl,
  noPasswordManager,
} from "@/components/ui/form-field.tsx";
import { RadioGroup } from "@/components/ui/radio-group.tsx";
import { ApiRequestError, invite } from "../api/client.ts";
import { useContacts } from "../contacts/use-contacts.ts";
import { useOnline } from "../shell/use-online.ts";
import { useSession } from "../shell/use-session.ts";
import { EmailSuggestions } from "./contact-suggestions.tsx";
import { LinkByHand, useCopyLink } from "./copy-link.tsx";
import { levelName, useSharing, whyNot } from "./use-sharing.ts";

export function InviteStep({
  listId,
  back,
  onBusy,
  onSent,
  onCancel,
}: {
  listId: string;
  // Whether Cancel goes back to the people rather than closes the window.
  back: boolean;
  onBusy: (busy: boolean) => void;
  onSent: (email: string) => void;
  onCancel: () => void;
}) {
  const online = useOnline();
  const { query: sharing, change } = useSharing(listId, false);
  const contacts = useContacts().data?.contacts;
  const { user } = useSession();
  // Saving the address as a contact: the ID is kept for a second try.
  const [save, setSave] = useState(false);
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState<string>();
  const contactId = useRef(uuidv7());
  const [role, setRole] = useState<ShareRole>("editor");
  const [email, setEmail] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const link = useCopyLink(listId, change, (failed) => {
    setError(whyNot(failed, t`The link wasn't made.`));
  });

  const address = addressSchema.safeParse(email).data;
  // Offered for a whole address that is nobody's yet.
  const unsaved =
    contacts !== undefined &&
    address !== undefined &&
    !contacts.some((one) => one.email === address);
  // Not those already on the list, by any of their addresses, nor the user.
  const taken = new Set([
    user?.email,
    ...(sharing.data?.people.map((one) => one.address) ?? []),
  ]);
  const free = (contacts ?? []).filter(
    (one) =>
      !taken.has(one.email) && !one.lists.some((list) => list.id === listId),
  );

  const submit = async () => {
    setError(null);
    const body = inviteSchema.safeParse({ email, role });
    if (!body.success) {
      setFieldError(t`Enter a valid email address.`);
      return;
    }
    setFieldError(null);
    const contactName = contactNameSchema.safeParse(name);
    if (save && unsaved && !contactName.success) {
      setNameError(contactName.error.issues[0]?.message);
      document.getElementById("share-contact-name")?.focus();
      return;
    }
    const sent =
      save && unsaved
        ? {
            ...body.data,
            contact: { id: contactId.current, name: contactName.data ?? null },
          }
        : body.data;
    setBusy(true);
    onBusy(true);
    try {
      await change(() => invite(listId, sent));
      onBusy(false);
      onSent(body.data.email);
    } catch (failed) {
      onBusy(false);
      setBusy(false);
      if (
        failed instanceof ApiRequestError &&
        (failed.code === "own_address" || failed.code === "already_member")
      )
        setFieldError(failed.message);
      else setError(whyNot(failed, t`The invitation wasn't sent.`));
    }
  };

  return (
    <form
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!busy && online) void submit();
      }}
    >
      <div>
        <p aria-hidden="true" className="text-sm font-semibold">
          {t`Permission`}
        </p>
        <RadioGroup
          label={t`Permission`}
          value={role}
          onValueChange={(value) => {
            setRole(value as ShareRole);
            link.forget();
          }}
          options={[
            {
              value: "shopper",
              label: levelName("shopper"),
              hint: t`Checks items off and writes notes.`,
            },
            {
              value: "editor",
              label: levelName("editor"),
              hint: t`Also adds, changes and removes items.`,
            },
          ]}
        />
      </div>
      <FormField
        label={t`Email`}
        htmlFor="share-email"
        error={fieldError ?? undefined}
      >
        <EmailSuggestions
          contacts={free}
          value={email}
          invalid={fieldError !== null}
          onValueChange={(value) => {
            setEmail(value);
            setFieldError(null);
          }}
        />
      </FormField>
      {unsaved && (
        <>
          <Checkbox
            checked={save}
            onCheckedChange={setSave}
            label={t`Save in contacts`}
          />
          {save && (
            <FormField
              label={t({ context: "of a person", message: "Name" })}
              htmlFor="share-contact-name"
              optional
              error={nameError}
            >
              <input
                id="share-contact-name"
                {...noPasswordManager}
                value={name}
                autoComplete="off"
                aria-invalid={!!nameError}
                {...(nameError && {
                  "aria-describedby": "share-contact-name-error",
                })}
                className={fieldControl}
                onChange={(event) => {
                  setName(event.target.value);
                  setNameError(undefined);
                }}
              />
            </FormField>
          )}
        </>
      )}
      <div className="mt-1 flex items-center gap-3 border-t border-border pt-3 text-sm">
        <p className="min-w-0 flex-1">
          {t`Or send the link yourself, for example in a text message.`}
        </p>
        <Button
          type="button"
          variant="outline"
          disabled={!online}
          onClick={() => {
            setError(null);
            void link.copy(role);
          }}
        >
          {t`Copy link`}
        </Button>
      </div>
      {link.byHand && <LinkByHand url={link.byHand.url} />}
      {error && <FormError key={error}>{error}</FormError>}
      <div className="mt-3">
        <ActionRow
          primary={
            <Button type="submit" busy={busy} disabled={!online}>
              {t`Send invitation`}
            </Button>
          }
          cancel={
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              {...(back && { "data-shortcut": "back", "data-stop": true })}
              onClick={onCancel}
            >
              {t`Cancel`}
            </Button>
          }
        />
      </div>
    </form>
  );
}
