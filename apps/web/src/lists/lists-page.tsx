// Purpose: the home page, with all the lists.
// Logic: the empty, loading and error states, and selecting lists to delete:
// started by a button or a long press, kept in the browser's history so that
// Back ends it, with Select all and the focus moved after a delete.
// Exports:
// - `ListsPage`: the page, for the routes.
// - `ListsSkeleton`: its loading state, for the routes.
// - `NewListLink`: the New list link of the page's header, for the routes.
// - `isSelecting`: whether a history entry's state means selecting; exported
//   for the tests.

import { ChevronRight, LoaderCircle, Plus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import type { List } from "@szop/shared";
import raccoon from "@/brand/raccoon.svg";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Button, buttonVariants } from "@/components/ui/button.tsx";
import { LoadError } from "@/components/ui/load-error.tsx";
import { Checkbox } from "@/components/ui/checkbox.tsx";
import { TextAction } from "@/components/ui/text-action.tsx";
import { cn } from "@/lib/utils.ts";
import {
  coarseQuery,
  desktopQuery,
  useMediaQuery,
} from "../shell/use-media-query.ts";
import { BottomBar } from "./list-screen.tsx";
import { DeleteListsDialog } from "./delete-lists-dialog.tsx";
import { usePendingTo } from "../shell/use-pending-to.ts";
import { useLists } from "./use-lists.ts";
import { useLongPress } from "./use-long-press.ts";

// On a phone the link fills a bar at the bottom of the screen, within the
// thumb's reach; on a desktop the shell shows it beside the h1.
export function NewListLink({ sticky }: { sticky?: boolean }) {
  const link = (
    // Stryker disable next-line StringLiteral: class names only, no behavior
    <Link
      to="/lists/new"
      // Stryker disable next-line StringLiteral: Tailwind class name: jsdom applies no CSS, so no test can tell the change apart
      // Stryker disable next-line ConditionalExpression: a Tailwind class chosen by a flag, jsdom applies no CSS
      // Stryker disable next-line LogicalOperator: a Tailwind class chosen by a flag, jsdom applies no CSS
      className={cn(buttonVariants(), "gap-2", sticky && "w-full")}
    >
      <Plus aria-hidden="true" />
      New list
    </Link>
  );
  return sticky ? <BottomBar>{link}</BottomBar> : link;
}

// The lists panel's outline: its count row and three empty list rows, the
// same shape as the loaded panel.
export function ListsSkeleton() {
  return (
    <div
      aria-busy="true"
      className="flex flex-col divide-y divide-border overflow-hidden rounded-surface bg-card motion-safe:animate-pulse"
    >
      <div className="flex min-h-14 items-center justify-between px-4">
        <div className="h-3 w-16 rounded-inner bg-hover" />
        <div className="h-3 w-12 rounded-inner bg-hover" />
      </div>
      {[0, 1, 2].map((row) => (
        <div
          key={row}
          data-testid="skeleton-card"
          className="flex min-h-14 items-center px-4"
        >
          <div className="h-3 w-1/3 rounded-inner bg-hover" />
        </div>
      ))}
    </div>
  );
}

// Selecting is held in the history entry's state: starting it pushes an
// entry, so Back stops it without leaving the page, and every other way out
// pops that entry again.
export function isSelecting(state: unknown): boolean {
  return (
    typeof state === "object" &&
    state !== null &&
    "selecting" in state &&
    state.selecting === true
  );
}

// A list's row: a link, or while selecting a label around a checkbox, so a
// tap anywhere on it toggles. On a touch screen a long press starts selecting.
function ListRow({
  list,
  selecting,
  checked,
  coarse,
  onLongPress,
  onToggle,
}: {
  list: List;
  selecting: boolean;
  checked: boolean;
  coarse: boolean;
  onLongPress: () => void;
  onToggle: () => void;
}) {
  const press = useLongPress(onLongPress, { disabled: selecting });
  const busy = usePendingTo(`/lists/${list.id}`);
  const row =
    // Stryker disable next-line StringLiteral: Tailwind class name: jsdom applies no CSS, so no test can tell the change apart
    "flex min-h-14 min-w-0 items-center px-4 font-semibold text-card-foreground outline-none";
  return (
    <li
      className="min-w-0"
      {...(coarse ? press.handlers : {})}
      // The click that ends a long press must neither open nor toggle the row.
      onClickCapture={(event) => {
        if (!press.pressed()) return;
        event.preventDefault();
        event.stopPropagation();
      }}
    >
      {selecting ? (
        <Checkbox
          checked={checked}
          onCheckedChange={onToggle}
          label={<span className="block truncate">{list.name}</span>}
          className={cn(
            row,
            // Stryker disable next-line StringLiteral: Tailwind class name: jsdom applies no CSS, so no test can tell the change apart
            "min-h-14 gap-3 text-base has-checked:bg-hover has-focus-visible:ring-inset",
          )}
        />
      ) : (
        <Link
          to={`/lists/${list.id}`}
          aria-busy={busy || undefined}
          className={cn(
            row,
            // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
            "justify-between",
            // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
            busy && "bg-hover",
            // Stryker disable next-line StringLiteral: Tailwind class name: jsdom applies no CSS, so no test can tell the change apart
            "focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset",
            // No text selection or callout menu on a long press.
            // Stryker disable next-line StringLiteral: Tailwind class name: jsdom applies no CSS, so no test can tell the change apart
            "select-none no-callout",
          )}
        >
          <span className="truncate">{list.name}</span>
          {busy ? (
            <LoaderCircle
              aria-hidden="true"
              className="size-5 shrink-0 text-primary motion-safe:animate-spin"
            />
          ) : (
            <ChevronRight
              aria-hidden="true"
              className="size-5 shrink-0 text-muted-foreground"
            />
          )}
        </Link>
      )}
    </li>
  );
}

// The lists page at /: the home screen. The shell gives it its title and,
// on a desktop, the New list link.
export function ListsPage() {
  const query = useLists();
  const desktop = useMediaQuery(desktopQuery);
  const coarse = useMediaQuery(coarseQuery);
  const navigate = useNavigate();
  const loc = useLocation();
  const selecting = isSelecting(loc.state);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [byLongPress, setByLongPress] = useState(false);
  // Stryker disable next-line ArrayDeclaration: confirming is set before the dialog opens
  const [confirming, setConfirming] = useState<Pick<List, "id" | "name">[]>([]);
  const [asking, setAsking] = useState(false);

  // One Back per selecting: a repeated Esc or a double tap must not leave the page.
  // Stryker disable next-line BooleanLiteral: the effect on [selecting] resets it on mount
  const stopped = useRef(false);
  const stop = () => {
    if (stopped.current) return;
    stopped.current = true;
    void navigate(-1);
  };
  useEffect(() => {
    stopped.current = false;
  }, [selecting]);
  // Whenever selecting ends, whichever way, what it held is cleared.
  const [wasSelecting, setWasSelecting] = useState(selecting);
  if (wasSelecting !== selecting) {
    setWasSelecting(selecting);
    if (!selecting) {
      setSelected(new Set());
      setByLongPress(false);
      setAsking(false);
    }
  }
  // After a delete the opener is gone, so the focus moves to the page title:
  // from a list's page (location state), or when selecting ends here.
  const refocus = useRef(false);
  useEffect(() => {
    const fromList =
      // Stryker disable next-line ConditionalExpression: the location state is an object or null, so the check only narrows the type for `in`
      typeof loc.state === "object" &&
      loc.state !== null &&
      "deleted" in loc.state;
    if (selecting || !(refocus.current || fromList)) return;
    refocus.current = false;
    // Stryker disable next-line OptionalChaining: the shell always draws the page's h1
    document.querySelector("h1")?.focus();
    // loc.state only matters when the page mounts
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selecting]);
  useEffect(() => {
    if (!selecting || asking) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.repeat) stop();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
    };
    // stop only wraps the stable navigate
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selecting, asking]);

  // A failed refetch keeps the page: the card is for lists never loaded.
  if (query.isLoadingError) {
    return (
      <>
        <LoadError
          title="The lists could not be loaded."
          message={query.error.message}
          onRetry={() => {
            void query.refetch();
          }}
        />
        {!desktop && <NewListLink sticky />}
      </>
    );
  }

  const lists = query.data;
  // A selected list that a refetch dropped is not counted.
  // Stryker disable next-line ArrayDeclaration: a non-list entry is filtered out the same as no entry
  const chosen = (lists ?? []).filter((list) => selected.has(list.id));
  const allChosen = lists !== undefined && chosen.length === lists.length;
  const start = (id?: string) => {
    void navigate("/", { state: { selecting: true } });
    if (id) {
      setSelected(new Set([id]));
      setByLongPress(true);
    }
  };
  const toggle = (id: string) => {
    const next = new Set(chosen.map((list) => list.id));
    if (!next.delete(id)) next.add(id);
    setSelected(next);
    if (next.size === 0 && byLongPress) stop();
  };
  return (
    <>
      {!lists ? (
        <Skeleton loading>
          <ListsSkeleton />
        </Skeleton>
      ) : lists.length === 0 ? (
        <div className="flex flex-col items-center gap-4 py-12 text-center">
          <img
            src={raccoon}
            alt=""
            width={120}
            height={120}
            className="opacity-55 grayscale"
          />
          <p className="text-xl font-semibold text-muted-foreground">
            Create your first list
          </p>
        </div>
      ) : (
        <div className="flex min-w-0 flex-col divide-y divide-border overflow-hidden rounded-surface bg-card">
          {selecting ? (
            <div className="flex min-h-14 items-center gap-2 px-2">
              {/* The key makes ✕ a new element: reused from the Select button, it
                  would fade from the outline look to the ghost one (#397). */}
              <Button
                key="cancel"
                variant="ghost"
                size="icon"
                aria-label="Stop selecting"
                onClick={stop}
              >
                <X aria-hidden="true" />
              </Button>
              <p aria-live="polite" className="min-w-0 flex-1 font-bold">
                <span className="max-xs:sr-only">
                  {chosen.length} of {lists.length} selected
                </span>
                <span aria-hidden="true" className="xs:hidden">
                  {chosen.length}/{lists.length}
                </span>
              </p>
              <TextAction
                onClick={() => {
                  setSelected(
                    allChosen
                      ? new Set()
                      : new Set(lists.map((list) => list.id)),
                  );
                }}
              >
                {allChosen ? "Deselect all" : "Select all"}
              </TextAction>
              <Button
                variant="destructive"
                size="row"
                disabled={chosen.length === 0}
                onClick={() => {
                  setConfirming(chosen);
                  setAsking(true);
                }}
              >
                Delete
              </Button>
            </div>
          ) : (
            <div className="flex min-h-14 items-center justify-between px-4">
              <p className="text-muted-foreground">
                {lists.length === 1
                  ? "1 list"
                  : `${String(lists.length)} lists`}
              </p>
              <Button
                key="select"
                variant="outline"
                size="row"
                onClick={() => {
                  start();
                }}
              >
                Select
              </Button>
            </div>
          )}
          <ul className="flex min-w-0 flex-col divide-y divide-border">
            {lists.map((list) => (
              <ListRow
                key={list.id}
                list={list}
                selecting={selecting}
                checked={selected.has(list.id)}
                coarse={coarse}
                onLongPress={() => {
                  start(list.id);
                }}
                onToggle={() => {
                  toggle(list.id);
                }}
              />
            ))}
          </ul>
        </div>
      )}
      {!desktop && !selecting && <NewListLink sticky />}
      <DeleteListsDialog
        lists={confirming}
        open={asking}
        onOpenChange={setAsking}
        onDeleted={() => {
          refocus.current = true;
          stop();
        }}
      />
    </>
  );
}
