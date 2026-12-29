// Purpose: the window that shares a list, or tells who has access to it.
// Logic: the owner of a list with nobody on it and no open link starts at
// inviting, else at the people; the step chosen at the opening holds. Anyone
// else sees the people of the list, which the window reads itself; when that
// fails it says so, and "Leave list" still works. A guest on their own list
// is told that sharing needs an account. While an invitation is sent the window
// stays. A person saved as a contact takes its place for that long.
// Exports: `ShareWindow`, for the list page and Lists.

import { t } from "@lingui/core/macro";
import type { List } from "@szop/shared";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { FormError } from "@/components/ui/form-error.tsx";
import { withAdvice } from "../api/client.ts";
import { ContactWindow } from "../contacts/contact-window.tsx";
import { useList } from "../lists/use-lists.ts";
import { ActionRow } from "@/components/ui/action-row.tsx";
import { buttonVariants } from "@/components/ui/button.tsx";
import { FormWindow } from "@/components/ui/form-window.tsx";
import { useSession } from "../shell/use-session.ts";
import { InviteStep } from "./invite-step.tsx";
import { OtherPeople, OwnerPeople } from "./people-step.tsx";
import { useSharing } from "./use-sharing.ts";

type SharedList = Pick<
  List,
  "id" | "name" | "role" | "members" | "openLinks" | "archivedAt"
>;

export function ShareWindow({
  list,
  open,
  finalFocus,
  onLeft,
  onClose,
}: {
  list: SharedList;
  open: boolean;
  finalFocus: () => boolean;
  // "Leave list" worked: the list is no longer the user's.
  onLeft: () => void;
  onClose: () => void;
}) {
  const { user, loading } = useSession();
  const owner = list.role === "owner";
  // Keeps the people while a new contact takes the window's place, so their
  // rows are there to take the focus back.
  useSharing(list.id, false);
  // Lists has no people of a list, so another's are asked for here.
  const full = useList(list.id, open && !owner);
  // A guest on another's list is one of its people; only sharing needs an
  // account.
  const guest = !loading && user === null && owner;
  const [step, setStep] = useState<"invite" | "people">("people");
  // Whether inviting was reached from the people, which Cancel goes back to.
  const [back, setBack] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [wasOpen, setWasOpen] = useState(false);
  // A new contact takes this window's place; afterwards its row has the focus.
  const [adding, setAdding] = useState<{
    row: string;
    email: string;
    name: string;
  }>();
  const [from, setFrom] = useState<string>();
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      const alone =
        list.members.length === 0 &&
        !list.openLinks &&
        list.archivedAt === null;
      setStep(alone ? "invite" : "people");
      setBack(false);
      setSent(null);
      setFrom(undefined);
    }
  }

  const content = useRef<HTMLDivElement>(null);
  const inviteButton = useRef<HTMLButtonElement>(null);
  const moved = useRef(false);
  // The button that changed the step is gone: the focus stays in the window.
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    (inviteButton.current ?? content.current)?.focus();
  }, [step]);

  const title = guest
    ? t`Sharing needs an account`
    : owner && step === "invite"
      ? t`Share list`
      : t`Who has access`;

  return (
    <>
      <FormWindow
        open={open && !adding}
        {...(from && {
          initialFocus: () =>
            document.querySelector<HTMLElement>(
              `[data-row="${from}"] [data-row-main]`,
            ),
        })}
        onOpenChange={(next) => {
          if (!next && !busy) onClose();
        }}
        title={title}
        finalFocus={adding ? () => false : finalFocus}
        picking={false}
      >
        {open && !loading && (
          <div ref={content} tabIndex={-1} className="mt-1 outline-none">
            {guest ? (
              <>
                <p className="mb-6">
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
              </>
            ) : (
              <>
                <p className="mb-3 truncate text-sm text-muted-foreground">
                  {list.name}
                </p>
                {!owner ? (
                  <>
                    {full.isLoadingError && (
                      <FormError>
                        {withAdvice(
                          t`The people couldn't be loaded.`,
                          full.error,
                        )}
                      </FormError>
                    )}
                    <OtherPeople
                      listId={list.id}
                      people={full.data?.people}
                      onLeft={onLeft}
                      onClose={onClose}
                    />
                  </>
                ) : step === "invite" ? (
                  <InviteStep
                    listId={list.id}
                    back={back}
                    onBusy={setBusy}
                    onSent={(email) => {
                      setSent(email);
                      moved.current = true;
                      setStep("people");
                    }}
                    onCancel={() => {
                      if (!back) {
                        onClose();
                        return;
                      }
                      moved.current = true;
                      setStep("people");
                    }}
                  />
                ) : (
                  <OwnerPeople
                    listId={list.id}
                    archived={list.archivedAt !== null}
                    sent={sent}
                    inviteRef={inviteButton}
                    onInvite={() => {
                      setSent(null);
                      setBack(true);
                      moved.current = true;
                      setStep("invite");
                    }}
                    onClose={onClose}
                    onSaveContact={(row, email, name) => {
                      setAdding({ row, email, name });
                    }}
                  />
                )}
              </>
            )}
          </div>
        )}
      </FormWindow>
      {adding && (
        <ContactWindow
          address={adding.email}
          typed={adding.name}
          finalFocus={() => false}
          onClose={() => {
            setFrom(adding.row);
            setAdding(undefined);
          }}
        />
      )}
    </>
  );
}
