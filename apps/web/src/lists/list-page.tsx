// Purpose: the page at /lists/:id, the screen of one list.
// Logic: puts the parts together (the title, the menu, the item cards, the add
// bar, the haul, the edit sheet, the Undo toast) and holds their shared state.
// The list's note stands under the name (LST-7.1), written in a window opened
// by its pencil or the menu's List note; an archived list only shows it.
// The menu's Share or Who has access (S) opens the sharing window, and leaving
// the list goes to Lists as deleting does.
// What it offers follows my level and whether the list is archived: a control
// somebody may not use is not drawn (SHR-4.1 to SHR-4.5). A list shared with me
// shows the owner's categories and units.
// A list that answers 404 shows the "no access" page over everything (SHR-3.2),
// and Lists is asked again.
// It renames and deletes the list, switches the sorting
// and the quantity question, shows a failed load, dims the
// screen while a phone's keyboard is open, and after a create focuses the add
// field once and forgets the mark for it (created-list.ts). An item that another
// person's change takes away leaves the focus to its neighbour (row-focus.ts).
// An archived list (LST-3.3) is read-only: a bar says so and offers Unarchive,
// its items are text, and its menu has Duplicate, Save as template, Unarchive
// and Delete. Duplicate opens New list with this list as the source; Save as
// template opens its dialog. Under the name a line gives "from: …" (kept after
// the template is deleted) and "order: …" (TPL-3.4). The list's saved
// order, when it has one, decides the cards' order, and its menu's Categories
// order opens the dialog that picks it (CAT-4.3). Prices show in the list's own
// currency, which the menu's Currency changes (LST-8.2).
// Offline, the menu's items that send are disabled.
// Exports: `ListPage`, which the routes load as a separate chunk, and
// `useToastOffset`, which the template editor shares.

import {
  Archive,
  ArchiveRestore,
  Coins,
  Copy,
  FilePlus,
  ListOrdered,
  LogOut,
  Pencil,
  StickyNote,
  Trash2,
  UserPlus,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { t } from "@lingui/core/macro";
import type { ListItem, ListWithItems } from "@szop/shared";
import { useQueryClient } from "@tanstack/react-query";
import {
  defaultCurrency,
  itemCards,
  listSchema,
  orderCategories,
  withSavedOrder,
} from "@szop/shared";
import { useNavigate, useParams } from "react-router";
import { Button } from "@/components/ui/button.tsx";
import {
  DropdownMenuCheckboxItem,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu.tsx";
import { storeAskQuantity, useAskQuantity } from "../shell/ask-quantity.ts";
import { forgetCreated, isCreated } from "./created-list.ts";
import { useCatalog } from "../catalog/use-catalog.ts";
import { ApiRequestError } from "../api/client.ts";
import { NoAccess } from "./no-access.tsx";
import { ShareMark, isShared } from "./share-mark.tsx";
import { LeaveDialog } from "../sharing/people-step.tsx";
import { ItemWindow } from "./items/item-window.tsx";
import { DeleteListsDialog } from "./delete-lists-dialog.tsx";
import { CategoriesOrderDialog } from "./categories-order-dialog.tsx";
import { SaveTemplateDialog } from "./save-template-dialog.tsx";
import { AddBar } from "./items/add-bar.tsx";
import { Haul } from "./items/haul.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { LoadError } from "@/components/ui/load-error.tsx";
import { ArchivedItemCards, ItemCards } from "./items/item-cards.tsx";
import { ItemCardsSkeleton } from "./items/item-cards-skeleton.tsx";
import { UndoRemove } from "./items/undo-remove.tsx";
import { ListHeader } from "./list-screen.tsx";
import { EmptyList, TitleField } from "./list-parts.tsx";
import { ScreenMenu } from "./screen-menu.tsx";
import { useKeyboardOpen } from "./items/use-keyboard-open.ts";
import { useSetCurrency, useSortByCategory } from "./use-items.ts";
import { CurrencyDialog } from "./currency-dialog.tsx";
import { useOnline } from "../shell/use-online.ts";
import { ListNote } from "./list-note.tsx";
import { useRowFocus } from "./row-focus.ts";
import { ShareWindow } from "../sharing/share-window.tsx";
import { NoteDialog } from "./note-dialog.tsx";
import { formatDate } from "../i18n/format.ts";
import {
  useArchiveLists,
  useList,
  useRenameList,
  useUnarchiveLists,
  forgetLists,
} from "./use-lists.ts";

// /lists/:id: the list's screen. The shell leaves its header and the tab's
// title to this page.
// The bottom block's (add bar and haul) height goes to the toast region, so
// toasts sit just above it (#414).

export function useToastOffset() {
  return useCallback(
    (block: HTMLElement | null) => {
      if (!block || typeof ResizeObserver === "undefined") return;
      const root = document.documentElement.style;
      const observer = new ResizeObserver(() => {
        root.setProperty("--toast-offset", `${String(block.offsetHeight)}px`);
      });
      observer.observe(block);
      return () => {
        observer.disconnect();
        root.removeProperty("--toast-offset");
      };
    },
    // Stryker disable next-line ArrayDeclaration: the callback uses nothing from the render, so a constant item gives the same stable callback
    [],
  );
}

export function ListPage() {
  // Stryker disable next-line StringLiteral: the route always supplies :id; the default only satisfies the type
  const { id = "" } = useParams();
  // An address that is not a list ID never reaches the API.
  const valid = listSchema.shape.id.safeParse(id).success;
  const query = useList(id, valid);
  const list = query.data;
  const owner = list?.role === "owner";
  const shopper = list?.role === "shopper";
  // A list shared with me comes with its owner's categories and units, and
  // mine stand in only on my own list (SHR-5.1). A shopper adds nothing, so
  // this page has no use for mine.
  const own = useCatalog(list !== undefined && !shopper);
  const catalog = list?.catalog ? { ...list.catalog, products: [] } : own.data;
  const currency = query.data?.currency ?? defaultCurrency;
  const rename = useRenameList(id);
  const unarchive = useUnarchiveLists({ undo: false });
  const archive = useArchiveLists();
  const online = useOnline();
  const menuTrigger = useRef<HTMLButtonElement>(null);
  // The bar's button unmounts when the list is unarchived: the focus goes to ⋮.
  const unarchiveHere = () => {
    unarchive.mutate([id], {
      onSuccess: () => {
        menuTrigger.current?.focus();
      },
    });
  };
  const sort = useSortByCategory(id);
  const setCurrency = useSetCurrency(id);
  const [pickingCurrency, setPickingCurrency] = useState(false);
  const askQuantity = useAskQuantity();
  const navigate = useNavigate();
  // Set by the mount effect below: a read during render could run before the
  // page this one replaces has forgotten its mark.
  const focusDue = useRef(false);
  const [deleting, setDeleting] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [writingNote, setWritingNote] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const queryClient = useQueryClient();
  const deleted = useRef(false);
  const [left, setLeft] = useState(false);
  const [ordering, setOrdering] = useState(false);
  const bottomBlock = useToastOffset();
  const [barFocused, setBarFocused] = useState(false);
  const keyboardOpen = useKeyboardOpen();
  useRowFocus();
  const [editing, setEditing] = useState<{
    item: ListItem;
    keyboard: boolean;
    opener: HTMLElement;
  } | null>(null);
  // The latest removed item holds the Undo toast; the count renews it when the same item goes twice.
  const [removed, setRemoved] = useState<{ item: ListItem; n: number } | null>(
    null,
  );

  const onRemoved = (item: ListItem) => {
    // Stryker disable next-line ArithmeticOperator: the count only has to differ from the last, and counting down does
    setRemoved((last) => ({ item, n: (last?.n ?? 0) + 1 }));
  };

  // A list that is deleted, left or taken away leaves the cache once this
  // screen no longer observes it: removed earlier, it would be refetched (a
  // 404) before the navigation lands.
  const lost =
    !valid ||
    (!left &&
      query.error instanceof ApiRequestError &&
      query.error.status === 404);
  const lostNow = useRef(false);
  useEffect(() => {
    lostNow.current = lost;
    if (lost) void forgetLists(queryClient, [id]);
  }, [lost, queryClient, id]);
  useEffect(
    () => () => {
      if (deleted.current || lostNow.current) {
        // Stryker disable next-line BooleanLiteral: no query key extends ["lists", id], so exact and prefix match the same entry
        queryClient.removeQueries({ queryKey: ["lists", id], exact: true });
      }
    },
    // Stryker disable next-line ArrayDeclaration: both dependencies are stable for the life of the screen
    [queryClient, id],
  );
  // My own deleting and leaving go to Lists, and so never show "no access".
  const leaveForLists = () => {
    deleted.current = true;
    setLeft(true);
    // Stryker disable next-line BooleanLiteral: the lists page reads only whether the `deleted` key is there
    void navigate("/", { replace: true, state: { deleted: true } });
  };
  const input = useRef<HTMLInputElement>(null);
  const name = query.data?.name;
  const archivedAt = query.data?.archivedAt ?? null;
  // The removal's Undo goes with the right to change the list, for good.
  if (removed && (shopper || archivedAt !== null)) setRemoved(null);

  // A layout effect, as in the shell: the title comes with the page.
  useLayoutEffect(() => {
    document.title = name ? `${name} · Szop` : "Szop";
  }, [name]);

  // Layout effects, not passive ones: a leave's cleanup then runs in the same
  // commit, before a later visit reads the mark. Only ever sets the flag:
  // StrictMode runs the cleanup below and then this effect again, and the
  // second run must not lose the mark.
  useLayoutEffect(() => {
    if (isCreated(id)) focusDue.current = true;
  }, [id]);
  // The add bar is drawn once the name is in, so this runs after every render
  // and waits for it (LST-1.10).
  useEffect(() => {
    const field = document.querySelector<HTMLInputElement>("[data-add-bar]");
    if (!focusDue.current || !field) return;
    focusDue.current = false;
    field.focus();
    forgetCreated(id);
  });
  // A list left before its field took the focus is not focused on a later
  // visit.
  useLayoutEffect(
    () => () => {
      forgetCreated(id);
    },
    [id],
  );

  // Everything goes with it, the windows too.
  if (lost) {
    return (
      <>
        <h1 className="sr-only">{t`List`}</h1>
        <ListHeader field={null} />
        <div className="mt-4">
          <NoAccess />
        </div>
      </>
    );
  }
  // A failed refetch keeps the screen: the card is for a list never loaded.
  if (query.isLoadingError || (!catalog && own.isError)) {
    return (
      <>
        <ListHeader field={null} />
        <div className="mt-4">
          <LoadError
            title={t`The list could not be loaded.`}
            // Stryker disable next-line OptionalChaining: one of the two errors is set whenever this card shows
            // Stryker disable next-line StringLiteral: one of the two errors is set whenever this card shows
            message={(query.error ?? own.error)?.message ?? ""}
            onRetry={() => {
              void query.refetch();
              void own.refetch();
            }}
          />
        </div>
      </>
    );
  }
  if (name === undefined) {
    return (
      <>
        <h1 className="sr-only">{t`List`}</h1>
        <ListHeader field={null} />
        <Skeleton loading>
          <ItemCardsSkeleton />
        </Skeleton>
      </>
    );
  }

  // CAT-4.3: the list's saved order, when it has one, decides the cards' order.
  const categories = withSavedOrder(
    catalog?.categories ?? [],
    query.data?.categoryOrder?.positions ?? null,
  );
  const cards =
    query.data && catalog
      ? itemCards(
          query.data.items,
          orderCategories(categories),
          query.data.sortByCategory,
        )
      : // Stryker disable next-line ArrayDeclaration: the cards are drawn only once both answers are in
        [];

  // "from: …" stays after the template is deleted: the name is kept as text.
  const meta = [
    query.data?.templateName && t`from: ${{ name: query.data.templateName }}`,
    query.data?.categoryOrder &&
      t`order: ${{ name: query.data.categoryOrder.name }}`,
  ]
    .filter(Boolean)
    .join(" · ");

  // Only a list of mine that nobody can reach yet is there to be shared; an
  // archived one can only take access away.
  const unshared =
    owner &&
    list.members.length === 0 &&
    !list.openLinks &&
    archivedAt === null;
  // The owner's window asks the server, so offline it has nothing to show.
  const shareEntry = (after: (run: () => void) => () => void) => (
    <DropdownMenuItem
      disabled={!online && owner}
      shortcut="share"
      onClick={after(() => {
        setSharing(true);
      })}
    >
      <UserPlus aria-hidden="true" />
      {unshared ? t`Share` : t`Who has access`}
    </DropdownMenuItem>
  );

  return (
    <>
      <h1 className="sr-only">{name}</h1>
      <ListHeader
        back={
          archivedAt !== null
            ? { to: "/archive", label: t`Back to archive` }
            : undefined
        }
        field={
          archivedAt !== null || !owner ? (
            <div className="min-w-0 px-2 py-1">
              <p className="h-8 truncate text-xl font-extrabold">{name}</p>
              {meta && (
                <p className="truncate text-sm text-muted-foreground">{meta}</p>
              )}
            </div>
          ) : (
            <>
              <TitleField
                // A new field per rename: a failure that comes back before a
                // render would leave initial looking unchanged and the typed name
                // in place of the old one.
                key={rename.submittedAt}
                initial={name}
                saveOnBlur
                inputRef={input}
                onSave={(next) => {
                  rename.mutate(next);
                }}
                onCancel={() => {
                  // Stryker disable next-line OptionalChaining: the ref is set while the field is mounted
                  input.current?.blur();
                }}
              />
              {meta && (
                <p className="truncate px-2 text-sm text-muted-foreground">
                  {meta}
                </p>
              )}
            </>
          )
        }
        marked={list !== undefined && isShared(list)}
        menu={
          <>
            {list && isShared(list) && (
              <ShareMark
                list={list}
                onOpen={() => {
                  setSharing(true);
                }}
              />
            )}
            <ScreenMenu triggerRef={menuTrigger}>
              {(after) => (
                <>
                  {shareEntry(after)}
                  {archivedAt === null && (
                    <>
                      <DropdownMenuItem
                        disabled={!online}
                        shortcut="list-note"
                        onClick={after(() => {
                          setWritingNote(true);
                        })}
                      >
                        <StickyNote aria-hidden="true" />
                        {t`List note`}
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      {!shopper && (
                        <DropdownMenuCheckboxItem
                          disabled={!online}
                          // Stryker disable next-line BooleanLiteral: the screen is drawn only once the list is in, so the default is never read
                          checked={query.data?.sortByCategory ?? true}
                          onCheckedChange={(checked) => {
                            sort.mutate(checked);
                          }}
                        >
                          {t`Sort by category`}
                        </DropdownMenuCheckboxItem>
                      )}
                      <DropdownMenuCheckboxItem
                        checked={askQuantity}
                        onCheckedChange={(checked) => {
                          storeAskQuantity(checked);
                        }}
                      >
                        {t`Ask for quantity`}
                      </DropdownMenuCheckboxItem>
                      {owner && (
                        <>
                          <DropdownMenuItem
                            disabled={!online}
                            shortcut="order"
                            onClick={after(() => {
                              setOrdering(true);
                            })}
                          >
                            <ListOrdered aria-hidden="true" />
                            <span className="flex flex-col">
                              {t`Categories order`}
                              <small className="font-normal text-muted-foreground">
                                {query.data?.categoryOrder?.name ??
                                  t`Current order`}
                              </small>
                            </span>
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            disabled={!online}
                            onClick={after(() => {
                              setPickingCurrency(true);
                            })}
                          >
                            <Coins aria-hidden="true" />
                            <span className="flex flex-col">
                              {t`Currency`}
                              <small className="font-normal text-muted-foreground">
                                {currency}
                              </small>
                            </span>
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                        </>
                      )}
                    </>
                  )}
                  {owner && (
                    <>
                      <DropdownMenuItem
                        disabled={!online}
                        onClick={() => {
                          void navigate(`/lists/new?from=${id}`);
                        }}
                      >
                        <Copy aria-hidden="true" />
                        {t`Duplicate`}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        disabled={!online}
                        onClick={after(() => {
                          setSavingTemplate(true);
                        })}
                      >
                        <FilePlus aria-hidden="true" />
                        {t`Save as template`}
                      </DropdownMenuItem>
                      {archivedAt === null ? (
                        <>
                          <DropdownMenuItem
                            disabled={!online}
                            shortcut="rename"
                            onClick={after(() => {
                              // Stryker disable next-line OptionalChaining: the ref is set while the field is mounted
                              input.current?.focus();
                              // Stryker disable next-line OptionalChaining: the ref is set while the field is mounted
                              input.current?.select();
                            })}
                          >
                            <Pencil aria-hidden="true" />
                            {t`Rename`}
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            disabled={!online}
                            shortcut="archive"
                            onClick={() => {
                              archive.mutate([id], {
                                onSuccess: () => {
                                  void navigate("/");
                                },
                              });
                            }}
                          >
                            <Archive aria-hidden="true" />
                            {t({ context: "the action", message: "Archive" })}
                          </DropdownMenuItem>
                        </>
                      ) : (
                        <DropdownMenuItem
                          disabled={!online}
                          shortcut="archive"
                          onClick={unarchiveHere}
                        >
                          <ArchiveRestore aria-hidden="true" />
                          {t`Unarchive`}
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuItem
                        disabled={!online}
                        className="text-destructive data-highlighted:text-destructive"
                        shortcut="delete"
                        onClick={after(() => {
                          setDeleting(true);
                        })}
                      >
                        <Trash2 aria-hidden="true" />
                        {t`Delete`}
                      </DropdownMenuItem>
                    </>
                  )}
                  {!owner && (
                    <DropdownMenuItem
                      disabled={!online}
                      onClick={after(() => {
                        setLeaving(true);
                      })}
                    >
                      <LogOut aria-hidden="true" />
                      {t`Leave list`}
                    </DropdownMenuItem>
                  )}
                </>
              )}
            </ScreenMenu>
          </>
        }
      />
      {query.data?.note && (
        <ListNote
          // Another list's note starts folded.
          key={id}
          note={query.data.note}
          onEdit={
            archivedAt === null
              ? () => {
                  setWritingNote(true);
                }
              : undefined
          }
        />
      )}
      {archivedAt !== null && (
        <div className="mt-4 flex min-h-14 items-center gap-3 rounded-surface bg-card px-4 text-card-foreground">
          <Archive aria-hidden="true" className="size-5 shrink-0" />
          <span className="min-w-0 flex-1 font-semibold">
            {t`Archived ${{ date: formatDate(archivedAt) }} · read-only`}
          </span>
          {owner && (
            <Button
              variant="outline"
              size="row"
              disabled={!online}
              data-shortcut="archive"
              onClick={unarchiveHere}
            >
              {t`Unarchive`}
            </Button>
          )}
        </div>
      )}
      {!query.data || !catalog ? (
        <Skeleton loading>
          <ItemCardsSkeleton />
        </Skeleton>
      ) : archivedAt !== null ? (
        query.data.items.length === 0 ? (
          <p className="mt-16 text-center text-xl font-semibold text-muted-foreground">
            {t`Nothing on this list`}
          </p>
        ) : (
          <ArchivedItemCards
            items={query.data.items}
            categories={categories}
            units={catalog.units}
            sortByCategory={query.data.sortByCategory}
          />
        )
      ) : query.data.items.length === 0 ? (
        shopper ? (
          <p className="mt-16 text-center text-xl font-semibold text-muted-foreground">
            {t`Nothing on this list`}
          </p>
        ) : (
          <EmptyList />
        )
      ) : (
        <>
          {cards.length === 0 && (
            <p className="mt-16 text-center text-xl font-semibold text-muted-foreground">
              {t`Everything's in the cart`}
            </p>
          )}
          <ItemCards
            listId={id}
            cards={cards}
            units={catalog.units}
            currency={currency}
            onRemoved={shopper ? undefined : onRemoved}
            onEdit={(item, keyboard, opener) => {
              setEditing({ item, keyboard, opener });
            }}
          />
        </>
      )}
      {/* While the phone's keyboard is open for the add bar, the screen above
          the bar is dimmed: a tap there only blurs the field, which closes the
          keyboard, and a drag still scrolls the list (ITM-2.6). The add bar
          unfolds the haul after the click, so the click lands here too. */}
      <div
        aria-hidden="true"
        className={`fixed inset-0 z-page bg-backdrop motion-safe:transition-opacity motion-safe:duration-150 ${
          // Stryker disable next-line StringLiteral: the shown state has no class, so any other string only adds a name that jsdom applies no CSS to; the hidden one is tested
          barFocused && keyboardOpen ? "" : "pointer-events-none opacity-0"
        }`}
      />
      {/* The add bar and the haul under it stay at the bottom of the column. */}
      {archivedAt === null && !(shopper && query.data?.items.length === 0) && (
        <div
          ref={bottomBlock}
          data-bottom-block
          className="sticky bottom-0 z-raised -mx-4 mt-auto -mb-6 md:-mx-6"
        >
          {!shopper && (
            <AddBar
              key={id}
              listId={id}
              listName={name}
              // Until the list says whose it is, the field adds what is typed.
              catalog={list && own.data}
              list={{ catalog: list?.catalog ?? null, currency }}
              items={query.data?.items}
              onFocusChange={setBarFocused}
            />
          )}
          {query.data && catalog && (
            <Haul
              listId={id}
              items={query.data.items}
              catalog={catalog}
              own={own.data}
              currency={currency}
              people={query.data.people}
              folded={barFocused && keyboardOpen}
              onRemoved={shopper ? undefined : onRemoved}
            />
          )}
        </div>
      )}
      {editing && catalog && (
        <ItemWindow
          key={editing.item.id}
          listId={id}
          itemId={editing.item.id}
          items={query.data?.items ?? []}
          opener={editing.opener}
          ringOnClose={editing.keyboard}
          onClose={() => {
            setEditing(null);
          }}
          onRemoved={shopper ? undefined : onRemoved}
          catalog={catalog}
          own={own.data}
          currency={currency}
        />
      )}
      {removed && (
        <UndoRemove key={removed.n} listId={id} item={removed.item} />
      )}
      <SaveTemplateDialog
        listId={id}
        listName={name}
        itemCount={query.data?.itemCount ?? 0}
        open={savingTemplate}
        onOpenChange={setSavingTemplate}
      />
      <CategoriesOrderDialog
        owners={[id]}
        pick={query.data?.categoryOrderId ?? null}
        open={ordering}
        onOpenChange={setOrdering}
      />
      <CurrencyDialog
        title={t`List currency`}
        name={name}
        value={currency}
        open={pickingCurrency}
        onSave={setCurrency.mutate}
        onClose={() => {
          setPickingCurrency(false);
        }}
      />
      {list && (
        <ShareWindow
          list={list}
          open={sharing}
          finalFocus={() => true}
          onLeft={() => {
            setSharing(false);
            leaveForLists();
          }}
          onClose={() => {
            setSharing(false);
          }}
        />
      )}
      <NoteDialog
        listId={id}
        name={name}
        note={query.data?.note ?? null}
        open={writingNote}
        // The pencil leaves with an emptied note: ⋮ takes the focus then.
        finalFocus={() => {
          if (queryClient.getQueryData<ListWithItems>(["lists", id])?.note)
            return true;
          menuTrigger.current?.focus();
          return false;
        }}
        onClose={() => {
          setWritingNote(false);
        }}
      />
      <DeleteListsDialog
        lists={[{ id, name, members: list?.members ?? [] }]}
        open={deleting}
        onOpenChange={setDeleting}
        onDeleted={leaveForLists}
      />
      {leaving && (
        <LeaveDialog
          listId={id}
          finalFocus={() => menuTrigger.current}
          onLeft={leaveForLists}
          onClose={() => {
            setLeaving(false);
          }}
        />
      )}
    </>
  );
}
