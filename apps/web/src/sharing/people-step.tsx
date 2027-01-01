// Purpose: the people of a list in the sharing window: who has access, and what
// the owner can change (SHR-3).
// Logic: the owner sees the people, the invitations and the links, asked for at
// every opening. A whole row is one button that opens its menu, which M opens
// too: a level or Remove access for a person, Send again and Turn off for an
// invitation, Copy and Turn off for a link; an archived list only takes access
// away. Removing asks first, and the question goes with a person who leaves
// meanwhile. Anyone else sees names only, can leave the list
// after a question, and nothing is asked of the server before that; one removed
// meanwhile has left already.
// Exports: `OwnerPeople` and `OtherPeople`, for the sharing window, and
// `LeaveDialog`, also for a row's menu on Lists.

import { t } from "@lingui/core/macro";
import type { ListRole, Person, ShareRole } from "@szop/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Copy,
  EllipsisVertical,
  Link2Off,
  Send,
  UserMinus,
  UserPlus,
} from "lucide-react";
import { useRef, useState, type ReactNode, type RefObject } from "react";
import { ActionRow } from "@/components/ui/action-row.tsx";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog.tsx";
import { Button } from "@/components/ui/button.tsx";
import { FormError } from "@/components/ui/form-error.tsx";
import { TextAction } from "@/components/ui/text-action.tsx";
import { cn } from "@/lib/utils.ts";
import {
  ApiRequestError,
  deleteInvitation,
  deleteShareLink,
  leaveList,
  removePerson,
  resendInvitation,
  updatePerson,
  withAdvice,
} from "../api/client.ts";
import { useContacts } from "../contacts/use-contacts.ts";
import { formatDate } from "../i18n/format.ts";
import { useRowActions, type RowAction } from "../keyboard/row-actions.tsx";
import { RowMenu } from "../keyboard/row-menu.tsx";
import { showError, showNotice } from "../shell/toasts.tsx";
import { forgetLists } from "../lists/use-lists.ts";
import { useOnline } from "../shell/use-online.ts";
import { LinkByHand, useCopyLink } from "./copy-link.tsx";
import { levelName, nameOf, useSharing, whyNot } from "./use-sharing.ts";

const sentTo = (email: string) => {
  showNotice(t`Invitation sent to ${email}`);
};

function Text({
  name,
  pending = false,
  children,
}: {
  name: string;
  pending?: boolean;
  children: ReactNode;
}) {
  return (
    <span className="min-w-0 flex-1 py-2">
      <span
        className={cn("block font-semibold break-words", pending && "italic")}
      >
        {name}
      </span>
      <span className="block text-sm break-words text-muted-foreground">
        {children}
      </span>
    </span>
  );
}

// A question before access is taken away or given up. It stays while the
// request runs; a failure closes it and is said by a toast.
function Question({
  open = true,
  title,
  text,
  confirm,
  finalFocus,
  onConfirm,
  onClose,
}: {
  open?: boolean;
  title: string;
  text: string;
  confirm: string;
  finalFocus: () => HTMLElement | null;
  onConfirm: () => Promise<void>;
  onClose: () => void;
}) {
  const online = useOnline();
  const [busy, setBusy] = useState(false);
  const cancel = useRef<HTMLButtonElement>(null);
  return (
    <AlertDialog
      open={open}
      busy={busy}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <AlertDialogContent initialFocus={cancel} finalFocus={finalFocus}>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{text}</AlertDialogDescription>
        </AlertDialogHeader>
        <ActionRow
          cancel={
            <AlertDialogCancel ref={cancel} disabled={busy}>
              {t`Cancel`}
            </AlertDialogCancel>
          }
          primary={
            <Button
              variant="destructive"
              busy={busy}
              disabled={!online}
              onClick={() => {
                setBusy(true);
                void onConfirm().finally(onClose);
              }}
            >
              {confirm}
            </Button>
          }
        />
      </AlertDialogContent>
    </AlertDialog>
  );
}

const mainOf = (list: RefObject<HTMLElement | null>, id: string | undefined) =>
  id === undefined
    ? null
    : (list.current?.querySelector<HTMLElement>(
        `[data-row="${id}"] [data-row-main]`,
      ) ?? null);

export function OwnerPeople({
  listId,
  archived,
  sent,
  inviteRef,
  onInvite,
  onClose,
  onSaveContact,
}: {
  listId: string;
  archived: boolean;
  // The address an invitation just went to.
  sent: string | null;
  inviteRef: RefObject<HTMLButtonElement | null>;
  onInvite: () => void;
  onClose: () => void;
  // Opens a new contact from a row whose address is known.
  onSaveContact: (row: string, email: string, name: string) => void;
}) {
  const online = useOnline();
  const { query, change } = useSharing(listId);
  const contacts = useContacts().data?.contacts;
  const list = useRef<HTMLUListElement>(null);
  const [menu, setMenu] = useState<{ main: HTMLElement; open: boolean } | null>(
    null,
  );
  // The person asked about, and where the focus goes when they are gone.
  const [removing, setRemoving] = useState<{
    person: Person;
    next: string | undefined;
    open: boolean;
  } | null>(null);
  const gone = useRef<string | undefined>(undefined);
  const link = useCopyLink(listId, change, (error) => {
    showError(whyNot(error, t`The link wasn't made.`));
  });

  const data = query.data;
  const email = sent ?? "";
  const people = data?.people.filter((one) => one.role !== "owner") ?? [];
  // Somebody who left takes the question about them along. It closes rather
  // than goes, and so looks for the next row once theirs is gone.
  if (
    removing?.open &&
    data &&
    !people.some((one) => one.id === removing.person.id)
  )
    setRemoving({ ...removing, open: false });
  const ids = data
    ? [
        ...people.map((one) => one.id),
        ...data.invitations.map((one) => one.id),
        ...data.links.map((one) => `link-${one.role}`),
      ]
    : [];
  const beside = (id: string) => {
    const at = ids.indexOf(id);
    return ids[at + 1] ?? ids[at - 1];
  };

  const run = async (send: () => Promise<void>, sentence: string) => {
    try {
      await change(send);
      return true;
    } catch (error) {
      showError(
        error instanceof ApiRequestError && error.status === 404
          ? t`The people on this list have changed. Check them and try again.`
          : whyNot(error, sentence),
      );
      return false;
    }
  };
  // The row leaves, so the focus goes to the one beside it (KEY-1.8).
  const turnOff = (id: string, send: () => Promise<void>) => ({
    id: "off",
    label: t`Turn off`,
    icon: <Link2Off aria-hidden="true" />,
    off: !online,
    run: () => {
      (mainOf(list, beside(id)) ?? inviteRef.current)?.focus();
      void run(send, t`It wasn't turned off.`);
    },
  });
  const level = (person: Person, role: ShareRole): RowAction => ({
    id: `level-${role}`,
    label: levelName(role),
    icon: null,
    checked: person.role === role,
    off: !online,
    run: () => {
      if (person.role === role) return;
      void run(
        () => updatePerson(listId, person.id, role),
        t`The permission wasn't changed.`,
      );
    },
  });

  // Offered where the address is known and is nobody's contact yet.
  const save = (
    row: string,
    email: string | null | undefined,
    name: string,
  ): RowAction[] =>
    email && contacts && !contacts.some((one) => one.email === email)
      ? [
          {
            id: "save-contact",
            label: t`Save in contacts`,
            icon: <UserPlus aria-hidden="true" />,
            off: !online,
            run: () => {
              onSaveContact(row, email, name);
            },
          },
        ]
      : [];

  useRowActions((rowId) => {
    const person = people.find((one) => one.id === rowId);
    if (person) {
      const remove: RowAction = {
        id: "remove-access",
        label: t`Remove access`,
        icon: <UserMinus aria-hidden="true" />,
        destructive: true,
        apart: !archived,
        off: !online,
        run: () => {
          setRemoving({ person, next: beside(person.id), open: true });
        },
      };
      const found = data?.people.find((one) => one.id === person.id);
      // An account's name comes from the account: only a guest's is typed in.
      const toSave = save(
        rowId,
        found?.address,
        (found?.guest && found.name) || "",
      );
      return archived
        ? [...toSave, remove]
        : [
            level(person, "shopper"),
            level(person, "editor"),
            ...toSave.map((one) => ({ ...one, apart: true })),
            // One separator before the two last entries.
            { ...remove, apart: toSave.length === 0 },
          ];
    }
    const invitation = data?.invitations.find((one) => one.id === rowId);
    if (invitation) {
      const off = turnOff(rowId, () => deleteInvitation(listId, rowId));
      const resend: RowAction = {
        id: "resend",
        label: t`Send again`,
        icon: <Send aria-hidden="true" />,
        off: !online,
        run: () => {
          void run(
            () => resendInvitation(listId, rowId),
            t`The invitation wasn't sent.`,
          ).then((done) => {
            if (done) sentTo(invitation.email);
          });
        },
      };
      const toSave = save(rowId, invitation.email, "");
      return archived ? [...toSave, off] : [resend, ...toSave, off];
    }
    const shared = data?.links.find((one) => `link-${one.role}` === rowId);
    if (shared) {
      const off = turnOff(rowId, () => deleteShareLink(listId, shared.role));
      const copy: RowAction = {
        id: "copy",
        label: t`Copy`,
        icon: <Copy aria-hidden="true" />,
        off: !online,
        // The clipboard wants the tap itself: see copy-link.tsx.
        gesture: true,
        run: () => {
          void link.copy(shared.role);
        },
      };
      return archived ? [off] : [copy, off];
    }
    return undefined;
  });

  const row = (id: string, text: ReactNode) => (
    <li key={id} data-row={id}>
      <button
        type="button"
        data-row-main
        aria-haspopup="menu"
        className="flex min-h-16 w-full cursor-pointer items-center gap-2 pressable pl-2 text-left outline-none"
        onClick={(event) => {
          setMenu({ main: event.currentTarget, open: true });
        }}
      >
        {text}
        <EllipsisVertical aria-hidden="true" className="mr-2 size-5 shrink-0" />
      </button>
    </li>
  );

  const role = (one: ListRole) => levelName(one);
  const close = (
    <Button variant={archived ? "default" : "outline"} onClick={onClose}>
      {t`Close`}
    </Button>
  );
  return (
    <div className="flex flex-col gap-3">
      {sent && (
        <p
          role="status"
          className="rounded-control bg-accent px-3 py-2 text-sm font-semibold break-words text-accent-foreground"
        >
          {t`Invitation sent to ${email}`}
        </p>
      )}
      {query.isError && !data && (
        <FormError>
          {withAdvice(t`The people couldn't be loaded.`, query.error)}
        </FormError>
      )}
      {data && ids.length === 0 && (
        <p className="py-2">{t`Nobody else has access.`}</p>
      )}
      {data && ids.length > 0 && (
        <ul ref={list} className="flex flex-col divide-y divide-border">
          {people.map((person) =>
            row(
              person.id,
              <Text name={nameOf(person)}>
                {role(person.role)}
                <br />
                {data.people.find((one) => one.id === person.id)?.address ??
                  t`from a link`}
              </Text>,
            ),
          )}
          {data.invitations.map((invitation) => {
            const level = role(invitation.role);
            const date = formatDate(invitation.expiresAt);
            return row(
              invitation.id,
              <Text name={invitation.name ?? invitation.email} pending>
                {t`${level} · invitation until ${date}`}
                {invitation.name !== null && (
                  <>
                    <br />
                    {invitation.email}
                  </>
                )}
              </Text>,
            );
          })}
          {data.links.map((shared) => {
            const date = formatDate(shared.expiresAt);
            return row(
              `link-${shared.role}`,
              <Text
                name={
                  shared.role === "shopper"
                    ? t`Link: can shop`
                    : t`Link: can edit`
                }
              >
                {t`Valid until ${date}`}
              </Text>,
            );
          })}
        </ul>
      )}
      {link.byHand && <LinkByHand url={link.byHand.url} />}
      <div className="mt-3">
        {archived ? (
          <ActionRow primary={close} />
        ) : (
          <ActionRow
            primary={
              <Button ref={inviteRef} disabled={!online} onClick={onInvite}>
                {t`Invite another person`}
              </Button>
            }
            cancel={close}
          />
        )}
      </div>
      {menu && (
        <RowMenu
          main={menu.main}
          align="end"
          open={menu.open}
          onClose={() => {
            setMenu({ ...menu, open: false });
          }}
          onClosed={() => {
            setMenu(null);
          }}
        />
      )}
      {removing && (
        <Question
          open={removing.open}
          title={t`Remove access?`}
          text={t`${{ name: nameOf(removing.person) }} will stop seeing this list at once. The link they joined with will stop working too.`}
          confirm={t`Remove access`}
          finalFocus={() =>
            (gone.current === removing.person.id
              ? null
              : mainOf(list, removing.person.id)) ??
            mainOf(list, removing.next) ??
            inviteRef.current
          }
          onConfirm={async () => {
            const id = removing.person.id;
            if (
              await run(
                () => removePerson(listId, id),
                t`Access wasn't removed.`,
              )
            )
              gone.current = id;
          }}
          onClose={() => {
            setRemoving(null);
          }}
        />
      )}
    </div>
  );
}

// "Leave list": the question, and leaving once it is answered.
export function LeaveDialog({
  listId,
  finalFocus,
  onLeft,
  onClose,
}: {
  listId: string;
  finalFocus: () => HTMLElement | null;
  onLeft?: () => void;
  onClose: () => void;
}) {
  const client = useQueryClient();
  // Under ["lists"], so the event of my own leaving waits for its end: the open
  // list, asked for again, would say that I lost access.
  const leave = useMutation({
    mutationKey: ["lists"],
    networkMode: "always",
    mutationFn: async () => {
      try {
        await leaveList(listId);
      } catch (error) {
        // 404 [Not Found]: removed meanwhile, so the list is left.
        if (!(error instanceof ApiRequestError && error.status === 404))
          throw error;
      }
    },
    onSuccess: () => forgetLists(client, [listId]),
    onError: (error) => {
      showError(whyNot(error, t`You haven't left the list.`));
    },
  });
  return (
    <Question
      title={t`Leave the list?`}
      text={t`To come back, you'll need a new invitation.`}
      confirm={t`Leave list`}
      finalFocus={finalFocus}
      onConfirm={async () => {
        // Only once it has ended: the shell holds the page until then.
        await leave.mutateAsync().then(onLeft, () => undefined);
      }}
      onClose={onClose}
    />
  );
}

export function OtherPeople({
  listId,
  people,
  onLeft,
  onClose,
}: {
  listId: string;
  // Missing until the list's people arrive.
  people: Person[] | undefined;
  onLeft: () => void;
  onClose: () => void;
}) {
  const online = useOnline();
  const [leaving, setLeaving] = useState(false);
  const leave = useRef<HTMLDivElement>(null);
  return (
    <div className="flex flex-col gap-3">
      {people && (
        <ul className="flex flex-col divide-y divide-border">
          {people.map((person) => {
            const name = nameOf(person);
            return (
              <li key={person.id} className="flex min-h-16 items-center pl-2">
                <Text name={person.you ? t`${name} (you)` : name}>
                  {person.role === "owner"
                    ? t`Shares this list`
                    : levelName(person.role)}
                </Text>
              </li>
            );
          })}
        </ul>
      )}
      <div className="mt-3" ref={leave}>
        <ActionRow
          primary={
            <Button variant="outline" onClick={onClose}>
              {t`Close`}
            </Button>
          }
          side={
            <TextAction
              tone="destructive"
              disabled={!online}
              onClick={() => {
                setLeaving(true);
              }}
            >
              {t`Leave list`}
            </TextAction>
          }
        />
      </div>
      {leaving && (
        <LeaveDialog
          listId={listId}
          finalFocus={() =>
            leave.current?.querySelector<HTMLElement>("button") ?? null
          }
          onLeft={onLeft}
          onClose={() => {
            setLeaving(false);
          }}
        />
      )}
    </div>
  );
}
