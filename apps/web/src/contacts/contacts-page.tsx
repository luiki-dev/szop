// Purpose: the Contacts page at /contacts: the addresses the user keeps, to
// add, change and delete (CON-1.1 to CON-1.4).
// Logic: lists the contacts by the name shown, in the app's language, each with
// its address and the number of shared lists. A tap opens the contact's window.
// Deleting, from the window or by the row's own action, acts at once and offers
// Undo. New contact (off offline) is drawn in the shell's title row on a desktop
// and in a bar at the bottom on a phone. A guest is told that sharing needs an
// account, and the server is asked nothing.
// Exports: `ContactsPage`, for the routes (its own chunk).

import { i18n } from "@lingui/core";
import { plural, t } from "@lingui/core/macro";
import type { Contact } from "@szop/shared";
import { ChevronRight, Plus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router";
import { ActionRow } from "@/components/ui/action-row.tsx";
import { Button, buttonVariants } from "@/components/ui/button.tsx";
import { LoadError } from "@/components/ui/load-error.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { createContact, deleteContact } from "../api/client.ts";
import { CatalogSkeleton } from "../catalog/catalog-skeleton.tsx";
import { useRowActions } from "../keyboard/row-actions.tsx";
import { BottomBar } from "../lists/list-screen.tsx";
import { useHeaderSlot } from "../shell/header-slot.ts";
import { toastManager } from "../shell/toasts.tsx";
import { desktopQuery, useMediaQuery } from "../shell/use-media-query.ts";
import { useOnline } from "../shell/use-online.ts";
import { useSession } from "../shell/use-session.ts";
import { ContactWindow } from "./contact-window.tsx";
import {
  nameOfContact,
  useChangeContact,
  useContacts,
} from "./use-contacts.ts";

const rowOf = (id: string) =>
  document.querySelector<HTMLElement>(`[data-row="${id}"] [data-row-main]`);

function deletedText(contact: Contact) {
  const name = nameOfContact(contact);
  const count = contact.lists.length;
  return count === 0
    ? t`Contact “${name}” deleted.`
    : plural(count, {
        one: `Contact “${name}” deleted. Access to # list stays.`,
        other: `Contact “${name}” deleted. Access to # lists stays.`,
      });
}

export function ContactsPage() {
  const { user, loading } = useSession();
  const query = useContacts(!!user);
  const desktop = useMediaQuery(desktopQuery);
  const slot = useHeaderSlot();
  const online = useOnline();
  const write = useChangeContact();
  // The window: a new contact, or the one with this ID as it was opened.
  const [form, setForm] = useState<{ contact?: Contact }>();
  // Where the focus goes when the window closes: a row, else the button.
  const back = useRef<string | undefined>(undefined);

  const collator = new Intl.Collator(i18n.locale, { numeric: true });
  const contacts = (query.data?.contacts ?? []).toSorted(
    (a, b) =>
      collator.compare(nameOfContact(a), nameOfContact(b)) ||
      collator.compare(a.email, b.email),
  );

  const target = () =>
    (back.current === undefined ? null : rowOf(back.current)) ??
    document.querySelector<HTMLElement>('[data-shortcut="create"]') ??
    document.querySelector<HTMLElement>("main");
  // The page is drawn again after a window closes, so it is tried again.
  const finalFocus = () => {
    target()?.focus();
    requestAnimationFrame(() => {
      if (document.activeElement === document.body) target()?.focus();
    });
    return false;
  };

  const remove = (contact: Contact) => {
    const at = contacts.findIndex((one) => one.id === contact.id);
    back.current = (contacts[at + 1] ?? contacts[at - 1])?.id;
    target()?.focus();
    const name = nameOfContact(contact);
    const close = () => {
      toastManager.close(toast);
    };
    write.mutate({
      send: () => deleteContact(contact.id),
      show: (all) => all.filter((one) => one.id !== contact.id),
      failed: t`“${name}” wasn't deleted.`,
      onFailed: close,
    });
    const toast = toastManager.add({
      description: deletedText(contact),
      actionProps: {
        children: t`Undo`,
        onClick: () => {
          close();
          write.mutate({
            send: () =>
              createContact({
                id: contact.id,
                email: contact.email,
                name: contact.name,
              }),
            show: (all) => [...all, contact],
            failed: t`Undo wasn't saved.`,
          });
        },
      },
    });
  };

  useRowActions((rowId) => {
    const contact = contacts.find((one) => one.id === rowId);
    return (
      contact && [
        {
          id: "delete",
          label: t`Delete contact`,
          icon: <Trash2 aria-hidden="true" />,
          off: !online,
          destructive: true,
          run: () => {
            remove(contact);
          },
        },
      ]
    );
  });

  if (!loading && user === null) {
    return (
      <div className="flex flex-col gap-3">
        <h2 className="text-lg font-bold">{t`Sharing needs an account`}</h2>
        <p className="mb-3">
          {t`Create an account or log in. Your lists will move to the account.`}
        </p>
        <ActionRow
          primary={
            <Link to="/register" className={buttonVariants()}>
              {t`Create account`}
            </Link>
          }
          cancel={
            <Link
              to="/login"
              className={buttonVariants({ variant: "outline" })}
            >
              {t`Log in`}
            </Link>
          }
        />
      </div>
    );
  }
  if (query.isError && !query.data) {
    return (
      <LoadError
        title={t`The contacts could not be loaded.`}
        message={query.error.message}
        onRetry={() => {
          void query.refetch();
        }}
      />
    );
  }
  if (!query.data) {
    return (
      <Skeleton loading>
        <CatalogSkeleton />
      </Skeleton>
    );
  }

  const add = (className?: string) => (
    <Button
      {...(className ? { className } : {})}
      disabled={!online}
      data-shortcut="create"
      onClick={() => {
        back.current = undefined;
        setForm({});
      }}
    >
      <Plus aria-hidden="true" />
      {t`New contact`}
    </Button>
  );

  return (
    <>
      {contacts.length === 0 ? (
        <div className="rounded-surface bg-card p-4 text-center">
          <h2 className="mt-3 mb-2 text-lg font-bold">{t`You have no contacts yet`}</h2>
          <p className="mb-4">
            {t`Save the addresses of the people you shop with, and when sharing a list you will pick them with one tap.`}
          </p>
        </div>
      ) : (
        <div
          data-rows
          className="flex min-w-0 flex-col divide-y divide-border overflow-hidden rounded-surface bg-card"
        >
          <p className="flex min-h-14 items-center px-4 text-muted-foreground">
            {plural(contacts.length, {
              one: "# contact",
              other: "# contacts",
            })}
          </p>
          <ul className="flex min-w-0 flex-col divide-y divide-border">
            {contacts.map((contact) => {
              const name = nameOfContact(contact);
              const details = [
                name === contact.email ? "" : contact.email,
                contact.lists.length === 0
                  ? ""
                  : plural(contact.lists.length, {
                      one: "# shared list",
                      other: "# shared lists",
                    }),
              ]
                .filter(Boolean)
                .join(" · ");
              return (
                <li key={contact.id} data-row={contact.id} className="min-w-0">
                  <button
                    type="button"
                    data-row-main
                    className="flex min-h-14 w-full min-w-0 items-center justify-between gap-2 pressable px-4 py-2 text-left outline-none"
                    onClick={() => {
                      back.current = contact.id;
                      setForm({ contact });
                    }}
                  >
                    <span className="min-w-0 break-words">
                      <span className="block font-semibold">{name}</span>
                      {details && (
                        <small className="text-muted-foreground">
                          {details}
                        </small>
                      )}
                    </span>
                    <ChevronRight
                      aria-hidden="true"
                      className="size-5 shrink-0 text-muted-foreground"
                    />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {desktop ? (
        slot && createPortal(add(), slot)
      ) : (
        <BottomBar>{add("w-full")}</BottomBar>
      )}
      {form && (
        <ContactWindow
          {...(form.contact && { contact: form.contact })}
          finalFocus={finalFocus}
          onClose={() => {
            setForm(undefined);
          }}
          onDelete={() => {
            const { contact } = form;
            setForm(undefined);
            if (contact) remove(contact);
          }}
        />
      )}
    </>
  );
}
