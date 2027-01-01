// Purpose: the home page with the active lists, and the Archive page, which
// shows the same panel for the archived ones.
// Logic: the empty, loading and error states, each row's counts and meta
// line (with the saved order's name), and selecting lists to delete, archive or
// give a categories order (unarchive in the Archive): started by a button or a
// long press, kept in the browser's history so that Back ends it, with Select
// all and the focus moved after the action. A row's own menu (⋮, or M) does the
// same for one list.
// A shared list has a mark that opens its people, and Lists can be filtered by
// sharing. A list shared with me cannot be selected, and its menu only shows
// its people and leaves it.
// When a row or its mark is gone, the focus goes to the list's row, else to the
// nearest one still there, the filter, New list or the page's title. A list
// that another person's change takes away closes its window.
// Offline, New list and the selection's buttons that send are off.
// Exports:
// - `ListsPage`: the page, for the routes.
// - `ListsView`: the panel for either page; the Archive page draws it.
// - `ListsSkeleton`: its loading state, for the routes.
// - `NewListLink`: the New list link of the page's header, for the routes.
// - `SelectionActions`: the selection's bar, also for the templates page.
// - `rowLinkClassName`, `RowEnd`: a row's link and its arrow, also for the templates page.
// - `isSelecting`: whether a history entry's state means selecting; exported
//   for the tests.

import { items } from "../i18n/counts.ts";
import {
  Archive,
  ArchiveRestore,
  ChevronRight,
  ListOrdered,
  LoaderCircle,
  LogOut,
  Pencil,
  Plus,
  SquareCheck,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import { lazy, Suspense, useEffect, useId, useRef, useState } from "react";
import { plural, t } from "@lingui/core/macro";
import { Link, useLocation, useNavigate } from "react-router";
import type { List } from "@szop/shared";
import raccoon from "@/brand/raccoon.svg";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Button, buttonVariants } from "@/components/ui/button.tsx";
import { LoadError } from "@/components/ui/load-error.tsx";
import { Checkbox } from "@/components/ui/checkbox.tsx";
import { TextAction } from "@/components/ui/text-action.tsx";
import { SelectionBar } from "@/components/ui/selection-bar.tsx";
import { cn } from "@/lib/utils.ts";
import {
  coarseQuery,
  desktopQuery,
  useMediaQuery,
} from "../shell/use-media-query.ts";
import { useRowActions, type RowAction } from "../keyboard/row-actions.tsx";
import { RowMenuButton } from "../keyboard/row-menu-button.tsx";
import { BottomBar, renaming, useBarOffset } from "./list-screen.tsx";
import { useCategoryOrders } from "../catalog/use-category-orders.ts";
import { usePendingTo } from "../shell/use-pending-to.ts";
import { useOnline } from "../shell/use-online.ts";
import { inertLink } from "@/components/ui/text-action.tsx";
import { formatDate } from "../i18n/format.ts";
import { activeLists, archivedLists } from "./use-archive.ts";
import { useArchiveLists, useLists, useUnarchiveLists } from "./use-lists.ts";
import { useLongPress } from "./use-long-press.ts";
import { rowsFrom, useRowFocus } from "./row-focus.ts";
import { isShared, ShareLine, ShareMark } from "./share-mark.tsx";
import { ListFilter, readShow, showsList, type Show } from "./list-filter.tsx";

// The dialogs and windows open on demand, so they stay out of the first screen's
// chunks (NFR-3.1); each is mounted at its first opening, so a chunk that
// fails cannot break the page before then.
const CategoriesOrderDialog = lazy(async () => ({
  default: (await import("./categories-order-dialog.tsx"))
    .CategoriesOrderDialog,
}));
const DeleteListsDialog = lazy(async () => ({
  default: (await import("./delete-lists-dialog.tsx")).DeleteListsDialog,
}));
const ShareWindow = lazy(async () => ({
  default: (await import("../sharing/share-window.tsx")).ShareWindow,
}));
const LeaveDialog = lazy(async () => ({
  default: (await import("../sharing/people-step.tsx")).LeaveDialog,
}));

// On a phone the link fills a bar at the bottom of the screen, within the
// thumb's reach; on a desktop the shell shows it beside the h1.
export function NewListLink({ sticky }: { sticky?: boolean }) {
  const inert = useOnline() ? undefined : inertLink;
  const link = (
    // Stryker disable next-line StringLiteral: class names only, no behavior
    <Link
      to="/lists/new"
      data-shortcut="create"
      {...inert}
      // Stryker disable next-line StringLiteral: Tailwind class name: jsdom applies no CSS, so no test can tell the change apart
      // Stryker disable next-line ConditionalExpression: a Tailwind class chosen by a flag, jsdom applies no CSS
      // Stryker disable next-line LogicalOperator: a Tailwind class chosen by a flag, jsdom applies no CSS
      className={cn(buttonVariants(), sticky && "w-full", inert?.className)}
    >
      <Plus aria-hidden="true" />
      {t`New list`}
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
      <div className="flex min-h-14 items-center gap-2 px-4">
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

// "14 items · 3 checked", then "from: …" and "order: …" (the saved order's name,
// once the names are in); in the Archive the date leads.
function metaLine(
  list: List,
  archived: boolean,
  orderNames: ReadonlyMap<string, string>,
) {
  return [
    archived &&
      list.archivedAt &&
      t`Archived ${{ date: formatDate(list.archivedAt) }}`,
    items(list.itemCount),
    list.checkedCount > 0 &&
      plural(list.checkedCount, { one: "# checked", other: "# checked" }),
    list.templateName && t`from: ${{ name: list.templateName }}`,
    list.categoryOrderId &&
      orderNames.has(list.categoryOrderId) &&
      t`order: ${{ name: orderNames.get(list.categoryOrderId) ?? "" }}`,
  ]
    .filter(Boolean)
    .join(" · ");
}

// The selection's actions, pinned at the bottom of the content's column.
export function SelectionActions({
  actions,
}: {
  actions: Parameters<typeof SelectionBar>[0]["actions"];
}) {
  const barRef = useBarOffset();
  return (
    <>
      <div className="h-20" />
      <div
        ref={barRef}
        data-pinned-bar
        className="fixed bottom-0 left-(--column-center) z-raised w-(--column-width) -translate-x-1/2"
      >
        <SelectionBar actions={actions} />
      </div>
    </>
  );
}

// A row's link reaches over the whole row, its arrow included; the row's other
// controls stand above it (`relative`). No text selection or callout menu on a
// long press.
export const rowLinkClassName =
  "pressable flex-1 select-none no-callout after:absolute after:inset-0";

// The arrow at a row's end, or the spinner while its page opens.
export function RowEnd({ busy }: { busy: boolean }) {
  return busy ? (
    <LoaderCircle
      aria-hidden="true"
      className="mr-4 size-5 shrink-0 text-primary motion-safe:animate-spin"
    />
  ) : (
    <ChevronRight
      aria-hidden="true"
      className="mr-4 size-5 shrink-0 text-muted-foreground"
    />
  );
}

// A shared row is narrower by its mark, so its counts wrap instead of being
// cut.
const countsClassName = (shared: boolean) =>
  cn("block", shared ? "break-words" : "truncate");

// A list's row: a link, or while selecting a label around a checkbox, so a
// tap anywhere on it toggles. On a touch screen a long press starts selecting.
function ListRow({
  list,
  archived,
  orderNames,
  selecting,
  checked,
  coarse,
  onLongPress,
  onToggle,
  onShare,
}: {
  list: List;
  archived: boolean;
  orderNames: ReadonlyMap<string, string>;
  selecting: boolean;
  checked: boolean;
  coarse: boolean;
  onLongPress: () => void;
  onToggle: () => void;
  onShare: () => void;
}) {
  // A list of another is not one to select.
  const theirs = list.role !== "owner";
  const press = useLongPress(onLongPress, { disabled: selecting || theirs });
  const { search } = useLocation();
  const shared = isShared(list);
  const busy = usePendingTo(`/lists/${list.id}`);
  const id = useId();
  const row =
    // Stryker disable next-line StringLiteral: Tailwind class name: jsdom applies no CSS, so no test can tell the change apart
    "flex min-h-14 min-w-0 items-center px-4 font-semibold text-card-foreground outline-none";
  return (
    <li
      data-row={list.id}
      className="relative min-w-0"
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
          rowMain
          disabled={theirs}
          checked={checked}
          onCheckedChange={onToggle}
          label={<span className="block truncate">{list.name}</span>}
          hint={
            <>
              <span className={cn(countsClassName(shared), "font-normal")}>
                {metaLine(list, archived, orderNames)}
              </span>
              {shared && (
                <span className="block truncate font-normal">
                  <ShareLine list={list} />
                </span>
              )}
            </>
          }
          className={cn(
            row,
            // Stryker disable next-line StringLiteral: Tailwind class name: jsdom applies no CSS, so no test can tell the change apart
            "min-h-14 gap-3 text-base has-checked:bg-hover",
          )}
        />
      ) : (
        <div className={cn("flex items-center", busy && "bg-hover")}>
          <Link
            to={`/lists/${list.id}`}
            // Going back from the list keeps the filter.
            state={search ? { lists: search } : undefined}
            data-row-main
            aria-busy={busy || undefined}
            aria-labelledby={`${id}-name`}
            aria-describedby={cn(`${id}-meta`, shared && `${id}-shared`)}
            // The mark follows, so no room is kept at the link's end.
            className={cn(row, rowLinkClassName, shared && "pr-0")}
          >
            <span className="min-w-0 py-2">
              <span id={`${id}-name`} className="block truncate">
                {list.name}
              </span>
              <span
                id={`${id}-meta`}
                className={cn(
                  countsClassName(shared),
                  "text-sm font-normal text-muted-foreground",
                )}
              >
                {metaLine(list, archived, orderNames)}
              </span>
              {shared && (
                <span
                  id={`${id}-shared`}
                  className="block truncate text-sm font-normal text-muted-foreground"
                >
                  <ShareLine list={list} />
                </span>
              )}
            </span>
          </Link>
          {shared && <ShareMark list={list} onOpen={onShare} />}
          <RowMenuButton name={list.name} />
          <RowEnd busy={busy} />
        </div>
      )}
    </li>
  );
}

// The lists page at /: the home screen. The shell gives it its title and,
// on a desktop, the New list link.
export function ListsPage() {
  return <ListsView archived={false} />;
}

export function ListsView({ archived }: { archived: boolean }) {
  const query = useLists();
  const archive = useArchiveLists();
  const online = useOnline();
  const unarchive = useUnarchiveLists();
  const desktop = useMediaQuery(desktopQuery);
  const coarse = useMediaQuery(coarseQuery);
  const navigate = useNavigate();
  const loc = useLocation();
  const selecting = isSelecting(loc.state);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [byLongPress, setByLongPress] = useState(false);
  // Stryker disable next-line ArrayDeclaration: confirming is set before the dialog opens
  const [confirming, setConfirming] = useState<
    Pick<List, "id" | "name" | "members">[]
  >([]);
  const [asking, setAsking] = useState(false);
  // Stryker disable next-line ArrayDeclaration: set before the dialog opens
  const [ordered, setOrdered] = useState<List[]>([]);
  const [ordering, setOrdering] = useState(false);
  const [orderingUsed, setOrderingUsed] = useState(false);
  const [askingUsed, setAskingUsed] = useState(false);
  if (ordering && !orderingUsed) setOrderingUsed(true);
  if (asking && !askingUsed) setAskingUsed(true);
  // The window of people and the question before leaving, each for one list.
  const [shared, setShared] = useState<List>();
  const [sharing, setSharing] = useState(false);
  const [leaving, setLeaving] = useState<string>();
  // The row acted on and the others, for the focus when that one is gone.
  const near = useRef<string[]>([]);
  useRowFocus();
  const orders = useCategoryOrders();
  const orderNames = new Map(
    (orders.data ?? []).map((order) => [order.id, order.name]),
  );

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

  const lists =
    query.data && (archived ? archivedLists : activeLists)(query.data);
  // The filter is there while anything on Lists is shared.
  const filtered = !archived && (lists ?? []).some(isShared);
  const show = filtered ? readShow(loc.search) : "all";
  const shown = (lists ?? []).filter((list) => showsList(show, list));
  // A list that is gone takes its window along.
  const gone = (id: string) => lists && !lists.some((list) => list.id === id);
  if (sharing && shared && gone(shared.id)) setSharing(false);
  if (leaving && gone(leaving)) setLeaving(undefined);
  if (asking && confirming.every((list) => gone(list.id))) setAsking(false);
  const setShow = (next: Show) => {
    void navigate(
      { search: next === "all" ? "" : `?show=${next}` },
      { replace: true },
    );
  };
  // Only mine can be selected.
  const mine = shown.filter((list) => list.role === "owner");
  // A selected list that a refetch dropped is not counted.
  // Stryker disable next-line ArrayDeclaration: a non-list entry is filtered out the same as no entry
  const chosen = mine.filter((list) => selected.has(list.id));
  const allChosen = chosen.length === mine.length;
  const start = (id?: string) => {
    void navigate(
      { pathname: loc.pathname, search: loc.search },
      { state: { selecting: true } },
    );
    if (id) {
      setSelected(new Set([id]));
      setByLongPress(true);
    }
  };
  const askDelete = (
    these: Pick<List, "id" | "name" | "members">[],
    row?: string,
  ) => {
    if (row) remember(row);
    else near.current = [];
    setConfirming(these);
    setAsking(true);
  };
  const askOrder = (these: List[]) => {
    setOrdered(these);
    setOrdering(true);
  };
  // After an action on the selected lists the opener is gone: selecting ends,
  // focus to the title. Asked from a row's own menu, there is none to end.
  const done = () => {
    if (!selecting) return;
    refocus.current = true;
    stop();
  };
  const moving = archived
    ? { label: t`Unarchive`, Icon: ArchiveRestore, change: unarchive }
    : {
        label: t({ context: "the action", message: "Archive" }),
        Icon: Archive,
        change: archive,
      };
  const remember = (id: string) => {
    near.current = rowsFrom(
      shown.map((list) => list.id),
      id,
    );
  };
  const openSharing = (list: List) => {
    remember(list.id);
    setShared(list);
    setSharing(true);
  };
  // The list's own row, else the nearest one still there, for another person's
  // change may take that away too; else the filter that now shows nothing, else
  // "New list", which the Archive has not, else the title.
  const focusNear = () =>
    near.current
      .map((id) =>
        document.querySelector<HTMLElement>(
          `[data-row="${id}"] [data-row-main]`,
        ),
      )
      .find((main) => main !== null) ??
    document.querySelector<HTMLElement>("[data-filter]") ??
    document.querySelector<HTMLElement>('[data-shortcut="create"]') ??
    document.querySelector("h1");
  const toggle = (id: string) => {
    const next = new Set(chosen.map((list) => list.id));
    if (!next.delete(id)) next.add(id);
    setSelected(next);
    if (next.size === 0 && byLongPress) stop();
  };
  useRowActions((rowId) => {
    const row = shown.find((one) => one.id === rowId);
    if (!row) return undefined;
    const theirs = row.role !== "owner";
    // Only a list of mine that nobody can reach yet is there to be shared; an
    // archived one can only take access away.
    const unshared = !isShared(row) && !archived;
    const share: RowAction = {
      id: "share",
      label: unshared ? t`Share` : t`Who has access`,
      icon: <UserPlus aria-hidden="true" />,
      // The owner's window asks the server, so offline it has nothing to show.
      off: !online && !theirs,
      run: () => {
        openSharing(row);
      },
    };
    const select: RowAction = {
      id: "select",
      label: t`Select`,
      icon: <SquareCheck aria-hidden="true" />,
      run: () => {
        (selecting ? toggle : start)(rowId);
      },
    };
    // While selecting, D is the bar's Delete, for all that is selected.
    if (selecting) return theirs ? [] : [select];
    if (theirs) {
      return [
        share,
        {
          id: "leave",
          label: t`Leave list`,
          icon: <LogOut aria-hidden="true" />,
          off: !online,
          destructive: true,
          apart: true,
          run: () => {
            remember(rowId);
            setLeaving(rowId);
          },
        },
      ];
    }
    return [
      select,
      share,
      ...(archived
        ? []
        : [
            {
              id: "rename",
              label: t`Rename`,
              icon: <Pencil aria-hidden="true" />,
              off: !online,
              run: () => {
                void navigate(`/lists/${rowId}`, {
                  state: { ...renaming, lists: loc.search },
                });
              },
            },
            {
              id: "order",
              label: t`Categories order`,
              icon: <ListOrdered aria-hidden="true" />,
              off: !online,
              run: () => {
                askOrder([row]);
              },
            },
          ]),
      {
        id: "archive",
        label: moving.label,
        icon: <moving.Icon aria-hidden="true" />,
        off: !online,
        leaves: true,
        run: () => {
          moving.change.mutate([rowId]);
        },
      },
      {
        id: "delete",
        label: t`Delete`,
        icon: <Trash2 aria-hidden="true" />,
        off: !online,
        destructive: true,
        apart: true,
        run: () => {
          askDelete([row], rowId);
        },
      },
    ];
  });

  // A failed refetch keeps the page: the card is for lists never loaded.
  if (query.isLoadingError) {
    return (
      <>
        <LoadError
          title={t`The lists could not be loaded.`}
          message={query.error.message}
          onRetry={() => {
            void query.refetch();
          }}
        />
        {!desktop && !archived && <NewListLink sticky />}
      </>
    );
  }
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
            {archived ? t`Nothing archived yet` : t`Create your first list`}
          </p>
          {archived && (
            <p className="text-muted-foreground">
              {t`Archive a list from its menu or from Select.`}
            </p>
          )}
        </div>
      ) : (
        <div
          data-rows
          className="flex min-w-0 flex-col divide-y divide-border overflow-hidden rounded-surface bg-card"
        >
          {selecting ? (
            <div className="flex min-h-14 items-center gap-2 px-2">
              {/* The key makes ✕ a new element: reused from the Select button, it
                  would fade from the outline look to the ghost one (#397). */}
              <Button
                key="cancel"
                variant="ghost"
                size="icon"
                aria-label={t`Stop selecting`}
                data-shortcut="back"
                onClick={stop}
              >
                <X aria-hidden="true" />
              </Button>
              <p aria-live="polite" className="min-w-0 flex-1 font-bold">
                <span className="max-xs:sr-only">
                  {t`${{ chosen: chosen.length }} of ${{ total: mine.length }} selected`}
                </span>
                <span aria-hidden="true" className="xs:hidden">
                  {chosen.length}/{mine.length}
                </span>
              </p>
              <TextAction
                onClick={() => {
                  setSelected(
                    allChosen
                      ? new Set()
                      : new Set(mine.map((list) => list.id)),
                  );
                }}
              >
                {allChosen ? t`Deselect all` : t`Select all`}
              </TextAction>
            </div>
          ) : (
            <div className="flex min-h-14 items-center gap-2 px-4">
              <p className="min-w-0 flex-1 text-muted-foreground">
                {show === "all"
                  ? plural(lists.length, { one: "# list", other: "# lists" })
                  : t`${{ shown: shown.length }} of ${{ total: lists.length }}`}
              </p>
              {filtered && <ListFilter show={show} onChange={setShow} />}
              {mine.length > 0 && (
                <Button
                  key="select"
                  variant="outline"
                  size="row"
                  onClick={() => {
                    start();
                  }}
                >
                  {t`Select`}
                </Button>
              )}
            </div>
          )}
          <ul className="flex min-w-0 flex-col divide-y divide-border">
            {shown.map((list) => (
              <ListRow
                key={list.id}
                list={list}
                archived={archived}
                orderNames={orderNames}
                selecting={selecting}
                checked={selected.has(list.id)}
                coarse={coarse}
                onLongPress={() => {
                  start(list.id);
                }}
                onToggle={() => {
                  toggle(list.id);
                }}
                onShare={() => {
                  openSharing(list);
                }}
              />
            ))}
          </ul>
          {shown.length === 0 && (
            <div className="flex flex-col items-center px-4 py-8">
              <p className="text-muted-foreground">{t`Nothing here`}</p>
              <TextAction
                onClick={() => {
                  // This button goes, and the filter stays.
                  document.querySelector<HTMLElement>("[data-filter]")?.focus();
                  setShow("all");
                }}
              >
                {t({ context: "the lists", message: "Show all" })}
              </TextAction>
            </div>
          )}
        </div>
      )}
      {selecting && (
        <SelectionActions
          actions={[
            {
              label: moving.label,
              icon: moving.Icon,
              shortcut: "archive",
              disabled: !online || chosen.length === 0,
              onClick: () => {
                moving.change.mutate(
                  chosen.map((list) => list.id),
                  { onSuccess: done },
                );
              },
            },
            ...(archived
              ? []
              : [
                  {
                    label: t`Order…`,
                    icon: ListOrdered,
                    shortcut: "order" as const,
                    disabled: !online || chosen.length === 0,
                    onClick: () => {
                      askOrder(chosen);
                    },
                  },
                ]),
            {
              label: t`Delete`,
              icon: Trash2,
              destructive: true,
              shortcut: "delete",
              disabled: !online || chosen.length === 0,
              onClick: () => {
                askDelete(chosen);
              },
            },
          ]}
        />
      )}
      {!desktop && !selecting && !archived && <NewListLink sticky />}
      <Suspense fallback={null}>
        {orderingUsed && (
          <CategoriesOrderDialog
            owners={ordered.map((list) => list.id)}
            pick={
              ordered.every(
                (list) => list.categoryOrderId === ordered[0]?.categoryOrderId,
              )
                ? (ordered[0]?.categoryOrderId ?? null)
                : undefined
            }
            open={ordering}
            onOpenChange={setOrdering}
            onApplied={done}
          />
        )}
        {askingUsed && (
          <DeleteListsDialog
            lists={confirming}
            open={asking}
            // Asked for a selection, its own rule holds (`done`).
            finalFocus={() => near.current.length === 0 || focusNear()}
            onOpenChange={setAsking}
            onDeleted={done}
          />
        )}
        {shared && (
          <ShareWindow
            key={shared.id}
            list={shown.find((list) => list.id === shared.id) ?? shared}
            open={sharing}
            finalFocus={() => {
              // Back to what opened it, unless the row or its mark is gone.
              const now = shown.find((list) => list.id === shared.id);
              if (now && (isShared(now) || !isShared(shared))) return true;
              focusNear()?.focus();
              return false;
            }}
            onLeft={() => {
              setSharing(false);
            }}
            onClose={() => {
              setSharing(false);
            }}
          />
        )}
        {leaving && (
          <LeaveDialog
            listId={leaving}
            finalFocus={focusNear}
            onClose={() => {
              setLeaving(undefined);
            }}
          />
        )}
      </Suspense>
    </>
  );
}
