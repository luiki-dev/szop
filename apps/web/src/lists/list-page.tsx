// Purpose: the page at /lists/:id, the screen of one list.
// Logic: puts the parts together (the title, the menu, the item cards, the add
// bar, the haul, the edit sheet, the Undo toast) and holds their shared state.
// It renames and deletes the list, switches the sorting
// and the quantity question, shows a missing list or a failed load, dims the
// screen while a phone's keyboard is open, and after a create focuses the add
// field once and forgets the mark for it (created-list.ts).
// An archived list (LST-3.3) is read-only: a bar says so and offers Unarchive,
// its items are text, and its menu has Duplicate, Save as template, Unarchive
// and Delete. Duplicate opens New list with this list as the source; Save as
// template opens its dialog. Under the name a line gives "from: …" (kept after
// the template is deleted) and "order: …" (TPL-3.4). The list's saved
// order, when it has one, decides the cards' order, and its menu's Categories
// order opens the dialog that picks it (CAT-4.3).
// Offline, the menu's items that send are disabled.
// Exports: `ListPage`, which the routes load as a separate chunk, and
// `useToastOffset`, which the template editor shares.

import {
  Archive,
  ArchiveRestore,
  Copy,
  FilePlus,
  ListOrdered,
  MoreVertical,
  Pencil,
  Trash2,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { t } from "@lingui/core/macro";
import type { ListItem } from "@szop/shared";
import { useQueryClient } from "@tanstack/react-query";
import {
  itemCards,
  listSchema,
  orderCategories,
  withSavedOrder,
} from "@szop/shared";
import { useNavigate, useParams } from "react-router";
import { Button } from "@/components/ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import { storeAskQuantity, useAskQuantity } from "../shell/ask-quantity.ts";
import { forgetCreated, isCreated } from "./created-list.ts";
import { useCatalog } from "../catalog/use-catalog.ts";
import { useCurrency } from "../catalog/use-currency.ts";
import { ApiRequestError } from "../api/client.ts";
import { NotFound } from "../not-found/not-found.tsx";
import { DeleteListsDialog } from "./delete-lists-dialog.tsx";
import { CategoriesOrderDialog } from "./categories-order-dialog.tsx";
import { SaveTemplateDialog } from "./save-template-dialog.tsx";
import { AddBar } from "./items/add-bar.tsx";
import { Haul } from "./items/haul.tsx";
import { EditItem } from "./items/edit-item.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { LoadError } from "@/components/ui/load-error.tsx";
import { ArchivedItemCards, ItemCards } from "./items/item-cards.tsx";
import { ItemCardsSkeleton } from "./items/item-cards-skeleton.tsx";
import { UndoRemove } from "./items/undo-remove.tsx";
import { EmptyList, ListHeader, TitleField } from "./list-screen.tsx";
import { useKeyboardOpen } from "./items/use-keyboard-open.ts";
import { useSortByCategory } from "./use-items.ts";
import { useOnline } from "../shell/use-online.ts";
import { formatDate } from "../i18n/format.ts";
import {
  useArchiveLists,
  useList,
  useRenameList,
  useUnarchiveLists,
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
  const catalog = useCatalog();
  const currency = useCurrency();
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
  const askQuantity = useAskQuantity();
  const navigate = useNavigate();
  // Set by the mount effect below: a read during render could run before the
  // page this one replaces has forgotten its mark.
  const focusDue = useRef(false);
  const [deleting, setDeleting] = useState(false);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const queryClient = useQueryClient();
  const deleted = useRef(false);
  const askDelete = useRef(false);
  const askTemplate = useRef(false);
  const askOrder = useRef(false);
  // Set when a dialog opens from the menu: the menu's focus return, which
  // comes after, must not take the focus from the dialog's field.
  const handedOver = useRef(false);
  const [ordering, setOrdering] = useState(false);
  const bottomBlock = useToastOffset();
  const [barFocused, setBarFocused] = useState(false);
  const keyboardOpen = useKeyboardOpen();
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

  // A deleted list leaves the cache once this screen no longer observes it:
  // removed earlier, it would be refetched (a 404) before the navigation lands.
  useEffect(
    () => () => {
      if (deleted.current) {
        // Stryker disable next-line BooleanLiteral: no query key extends ["lists", id], so exact and prefix match the same entry
        queryClient.removeQueries({ queryKey: ["lists", id], exact: true });
      }
    },
    // Stryker disable next-line ArrayDeclaration: both dependencies are stable for the life of the screen
    [queryClient, id],
  );
  const input = useRef<HTMLInputElement>(null);
  const renaming = useRef(false);
  const name = query.data?.name;
  const archivedAt = query.data?.archivedAt ?? null;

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

  const missing =
    !valid ||
    (query.error instanceof ApiRequestError && query.error.status === 404);
  if (missing) {
    return (
      <>
        <h1 className="sr-only">{t`List`}</h1>
        <ListHeader field={null} />
        <div className="mt-4">
          <NotFound message={t`This list doesn't exist or was deleted.`} />
        </div>
      </>
    );
  }
  // A failed refetch keeps the screen: the card is for a list never loaded.
  if (query.isLoadingError || (catalog.isError && !catalog.data)) {
    return (
      <>
        <ListHeader field={null} />
        <div className="mt-4">
          <LoadError
            title={t`The list could not be loaded.`}
            // Stryker disable next-line OptionalChaining: one of the two errors is set whenever this card shows
            // Stryker disable next-line StringLiteral: one of the two errors is set whenever this card shows
            message={(query.error ?? catalog.error)?.message ?? ""}
            onRetry={() => {
              void query.refetch();
              void catalog.refetch();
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
    catalog.data?.categories ?? [],
    query.data?.categoryOrder?.positions ?? null,
  );
  const cards =
    query.data && catalog.data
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
          archivedAt !== null ? (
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
        menu={
          // The dialog opens once the menu has closed; the menu's focus return
          // comes after that and is skipped (`handedOver`), or it would take the
          // focus from the dialog's field or Cancel.
          <DropdownMenu
            onOpenChangeComplete={(open) => {
              if (open) return;
              handedOver.current =
                askTemplate.current || askOrder.current || askDelete.current;
              if (askTemplate.current) {
                askTemplate.current = false;
                setSavingTemplate(true);
              }
              if (askOrder.current) {
                askOrder.current = false;
                setOrdering(true);
              }
              if (askDelete.current) setDeleting(true);
            }}
          >
            <DropdownMenuTrigger
              ref={menuTrigger}
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t`List actions`}
                  className="shrink-0"
                />
              }
            >
              <MoreVertical aria-hidden="true" />
            </DropdownMenuTrigger>
            {/* After Rename, focus goes to the title; otherwise back to ⋮. */}
            <DropdownMenuContent
              finalFocus={() => {
                if (handedOver.current) {
                  handedOver.current = false;
                  return false;
                }
                if (!renaming.current) return true;
                renaming.current = false;
                // Stryker disable next-line OptionalChaining: the ref is set while the field is mounted
                input.current?.select();
                return input.current;
              }}
            >
              {archivedAt !== null ? (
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
                    onClick={() => {
                      askTemplate.current = true;
                    }}
                  >
                    <FilePlus aria-hidden="true" />
                    {t`Save as template`}
                  </DropdownMenuItem>
                  <DropdownMenuItem disabled={!online} onClick={unarchiveHere}>
                    <ArchiveRestore aria-hidden="true" />
                    {t`Unarchive`}
                  </DropdownMenuItem>
                </>
              ) : (
                <>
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
                  <DropdownMenuCheckboxItem
                    checked={askQuantity}
                    onCheckedChange={(checked) => {
                      storeAskQuantity(checked);
                    }}
                  >
                    {t`Ask for quantity`}
                  </DropdownMenuCheckboxItem>
                  <DropdownMenuItem
                    disabled={!online}
                    onClick={() => {
                      askOrder.current = true;
                    }}
                  >
                    <ListOrdered aria-hidden="true" />
                    <span className="flex flex-col">
                      {t`Categories order`}
                      <small className="font-normal text-muted-foreground">
                        {query.data?.categoryOrder?.name ?? t`Current order`}
                      </small>
                    </span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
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
                    onClick={() => {
                      askTemplate.current = true;
                    }}
                  >
                    <FilePlus aria-hidden="true" />
                    {t`Save as template`}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={!online}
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
                  <DropdownMenuItem
                    disabled={!online}
                    onClick={() => {
                      renaming.current = true;
                    }}
                  >
                    <Pencil aria-hidden="true" />
                    {t`Rename`}
                  </DropdownMenuItem>
                </>
              )}
              <DropdownMenuItem
                disabled={!online}
                className="text-destructive data-highlighted:text-destructive"
                onClick={() => {
                  askDelete.current = true;
                }}
              >
                <Trash2 aria-hidden="true" />
                {t`Delete`}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        }
      />
      {archivedAt !== null && (
        <div className="mt-4 flex min-h-14 items-center gap-3 rounded-surface bg-card px-4 text-card-foreground">
          <Archive aria-hidden="true" className="size-5 shrink-0" />
          <span className="min-w-0 flex-1 font-semibold">
            {t`Archived ${{ date: formatDate(archivedAt) }} · read-only`}
          </span>
          <Button
            variant="outline"
            size="row"
            disabled={!online}
            onClick={unarchiveHere}
          >
            {t`Unarchive`}
          </Button>
        </div>
      )}
      {!query.data || !catalog.data ? (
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
            units={catalog.data.units}
            sortByCategory={query.data.sortByCategory}
          />
        )
      ) : query.data.items.length === 0 ? (
        <EmptyList />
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
            units={catalog.data.units}
            currency={currency}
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
      {archivedAt === null && (
        <div
          ref={bottomBlock}
          data-bottom-block
          className="sticky bottom-0 z-raised -mx-4 mt-auto -mb-6 md:-mx-6"
        >
          <AddBar
            key={id}
            listId={id}
            listName={name}
            catalog={catalog.data}
            items={query.data?.items}
            onFocusChange={setBarFocused}
          />
          {query.data && catalog.data && (
            <Haul
              listId={id}
              items={query.data.items}
              catalog={catalog.data}
              currency={currency}
              folded={barFocused && keyboardOpen}
              onRemoved={onRemoved}
            />
          )}
        </div>
      )}
      {editing && catalog.data && (
        <EditItem
          key={editing.item.id}
          listId={id}
          item={editing.item}
          opener={editing.opener}
          ringOnClose={editing.keyboard}
          open
          onOpenChange={(open) => {
            // Stryker disable next-line ConditionalExpression: the sheet only ever asks to close, so `true` behaves as `!open`
            if (!open) setEditing(null);
          }}
          onRemoved={onRemoved}
          units={catalog.data.units}
          catalog={catalog.data}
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
      <DeleteListsDialog
        lists={[{ id, name }]}
        open={deleting}
        onOpenChange={(open) => {
          setDeleting(open);
          // Stryker disable next-line ConditionalExpression: the dialog never calls onOpenChange(true), so `true` behaves as `!open`
          if (!open) askDelete.current = false;
        }}
        onDeleted={() => {
          deleted.current = true;
          // Stryker disable next-line BooleanLiteral: the lists page reads only whether the `deleted` key is there
          void navigate("/", { replace: true, state: { deleted: true } });
        }}
      />
    </>
  );
}
