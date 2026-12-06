import { useEffect, useRef, useState } from "react";
import { Navigate } from "react-router";
import { ActionRow } from "@/components/ui/action-row.tsx";
import { Button } from "@/components/ui/button.tsx";
import { CardSkeleton, Skeleton } from "@/components/ui/skeleton.tsx";
import { TextAction } from "@/components/ui/text-action.tsx";
import { cn } from "@/lib/utils.ts";
import { notSaved } from "../api/client.ts";
import { showNotice } from "../shell/toasts.tsx";
import { DiscardDialog } from "./discard-dialog.tsx";
import {
  useDiscardGuestLists,
  useImportLists,
  useImportSummary,
} from "./use-import.ts";

const plural = (count: number, one: string, many: string) =>
  `${String(count)} ${count === 1 ? one : many}`;

const items = (count: number) =>
  count === 0 ? "No items" : plural(count, "item", "items");

// /import (ACC-4.7): the guest's lists, each with a checkbox, ticked at first.
// A row is a label around its checkbox, as on the lists page while selecting.
// Without lists to ask about (nothing, a guest's session, a failed question) the
// page goes to Lists.
export function ImportPage() {
  const query = useImportSummary(true);
  const importing = useImportLists();
  const discarding = useDiscardGuestLists();
  // Unticked, not ticked: every list starts ticked, whatever the lists are.
  const [unticked, setUnticked] = useState<ReadonlySet<string>>(new Set());
  const [asking, setAsking] = useState(false);
  const [failed, setFailed] = useState<Error | null>(null);
  // tabIndex -1 gives the alert a place for focus to go, as in the forms.
  const alert = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    alert.current?.focus();
  }, [failed]);

  if (query.isError || query.data === null) {
    return <Navigate to="/" replace />;
  }
  if (!query.data) {
    return (
      <Skeleton loading>
        <CardSkeleton />
      </Skeleton>
    );
  }

  const { lists, accountListCount } = query.data;
  const ticked = lists.filter((list) => !unticked.has(list.id));
  const count = ticked.length;
  const all = count === lists.length;
  const busy = importing.isPending || discarding.isPending;

  const submit = () => {
    setFailed(null);
    importing.mutate(
      ticked.map((list) => list.id),
      {
        // The per-call onSuccess shows the toast before the page's <Navigate> unmounts it.
        onSuccess: (imported) => {
          showNotice(`${plural(imported, "list", "lists")} imported`);
        },
        // A 409 answers the question: the hook has cleared it, and the page
        // goes to Lists before the failure shows.
        onError: (error) => {
          setFailed(error);
        },
      },
    );
  };

  const discard = () => {
    discarding.mutate(undefined, {
      onSuccess: (discarded) => {
        showNotice(`${plural(discarded, "list", "lists")} discarded`);
      },
    });
  };

  // The three wordings above the buttons share one grid cell, and only the
  // current one shows: the area keeps the height of the tallest, so the
  // buttons do not move while ticking.
  const target = count === 1 ? "this list" : `these ${String(count)}`;
  const have =
    accountListCount === 0
      ? "Your account has no lists yet."
      : `Your account has ${plural(accountListCount, "list", "lists")}.`;
  const adds = (what: string) =>
    `Importing adds ${what} ${accountListCount === 0 ? "to it" : `next to ${accountListCount === 1 ? "it" : "them"}`}; names stay as they are.`;
  const sentence = `${have} ${adds(target)}`;
  // What a hidden wording holds, so the area keeps one height whatever the count.
  // Stryker disable next-line StringLiteral: only the hidden wordings hold it, and jsdom has no layout to measure
  const longest = `${have} ${adds(`these ${String(lists.length)}`)} The unticked lists are deleted.`;
  const wordings = [
    { shown: all, text: sentence },
    {
      shown: !all && count > 0,
      text: `${sentence} ${lists.length - count === 1 ? "The unticked list is deleted." : "The unticked lists are deleted."}`,
    },
    {
      shown: count === 0,
      text: "Tick the lists you want to keep, or discard them.",
    },
  ];

  return (
    <section className="mx-auto flex w-full flex-col gap-3 rounded-surface bg-card p-4 text-card-foreground lg:max-w-100">
      <p className="text-center font-bold">
        This browser has {plural(lists.length, "list", "lists")} from before you
        logged in.
      </p>
      <div className="flex items-baseline justify-between text-sm text-muted-foreground">
        <span>
          {count} of {lists.length} ticked
        </span>
        <TextAction
          disabled={busy}
          onClick={() => {
            setUnticked(
              all ? new Set(lists.map((list) => list.id)) : new Set(),
            );
          }}
        >
          {all ? "Deselect all" : "Select all"}
        </TextAction>
      </div>
      <ul className="flex flex-col gap-2">
        {lists.map((list) => (
          <li key={list.id}>
            <label
              className={cn(
                // Stryker disable next-line StringLiteral: jsdom applies no CSS, so a class string changes nothing a test sees
                "flex min-h-12 cursor-pointer items-center gap-3 rounded-surface bg-muted px-3 py-2",
                // Stryker disable next-line StringLiteral: jsdom applies no CSS, so a class string changes nothing a test sees
                "has-checked:ring-2 has-checked:ring-primary has-focus-visible:ring-3 has-focus-visible:ring-ring",
                busy && "opacity-60",
              )}
            >
              <input
                type="checkbox"
                checked={!unticked.has(list.id)}
                disabled={busy}
                className="size-5 shrink-0 accent-primary"
                onChange={() => {
                  setUnticked((now) => {
                    const next = new Set(now);
                    if (!next.delete(list.id)) next.add(list.id);
                    return next;
                  });
                }}
              />
              <span className="min-w-0">
                <b className="block truncate">{list.name}</b>
                <span className="text-xs text-muted-foreground">
                  {items(list.itemCount)}
                </span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      <div className="grid text-sm text-muted-foreground">
        {wordings.map(({ shown, text }, index) => (
          <p
            key={index}
            className={cn("[grid-area:1/1]", !shown && "invisible")}
            aria-hidden={shown ? undefined : true}
          >
            {shown ? text : longest}
          </p>
        ))}
      </div>
      {failed ? (
        <p
          ref={alert}
          role="alert"
          tabIndex={-1}
          className="text-sm font-semibold text-destructive"
        >
          The lists weren't imported. Nothing has changed.
          {notSaved(failed) ? " Check your connection and try again." : ""}
        </p>
      ) : null}
      <div className="mt-3">
        <ActionRow
          primary={
            <Button disabled={count === 0 || busy} onClick={submit}>
              {importing.isPending
                ? "Importing…"
                : `Import ${plural(count, "list", "lists")}`}
            </Button>
          }
          cancel={
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => {
                setAsking(true);
              }}
            >
              Discard them
            </Button>
          }
        />
      </div>
      <DiscardDialog
        count={lists.length}
        open={asking}
        pending={discarding.isPending}
        error={discarding.error ?? undefined}
        onOpenChange={(next) => {
          discarding.reset();
          setAsking(next);
        }}
        onConfirm={discard}
      />
    </section>
  );
}
