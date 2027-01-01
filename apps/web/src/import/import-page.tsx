// Purpose: the page at /import, where a person who logged in picks which lists
// and templates they made as a guest to keep.
// Logic: the ticks of the two groups, the counts, the sentences
// about the own products and what is lost, the import, the discard and
// their errors. It goes to Lists when there is nothing to ask.
// Exports: `ImportPage`, for the routes.

import { items, listOf } from "../i18n/counts.ts";
import { useState } from "react";
import { plural, t } from "@lingui/core/macro";
import { Navigate } from "react-router";
import { ActionRow } from "@/components/ui/action-row.tsx";
import { FormError } from "@/components/ui/form-error.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Card } from "@/components/ui/card.tsx";
import { Checkbox } from "@/components/ui/checkbox.tsx";
import { CardSkeleton, Skeleton } from "@/components/ui/skeleton.tsx";
import { CardFooterLine, TextAction } from "@/components/ui/text-action.tsx";
import { cn } from "@/lib/utils.ts";
import { guestLists, guestTemplates, guestThings } from "./guest-things.ts";
import { refusalText, withAdvice } from "../api/client.ts";
import { usePendingTo } from "../shell/use-pending-to.ts";
import { showNotice } from "../shell/toasts.tsx";
import { DiscardDialog } from "./discard-dialog.tsx";
import {
  useDiscardGuestLists,
  useImportLists,
  useImportSummary,
} from "./use-import.ts";
import { useOnline } from "../shell/use-online.ts";

// What a count of lists plus templates was, worded by what the request held; 0 is the own products alone.
const imported = (count: number, hasLists: boolean, hasTemplates: boolean) =>
  count === 0
    ? t`Products imported`
    : !hasTemplates
      ? plural(count, { one: "# list imported", other: "# lists imported" })
      : !hasLists
        ? plural(count, {
            one: "# template imported",
            other: "# templates imported",
          })
        : plural(count, {
            one: "# lists and templates imported",
            other: "# lists and templates imported",
          });

const discarded = (count: number, hasLists: boolean, hasTemplates: boolean) =>
  count === 0
    ? t`Products discarded`
    : !hasTemplates
      ? plural(count, { one: "# list discarded", other: "# lists discarded" })
      : !hasLists
        ? plural(count, {
            one: "# template discarded",
            other: "# templates discarded",
          })
        : plural(count, {
            one: "# lists and templates discarded",
            other: "# lists and templates discarded",
          });

const notImported = (error: Error) =>
  withAdvice(t`The import failed. Nothing has changed.`, error);

// /import (ACC-4.7): the guest's lists and templates in two groups, each row
// with a checkbox, ticked at first (an ID is unique across both).
// A row is a label around its checkbox, as on the lists page while selecting.
// Without lists to ask about (nothing, a guest's session, a failed question) the
// page goes to Lists.
export function ImportPage() {
  const online = useOnline();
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
    ownProductCount,
    ownCategoryCount,
    ownUnitCount,
    ownOrderCount,
  } = query.data;
  // What is lost, named only when there is some (ACC-4.10): "categories, units and saved orders".
  const lost = [
    ownCategoryCount > 0 && t`categories`,
    ownUnitCount > 0 && t`units`,
    ownOrderCount > 0 && t`saved orders`,
  ].filter((part) => part !== false);
  const total = lists.length + templates.length;
  // One paragraph, each sentence only when it applies (picture 7.1).
  const own = [
    ownProductCount > 0 &&
      (total > 0
        ? plural(ownProductCount, {
            one: "# product you added or changed in the catalog will be imported too, whatever you tick.",
            other:
              "# products you added or changed in the catalog will be imported too, whatever you tick.",
          })
        : plural(ownProductCount, {
            one: "# product you added or changed in the catalog will be imported.",
            other:
              "# products you added or changed in the catalog will be imported.",
          })),
    lost.length > 0 &&
      t`Own ${{ things: listOf(lost) }} you added or changed in this browser will be lost.`,
  ]
    .filter(Boolean)
    .join(" ");
  const ticked = lists.filter((list) => !unticked.has(list.id));
  const tickedTemplates = templates.filter((item) => !unticked.has(item.id));
  const count = ticked.length;
  const tickedTotal = count + tickedTemplates.length;
  const busy = importing.isPending || discarding.isPending;
  // "Import 2 lists and 1 template": the non-zero groups; "Import 0 lists" when nothing is ticked.
  const importLabel =
    tickedTotal > 0
      ? t`Import ${{ things: listOf(guestThings(count, tickedTemplates.length)) }}`
      : ownProductCount > 0
        ? t`Import ${plural(ownProductCount, { one: "# product", other: "# products" })}`
        : total === 0
          ? t`Import`
          : t`Import ${{ things: lists.length > 0 ? guestLists(0) : guestTemplates(0) }}`;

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
        onSuccess: (done) => {
          showNotice(imported(done, count > 0, tickedTemplates.length > 0));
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
      onSuccess: (done) => {
        showNotice(discarded(done, lists.length > 0, templates.length > 0));
      },
    });
  };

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
            <span>{t`${groupTicked} of ${{ total: rows.length }} ticked`}</span>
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
            {every ? t`Deselect all` : t`Select all`}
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
                  "pressable px-3 has-checked:bg-hover has-focus-visible:ring-inset",
                  busy && "opacity-60",
                )}
                label={<span className="block truncate">{row.name}</span>}
                hint={row.itemCount === 0 ? t`No items` : items(row.itemCount)}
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
          {total === 0
            ? t`This browser has data from before you logged in.`
            : t`This browser has ${{ things: listOf(guestThings(lists.length, templates.length)) }} from before you logged in.`}
        </p>
        {lists.length > 0 ? group(t`Lists`, lists) : null}
        {templates.length > 0 ? group(t`Templates`, templates) : null}
        {total > 0 ? (
          <p className="text-sm text-muted-foreground">
            {t`Tick what you want to keep, or discard it.`}
          </p>
        ) : null}
        {own ? <p className="text-sm text-muted-foreground">{own}</p> : null}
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
                  !online ||
                  (tickedTotal === 0 && ownProductCount === 0) ||
                  discarding.isPending
                }
                busy={importing.isPending}
                onClick={submit}
              >
                {importLabel}
              </Button>
            }
            cancel={
              <Button
                variant="outline"
                disabled={!online || busy}
                onClick={() => {
                  setAsking(true);
                }}
              >
                {t`Discard them`}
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
        question={t`Not sure yet?`}
        to="/"
        disabled={busy}
        busy={leaving}
        shortcut="back"
      >
        {t`Decide later`}
      </CardFooterLine>
      <p className="text-center text-sm text-muted-foreground">
        {t`We'll ask each time you open Szop, until you log out.`}
      </p>
    </>
  );
}
