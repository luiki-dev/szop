// Purpose: the page at /import, where a person who logged in picks which lists
// and templates they made as a guest to keep.
// Logic: the ticks of the two groups, the counts and the sentences about them
// and about the own products and what is lost, the import, the discard and
// their errors. It goes to Lists when there is nothing to ask.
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

// What a count of lists plus templates was, worded by what the request held; 0 is the own products alone.
const outcome = (
  count: number,
  hasLists: boolean,
  hasTemplates: boolean,
  done: string,
) =>
  `${
    count === 0
      ? "Products"
      : !hasTemplates
        ? plural(count, "list", "lists")
        : !hasLists
          ? plural(count, "template", "templates")
          : `${String(count)} lists and templates`
  } ${done}`;

const notImported = (error: Error) =>
  `The import failed. Nothing has changed.${notSaved(error) ? " Check your connection and try again." : ""}`;

// /import (ACC-4.7): the guest's lists and templates in two groups, each row
// with a checkbox, ticked at first (an ID is unique across both).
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

  const {
    lists,
    templates,
    accountListCount,
    ownProductCount,
    ownCategoryCount,
    ownUnitCount,
    ownOrderCount,
  } = query.data;
  // What is lost, named only when there is some (ACC-4.10): "categories, units and saved orders".
  const lost = [
    ownCategoryCount > 0 && "categories",
    ownUnitCount > 0 && "units",
    ownOrderCount > 0 && "saved orders",
  ].filter((part): part is string => part !== false);
  const lastLost = lost.pop();
  const lostText =
    lost.length > 0 ? `${lost.join(", ")} and ${String(lastLost)}` : lastLost;
  const ticked = lists.filter((list) => !unticked.has(list.id));
  const tickedTemplates = templates.filter((item) => !unticked.has(item.id));
  const count = ticked.length;
  const total = lists.length + templates.length;
  const tickedTotal = count + tickedTemplates.length;
  const all = tickedTotal === total;
  const busy = importing.isPending || discarding.isPending;
  // "Import 2 lists and 1 template": the non-zero groups; "Import 0 lists" when nothing is ticked.
  const importLabel = [
    count > 0 && plural(count, "list", "lists"),
    tickedTemplates.length > 0 &&
      plural(tickedTemplates.length, "template", "templates"),
  ].filter((part): part is string => part !== false);
  const importText =
    importLabel.length > 0
      ? importLabel.join(" and ")
      : ownProductCount > 0
        ? plural(ownProductCount, "product", "products")
        : total === 0
          ? ""
          : plural(
              0,
              lists.length > 0 ? "list" : "template",
              lists.length > 0 ? "lists" : "templates",
            );

  const submit = () => {
    setFailed(null);
    importing.mutate(
      {
        listIds: ticked.map((list) => list.id),
        templateIds: tickedTemplates.map((item) => item.id),
      },
      {
        // The per-call onSuccess shows the toast before the page's <Navigate> unmounts it.
        // `imported` counts lists plus templates, so a mix says "lists and templates"; 0 is the own products alone.
        onSuccess: (imported) => {
          showNotice(
            outcome(
              imported,
              count > 0,
              tickedTemplates.length > 0,
              "imported",
            ),
          );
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
        showNotice(
          outcome(
            discarded,
            lists.length > 0,
            templates.length > 0,
            "discarded",
          ),
        );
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
  const base = count > 0 ? sentence : "";
  const noun = templates.length === 0 ? "list" : "one";
  const unticks =
    total - tickedTotal === 1
      ? `The unticked ${noun} is deleted.`
      : `The unticked ${noun === "one" ? "ones are" : "lists are"} deleted.`;
  const wordings = [
    { shown: all, text: base },
    { shown: !all && tickedTotal > 0, text: `${base} ${unticks}`.trim() },
    {
      shown: tickedTotal === 0,
      text: "Tick what you want to keep, or discard it.",
    },
  ];
  const group = (
    title: string,
    rows: { id: string; name: string; itemCount: number }[],
  ) => {
    const groupTicked = rows.filter((row) => !unticked.has(row.id)).length;
    const every = groupTicked === rows.length;
    return (
      <section
        key={title}
        role="group"
        aria-label={title}
        className="flex flex-col gap-2"
      >
        <div className="flex items-baseline justify-between text-sm text-muted-foreground">
          <span>
            <b>{title}</b> ·{" "}
            <span>
              {groupTicked} of {rows.length} ticked
            </span>
          </span>
          <TextAction
            disabled={busy}
            onClick={() => {
              setUnticked((now) => {
                const next = new Set(now);
                for (const row of rows) {
                  if (every) next.add(row.id);
                  else next.delete(row.id);
                }
                return next;
              });
            }}
          >
            {every ? "Deselect all" : "Select all"}
          </TextAction>
        </div>
        {/* The rows in a panel of their own, a ticked row green like Lists' selection (ADR 0086, item 29). */}
        <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-control border border-border">
          {rows.map((row) => (
            <li key={row.id}>
              <Checkbox
                checked={!unticked.has(row.id)}
                disabled={busy}
                className={cn(
                  // Stryker disable next-line StringLiteral: Tailwind class name: jsdom applies no CSS, so no test can tell the change apart
                  "px-3 has-checked:bg-hover has-focus-visible:ring-inset",
                  busy && "opacity-60",
                )}
                label={<span className="block truncate">{row.name}</span>}
                hint={items(row.itemCount)}
                onCheckedChange={() => {
                  setUnticked((now) => {
                    const next = new Set(now);
                    if (!next.delete(row.id)) next.add(row.id);
                    return next;
                  });
                }}
              />
            </li>
          ))}
        </ul>
      </section>
    );
  };

  return (
    <>
      <Card>
        <p className="text-center font-bold">
          This browser has{" "}
          {[
            lists.length > 0 && plural(lists.length, "list", "lists"),
            templates.length > 0 &&
              plural(templates.length, "template", "templates"),
          ]
            .filter((part) => part !== false)
            .join(" and ") || "data"}{" "}
          from before you logged in.
        </p>
        {lists.length > 0 ? group("Lists", lists) : null}
        {templates.length > 0 ? group("Templates", templates) : null}
        {total > 0 ? (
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
        ) : null}
        {ownProductCount > 0 ? (
          <p className="text-sm text-muted-foreground">
            {ownProductCount === 1
              ? "Your 1 own product comes along."
              : `Your ${String(ownProductCount)} own products come along.`}
          </p>
        ) : null}
        {lostText ? (
          <p className="text-sm text-muted-foreground">
            Own {lostText} you added or changed in this browser will be lost.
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
                disabled={
                  (tickedTotal === 0 && ownProductCount === 0) ||
                  discarding.isPending
                }
                busy={importing.isPending}
                onClick={submit}
              >
                {importText ? `Import ${importText}` : "Import"}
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
          lists={lists.length}
          templates={templates.length}
          products={ownProductCount > 0}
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
