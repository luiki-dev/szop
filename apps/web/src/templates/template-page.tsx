// Purpose: the page at /templates/:id, the editor of one template.
// Logic: the list's screen without what a template lacks: no checkboxes, no
// haul, no catalog button. It reuses the list's hooks and parts
// (lists/item-screen.tsx has the ones both screens share) through the
// owner key "template/<id>" (api/client.ts sends those calls to
// /api/templates). Under the name a line gives the saved order's name, if any.
// The ⋮ menu has Sort by category, Categories order (CAT-4.3, which also
// decides the cards' order), Currency (LST-8.2, the one the prices show in),
// Rename and Delete, which asks first.
// Exports: `TemplatePage`, which the routes load as a separate chunk.

import { useEffect, useRef, useState } from "react";
import { t } from "@lingui/core/macro";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate, useParams } from "react-router";
import {
  itemCards,
  orderCategories,
  templateSchema,
  withSavedOrder,
  type ListItem,
  defaultCurrency,
} from "@szop/shared";
import { LoadError } from "@/components/ui/load-error.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { ApiRequestError, templateOwner } from "../api/client.ts";
import { useCatalog } from "../catalog/use-catalog.ts";
import { iconsOf } from "../catalog/category-icon.ts";
import { AddBar } from "../lists/items/add-bar.tsx";
import { ItemWindow } from "../lists/items/item-window.tsx";
import { ItemCardsSkeleton } from "../lists/items/item-cards-skeleton.tsx";
import { ItemCards } from "../lists/items/item-cards.tsx";
import { UndoRemove } from "../lists/items/undo-remove.tsx";
import { useKeyboardOpen } from "../lists/items/use-keyboard-open.ts";
import {
  BarBackdrop,
  BottomBlock,
  DeleteItem,
  OrderAndCurrencyItems,
  RenameItem,
  SortItem,
  useRemoved,
  useScreenTitle,
} from "../lists/item-screen.tsx";
import { ListHeader } from "../lists/list-screen.tsx";
import { EmptyList, TitleField } from "../lists/list-parts.tsx";
import { ScreenMenu } from "../lists/screen-menu.tsx";
import { CurrencyDialog } from "../lists/currency-dialog.tsx";
import { useSetCurrency, useSortByCategory } from "../lists/use-items.ts";
import { useList, useRenameList } from "../lists/use-lists.ts";
import { NotFound } from "../not-found/not-found.tsx";
import { CategoriesOrderDialog } from "../lists/categories-order-dialog.tsx";
import { DeleteTemplatesDialog } from "./delete-templates-dialog.tsx";

export function TemplatePage() {
  const back = { to: "/templates", label: t`Back to templates` };
  // Stryker disable next-line StringLiteral: the route always supplies :id; the default only satisfies the type
  const { id = "" } = useParams();
  const valid = templateSchema.shape.id.safeParse(id).success;
  const owner = templateOwner(id);
  const query = useList(owner, valid);
  const catalog = useCatalog();
  const currency = query.data?.currency ?? defaultCurrency;
  const rename = useRenameList(owner);
  const sort = useSortByCategory(owner);
  const setCurrency = useSetCurrency(owner);
  const [pickingCurrency, setPickingCurrency] = useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [ordering, setOrdering] = useState(false);
  const deleted = useRef(false);
  const [deleting, setDeleting] = useState(false);
  const [barFocused, setBarFocused] = useState(false);
  const keyboardOpen = useKeyboardOpen();
  const [editing, setEditing] = useState<{
    item: ListItem;
    keyboard: boolean;
    opener: HTMLElement;
  } | null>(null);
  const { removed, onRemoved } = useRemoved();
  const name = query.data?.name;

  useScreenTitle(name);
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
                {t`order: ${{ name: order }}`}
              </p>
            )}
          </>
        }
        menu={
          <ScreenMenu>
            {(after) => (
              <>
                <SortItem
                  checked={query.data?.sortByCategory ?? true}
                  onChange={sort.mutate}
                />
                <OrderAndCurrencyItems
                  order={order}
                  currency={currency}
                  onOrder={after(() => {
                    setOrdering(true);
                  })}
                  onCurrency={after(() => {
                    setPickingCurrency(true);
                  })}
                />
                <RenameItem after={after} input={input} />
                <DeleteItem
                  onDelete={after(() => {
                    setDeleting(true);
                  })}
                />
              </>
            )}
          </ScreenMenu>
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
          icons={iconsOf(catalog.data.categories)}
          template
          onRemoved={onRemoved}
          onEdit={(item, keyboard, opener) => {
            setEditing({ item, keyboard, opener });
          }}
        />
      )}
      <BarBackdrop shown={barFocused && keyboardOpen} />
      <BottomBlock>
        <AddBar
          key={id}
          listId={owner}
          listName={name}
          catalog={query.data && catalog.data}
          list={{ catalog: null, currency }}
          items={query.data?.items}
          onFocusChange={setBarFocused}
        />
      </BottomBlock>
      {editing && catalog.data && (
        <ItemWindow
          key={editing.item.id}
          listId={owner}
          itemId={editing.item.id}
          items={query.data?.items ?? []}
          opener={editing.opener}
          ringOnClose={editing.keyboard}
          onClose={() => {
            setEditing(null);
          }}
          onRemoved={onRemoved}
          catalog={catalog.data}
          own={catalog.data}
          currency={currency}
        />
      )}
      {removed && (
        <UndoRemove key={removed.n} listId={owner} item={removed.item} />
      )}
      <CategoriesOrderDialog
        owners={[owner]}
        pick={query.data?.categoryOrderId ?? null}
        open={ordering}
        onOpenChange={setOrdering}
      />
      <CurrencyDialog
        title={t`Template currency`}
        name={name}
        value={currency}
        open={pickingCurrency}
        onSave={setCurrency.mutate}
        onClose={() => {
          setPickingCurrency(false);
        }}
      />
      <DeleteTemplatesDialog
        templates={[{ id, name }]}
        open={deleting}
        onOpenChange={setDeleting}
        onDeleted={() => {
          deleted.current = true;
          void navigate("/templates", { replace: true });
        }}
      />
    </>
  );
}
