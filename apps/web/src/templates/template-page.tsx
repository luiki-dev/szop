// Purpose: the page at /templates/:id, the editor of one template.
// Logic: the list's screen without what a template lacks: no checkboxes, no
// haul, no catalog button. It reuses the list's hooks and parts through the
// owner key "template/<id>" (api/client.ts sends those calls to
// /api/templates). Under the name a line gives the saved order's name, if any.
// The ⋮ menu has Sort by category, Categories order (CAT-4.3, which also
// decides the cards' order), Rename and Delete, which asks first.
// Exports: `TemplatePage`, which the routes load as a separate chunk.

import { ListOrdered, MoreVertical, Pencil, Trash2 } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { t } from "@lingui/core/macro";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate, useParams } from "react-router";
import {
  itemCards,
  orderCategories,
  templateSchema,
  withSavedOrder,
  type ListItem,
} from "@szop/shared";
import { Button } from "@/components/ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import { LoadError } from "@/components/ui/load-error.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { ApiRequestError, templateOwner } from "../api/client.ts";
import { useCatalog } from "../catalog/use-catalog.ts";
import { useCurrency } from "../catalog/use-currency.ts";
import { AddBar } from "../lists/items/add-bar.tsx";
import { EditItem } from "../lists/items/edit-item.tsx";
import { ItemCardsSkeleton } from "../lists/items/item-cards-skeleton.tsx";
import { ItemCards } from "../lists/items/item-cards.tsx";
import { useKeyboardOpen } from "../lists/items/use-keyboard-open.ts";
import { EmptyList, ListHeader, TitleField } from "../lists/list-screen.tsx";
import { useToastOffset } from "../lists/list-page.tsx";
import { useSortByCategory } from "../lists/use-items.ts";
import { useList, useRenameList } from "../lists/use-lists.ts";
import { NotFound } from "../not-found/not-found.tsx";
import { CategoriesOrderDialog } from "../lists/categories-order-dialog.tsx";
import { DeleteTemplatesDialog } from "./delete-templates-dialog.tsx";
import { useOnline } from "../shell/use-online.ts";

export function TemplatePage() {
  const back = { to: "/templates", label: t`Back to templates` };
  const online = useOnline();
  // Stryker disable next-line StringLiteral: the route always supplies :id; the default only satisfies the type
  const { id = "" } = useParams();
  const valid = templateSchema.shape.id.safeParse(id).success;
  const owner = templateOwner(id);
  const query = useList(owner, valid);
  const catalog = useCatalog();
  const currency = useCurrency();
  const rename = useRenameList(owner);
  const sort = useSortByCategory(owner);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const renaming = useRef(false);
  const askDelete = useRef(false);
  const askOrder = useRef(false);
  const [ordering, setOrdering] = useState(false);
  const deleted = useRef(false);
  const [deleting, setDeleting] = useState(false);
  const [barFocused, setBarFocused] = useState(false);
  const keyboardOpen = useKeyboardOpen();
  const bottomBlock = useToastOffset();
  const [editing, setEditing] = useState<{
    item: ListItem;
    keyboard: boolean;
    opener: HTMLElement;
  } | null>(null);
  const name = query.data?.name;

  // A layout effect, as in the shell: the title comes with the page.
  useLayoutEffect(() => {
    document.title = name ? `${name} · Szop` : "Szop";
  }, [name]);
  // A deleted template leaves the cache once this screen no longer observes it:
  // removed earlier, it would be refetched (a 404) before the navigation lands.
  useEffect(
    () => () => {
      if (deleted.current)
        queryClient.removeQueries({ queryKey: ["lists", owner], exact: true });
    },
    [queryClient, owner],
  );

  if (
    !valid ||
    (query.error instanceof ApiRequestError && query.error.status === 404)
  ) {
    return (
      <>
        <h1 className="sr-only">{t`Template`}</h1>
        <ListHeader field={null} back={back} />
        <div className="mt-4">
          <NotFound message={t`This template doesn't exist or was deleted.`} />
        </div>
      </>
    );
  }
  if (query.isLoadingError || (catalog.isError && !catalog.data)) {
    return (
      <>
        <ListHeader field={null} back={back} />
        <div className="mt-4">
          <LoadError
            title={t`The template could not be loaded.`}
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
        <h1 className="sr-only">{t`Template`}</h1>
        <ListHeader field={null} back={back} />
        <Skeleton loading>
          <ItemCardsSkeleton />
        </Skeleton>
      </>
    );
  }

  const cards =
    query.data && catalog.data
      ? itemCards(
          query.data.items,
          orderCategories(
            withSavedOrder(
              catalog.data.categories,
              query.data.categoryOrder?.positions ?? null,
            ),
          ),
          query.data.sortByCategory,
        )
      : [];
  const order = query.data?.categoryOrder?.name;

  return (
    <>
      <h1 className="sr-only">{name}</h1>
      <ListHeader
        back={back}
        field={
          <>
            <TitleField
              key={rename.submittedAt}
              initial={name}
              label={t`Template name`}
              saveOnBlur
              inputRef={input}
              onSave={(next) => {
                rename.mutate(next);
              }}
              onCancel={() => {
                input.current?.blur();
              }}
            />
            {order && (
              <p className="truncate px-2 text-sm text-muted-foreground">
                order: {order}
              </p>
            )}
          </>
        }
        menu={
          // The dialog opens once the menu has closed and given the focus back.
          <DropdownMenu
            onOpenChangeComplete={(open) => {
              if (open) return;
              if (askOrder.current) {
                askOrder.current = false;
                setOrdering(true);
              }
              if (askDelete.current) setDeleting(true);
            }}
          >
            <DropdownMenuTrigger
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
            <DropdownMenuContent
              finalFocus={() => {
                if (!renaming.current) return true;
                renaming.current = false;
                input.current?.select();
                return input.current;
              }}
            >
              <DropdownMenuCheckboxItem
                disabled={!online}
                checked={query.data?.sortByCategory ?? true}
                onCheckedChange={(checked) => {
                  sort.mutate(checked);
                }}
              >
                {t`Sort by category`}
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
                    {order ?? t`Current order`}
                  </small>
                </span>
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
      {!query.data || !catalog.data ? (
        <Skeleton loading>
          <ItemCardsSkeleton />
        </Skeleton>
      ) : query.data.items.length === 0 ? (
        <EmptyList text={t`Nothing on this template yet`} />
      ) : (
        <ItemCards
          listId={owner}
          cards={cards}
          units={catalog.data.units}
          currency={currency}
          template
          onEdit={(item, keyboard, opener) => {
            setEditing({ item, keyboard, opener });
          }}
        />
      )}
      <div
        aria-hidden="true"
        className={`fixed inset-0 z-page bg-backdrop motion-safe:transition-opacity motion-safe:duration-150 ${
          barFocused && keyboardOpen ? "" : "pointer-events-none opacity-0"
        }`}
      />
      <div
        ref={bottomBlock}
        data-bottom-block
        className="sticky bottom-0 z-raised -mx-4 mt-auto -mb-6 md:-mx-6"
      >
        <AddBar
          key={id}
          listId={owner}
          listName={name}
          catalog={catalog.data}
          items={query.data?.items}
          onFocusChange={setBarFocused}
        />
      </div>
      {editing && catalog.data && (
        <EditItem
          key={editing.item.id}
          listId={owner}
          item={editing.item}
          opener={editing.opener}
          ringOnClose={editing.keyboard}
          open
          onOpenChange={(open) => {
            if (!open) setEditing(null);
          }}
          onRemoved={() => undefined}
          units={catalog.data.units}
          catalog={catalog.data}
          currency={currency}
        />
      )}
      <CategoriesOrderDialog
        owners={[owner]}
        pick={query.data?.categoryOrderId ?? null}
        open={ordering}
        onOpenChange={setOrdering}
      />
      <DeleteTemplatesDialog
        templates={[{ id, name }]}
        open={deleting}
        onOpenChange={(open) => {
          setDeleting(open);
          if (!open) askDelete.current = false;
        }}
        onDeleted={() => {
          deleted.current = true;
          void navigate("/templates", { replace: true });
        }}
      />
    </>
  );
}
