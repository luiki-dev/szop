import { useEffect, useRef, useState } from "react";
import { Navigate, useNavigate } from "react-router";
import { Button } from "@/components/ui/button.tsx";
import { cn } from "@/lib/utils.ts";
import { ApiRequestError } from "../api/client.ts";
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

// The server has no guest for this session any more: not a failure.
const nothingToImport = (error: Error) =>
  error instanceof ApiRequestError && error.code === "nothing_to_import";

// /import (ACC-4.7): the guest's lists, each with a checkbox, ticked at first.
// A row is a label around its checkbox, as on the lists page while selecting.
// Without lists to ask about (nothing, a guest's session, a failed question) the
// page goes to Lists.
export function ImportPage() {
  const query = useImportSummary(true);
  const importing = useImportLists();
  const discarding = useDiscardGuestLists();
  const navigate = useNavigate();
  // Unticked, not ticked: every list starts ticked, whatever the lists are.
  const [unticked, setUnticked] = useState<ReadonlySet<string>>(new Set());
  const [asking, setAsking] = useState(false);
  const [failed, setFailed] = useState(false);
  // tabIndex -1 gives the alert a place for focus to go, as in the forms.
  const alert = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (failed) alert.current?.focus();
  }, [failed]);

  if (query.isError || query.data === null) {
    return <Navigate to="/" replace />;
  }
  if (!query.data) return null;

  const { lists, accountListCount } = query.data;
  const ticked = lists.filter((list) => !unticked.has(list.id));
  const count = ticked.length;
  const all = count === lists.length;
  const busy = importing.isPending || discarding.isPending;

  const toLists = () => {
    void navigate("/", { replace: true });
  };

  const submit = () => {
    setFailed(false);
    importing.mutate(
      ticked.map((list) => list.id),
      {
        onSuccess: (imported) => {
          showNotice(`${plural(imported, "list", "lists")} imported`);
          toLists();
        },
        onError: (error) => {
          if (nothingToImport(error)) toLists();
          else setFailed(true);
        },
      },
    );
  };

  const discard = () => {
    discarding.mutate(undefined, {
      onSuccess: (discarded) => {
        showNotice(`${plural(discarded, "list", "lists")} discarded`);
        toLists();
      },
      onError: (error) => {
        if (nothingToImport(error)) toLists();
      },
    });
  };

  // The three wordings above the buttons share one grid cell, and only the
  // current one shows: the area keeps the height of the tallest, so the
  // buttons do not move while ticking.
  const target = count === 1 ? "this list" : `these ${String(count)}`;
  const sentence =
    accountListCount === 0
      ? `Your account has no lists yet. Importing adds ${target} to it; names stay as they are.`
      : `Your account has ${plural(accountListCount, "list", "lists")}. Importing adds ${target} next to ${accountListCount === 1 ? "it" : "them"}; names stay as they are.`;
  // What a hidden wording holds, so the area keeps one height whatever the count.
  const longest = `${accountListCount === 0 ? "Your account has no lists yet." : `Your account has ${plural(accountListCount, "list", "lists")}.`} Importing adds these ${String(lists.length)} ${accountListCount === 0 ? "to it" : `next to ${accountListCount === 1 ? "it" : "them"}`}; names stay as they are. The unticked lists are deleted.`;
  const wordings = [
    { shown: all && count > 0, text: sentence },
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
    <section className="mx-auto mt-4 flex w-full flex-col gap-3 rounded-surface bg-card p-4 text-card-foreground lg:mx-0 lg:max-w-100">
      <p className="text-center font-bold">
        This browser has {plural(lists.length, "list", "lists")} from before you
        logged in.
      </p>
      <div className="flex items-baseline justify-between text-sm text-muted-foreground">
        <span>
          {count} of {lists.length} ticked
        </span>
        <button
          type="button"
          disabled={busy}
          className="min-h-11 font-semibold text-link underline disabled:opacity-50"
          onClick={() => {
            setUnticked(
              all ? new Set(lists.map((list) => list.id)) : new Set(),
            );
          }}
        >
          {all ? "Deselect all" : "Select all"}
        </button>
      </div>
      <ul className="flex flex-col gap-2">
        {lists.map((list) => (
          <li key={list.id}>
            <label
              className={cn(
                "flex min-h-12 cursor-pointer items-center gap-3 rounded-surface bg-muted px-3 py-2",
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
          The lists weren't imported. Nothing has changed: check your connection
          and try again.
        </p>
      ) : null}
      <Button disabled={count === 0 || busy} onClick={submit}>
        {importing.isPending
          ? "Importing…"
          : `Import ${plural(count, "list", "lists")}`}
      </Button>
      <Button
        variant="outline"
        disabled={busy}
        onClick={() => {
          setAsking(true);
        }}
      >
        Discard them
      </Button>
      <DiscardDialog
        count={lists.length}
        open={asking}
        pending={discarding.isPending}
        error={
          discarding.isError && !nothingToImport(discarding.error)
            ? discarding.error
            : undefined
        }
        onOpenChange={(next) => {
          if (!next) discarding.reset();
          setAsking(next);
        }}
        onConfirm={discard}
      />
    </section>
  );
}
