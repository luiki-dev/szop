// Purpose: the page at /import, where a person who logged in picks which lists
// they made as a guest to keep.
// Logic: the ticks, the counts and the sentences about them, the import, the
// discard and their errors. It goes to Lists when there is nothing to ask.
// Exports: `ImportPage`, for the routes.

import { useState } from "react";
import { Navigate } from "react-router";
import { ActionRow } from "@/components/ui/action-row.tsx";
import { FormError } from "@/components/ui/form-error.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Card } from "@/components/ui/card.tsx";
import { Checkbox } from "@/components/ui/checkbox.tsx";
import { CardSkeleton, Skeleton } from "@/components/ui/skeleton.tsx";
import { CardFooterLine, TextAction } from "@/components/ui/text-action.tsx";
import { cn } from "@/lib/utils.ts";
import { notSaved, refusalText } from "../api/client.ts";
import { usePendingTo } from "../shell/use-pending-to.ts";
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

const notImported = (error: Error) =>
  `The lists weren't imported. Nothing has changed.${notSaved(error) ? " Check your connection and try again." : ""}`;

// /import (ACC-4.7): the guest's lists, each with a checkbox, ticked at first.
// A row is a label around its checkbox, as on the lists page while selecting.
// Without lists to ask about (nothing, a guest's session, a failed question) the
// page goes to Lists.
export function ImportPage() {
  // Stryker disable next-line BooleanLiteral: the route's loader has asked already, and the answer is never stale, so an enabled query has nothing left to fetch
  const query = useImportSummary(true);
  const importing = useImportLists();
  const discarding = useDiscardGuestLists();
  // Unticked, not ticked: every list starts ticked, whatever the lists are.
  const [unticked, setUnticked] = useState<ReadonlySet<string>>(new Set());
  const [asking, setAsking] = useState(false);
  const leaving = usePendingTo("/");
  const [failed, setFailed] = useState<Error | null>(null);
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

  const { lists, accountListCount, ownProductCount } = query.data;
  // The non-zero counts, "2 products, 1 category and 1 unit" (ACC-4.10).
  const own = [
    ownProductCount > 0 && plural(ownProductCount, "product", "products"),
    query.data.ownCategoryCount > 0 &&
      plural(query.data.ownCategoryCount, "category", "categories"),
    query.data.ownUnitCount > 0 &&
      plural(query.data.ownUnitCount, "unit", "units"),
  ].filter((part): part is string => part !== false);
  const last = own.pop();
  const ownText =
    own.length > 0 ? `${own.join(", ")} and ${String(last)}` : last;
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
    <>
      <Card>
        <p className="text-center font-bold">
          This browser has {plural(lists.length, "list", "lists")} from before
          you logged in.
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
        {/* The lists in a panel of their own, a ticked row green like Lists' selection (ADR 0086, item 29). */}
        <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-control border border-border">
          {lists.map((list) => (
            <li key={list.id}>
              <Checkbox
                checked={!unticked.has(list.id)}
                disabled={busy}
                className={cn(
                  // Stryker disable next-line StringLiteral: Tailwind class name: jsdom applies no CSS, so no test can tell the change apart
                  "px-3 has-checked:bg-hover has-focus-visible:ring-inset",
                  busy && "opacity-60",
                )}
                label={<span className="block truncate">{list.name}</span>}
                hint={items(list.itemCount)}
                onCheckedChange={() => {
                  setUnticked((now) => {
                    const next = new Set(now);
                    if (!next.delete(list.id)) next.add(list.id);
                    return next;
                  });
                }}
              />
            </li>
          ))}
        </ul>
        <div className="grid text-sm text-muted-foreground">
          {wordings.map(({ shown, text }, index) => (
            <p
              key={index}
              className={cn("col-start-1 row-start-1", !shown && "invisible")}
              aria-hidden={shown ? undefined : true}
            >
              {shown ? text : longest}
            </p>
          ))}
        </div>
        {ownText ? (
          <p className="text-sm text-muted-foreground">
            {ownText} you added or changed in this browser will be lost.
          </p>
        ) : null}
        {failed ? (
          <FormError>
            {refusalText(failed, notImported(failed)) ?? notImported(failed)}
          </FormError>
        ) : null}
        <div className="mt-3">
          <ActionRow
            primary={
              <Button
                disabled={count === 0 || discarding.isPending}
                busy={importing.isPending}
                onClick={submit}
              >
                {`Import ${plural(count, "list", "lists")}`}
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
      </Card>
      <CardFooterLine
        question="Not sure yet?"
        to="/"
        disabled={busy}
        busy={leaving}
      >
        Decide later
      </CardFooterLine>
      <p className="text-center text-sm text-muted-foreground">
        We&apos;ll ask again next time you open Szop.
      </p>
    </>
  );
}
