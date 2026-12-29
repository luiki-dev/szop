// Purpose: the cards with the items still to buy: one per category, or a single
// one when the sorting is off.
// Logic: each card's name and count, and the unit's text for each item.
// An archived list's cards show every item, checked or not, as text.
// A template's cards (`template`) have no checkbox and no count: its items are
// never checked.
// Exports: `ItemCards` and `ArchivedItemCards`, for the list page; `ItemCards`
// also for the template editor.

import { plural, t } from "@lingui/core/macro";
import { Check } from "lucide-react";
import { Fragment } from "react";
import {
  itemCards,
  orderCategories,
  unitText,
  type CatalogCategory,
  type CatalogUnit,
  type ItemCard,
  type ListItem,
  type CurrencyCode,
} from "@szop/shared";
import { formatQuantity } from "../../i18n/format.ts";
import { ItemActions } from "./item-actions.tsx";
import { ItemCheckbox } from "./item-checkbox.tsx";
import { ItemLinks, ItemRow } from "./item-row.tsx";

// One card per category with unchecked items (ORD-2), or the one card of a
// list that is not sorted (ORD-5.5). The card's header names the category and
// counts what is left.
export function ItemCards({
  listId,
  cards,
  units,
  currency,
  template = false,
  onEdit,
  onRemoved,
}: {
  listId: string;
  cards: ItemCard[];
  units: readonly CatalogUnit[];
  currency: CurrencyCode;
  template?: boolean;
  onEdit: (item: ListItem, keyboard: boolean, opener: HTMLElement) => void;
  // None for a shopper, who removes nothing.
  onRemoved?: ((item: ListItem) => void) | undefined;
}) {
  const unitNames = new Map(units.map((unit) => [unit.id, unit.name]));
  return (
    <div className="mt-4 flex flex-col gap-3">
      {cards.map((card) => (
        <section
          key={card.kind === "category" ? card.category.id : card.kind}
          data-rows
          className="rounded-surface bg-card text-card-foreground"
        >
          <header className="flex items-baseline justify-between gap-2 px-4 pt-3 pb-1 text-sm">
            {card.kind === "category" && (
              <h2 className="font-bold">{card.category.name}</h2>
            )}
            {card.kind === "uncategorized" && (
              <h2 className="font-bold italic">{t`No category`}</h2>
            )}
            {card.kind === "all" && <span />}
            {!template && (
              <span className="text-muted-foreground">
                {plural(card.items.length, { one: "# left", other: "# left" })}
              </span>
            )}
          </header>
          <ul>
            {card.items.map((item) => (
              <Fragment key={item.id}>
                <ItemActions
                  listId={listId}
                  item={item}
                  template={template}
                  onRemoved={onRemoved}
                />
                <ItemRow
                  item={item}
                  unitName={unitText(item, unitNames) || null}
                  currency={currency}
                  onEdit={(keyboard, opener) => {
                    onEdit(item, keyboard, opener);
                  }}
                  checkbox={
                    template ? undefined : (
                      <ItemCheckbox listId={listId} item={item} />
                    )
                  }
                />
              </Fragment>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

// An archived list (LST-3.3): the cards as they stood, each item a line of
// text. A checked item has a check mark; the others keep its place empty, so
// every name starts at the same spot. A tap does nothing.
export function ArchivedItemCards({
  items,
  categories,
  units,
  sortByCategory,
}: {
  items: ListItem[];
  categories: CatalogCategory[];
  units: readonly CatalogUnit[];
  sortByCategory: boolean;
}) {
  const unitNames = new Map(units.map((unit) => [unit.id, unit.name]));
  const checked = new Set(
    items.filter((item) => item.checkedAt !== null).map((item) => item.id),
  );
  const cards = itemCards(
    items.map((item) => ({ ...item, checkedAt: null })),
    orderCategories(categories),
    sortByCategory,
  );
  return (
    <div className="mt-4 flex flex-col gap-3">
      {cards.map((card) => (
        <section
          key={card.kind === "category" ? card.category.id : card.kind}
          className="rounded-surface bg-card px-1 text-card-foreground"
        >
          {card.kind !== "all" && (
            <h2 className="px-3 pt-3 pb-1 text-sm font-bold">
              {card.kind === "category" ? card.category.name : t`No category`}
            </h2>
          )}
          <ul>
            {card.items.map((item) => {
              const quantity =
                item.quantity === null
                  ? null
                  : [formatQuantity(item.quantity), unitText(item, unitNames)]
                      .filter(Boolean)
                      .join(" ");
              return (
                <li
                  key={item.id}
                  className="flex min-h-14 items-center gap-2 border-t border-border first:border-t-0"
                >
                  <span className="flex size-12 shrink-0 items-center justify-center">
                    {checked.has(item.id) && (
                      <>
                        <Check
                          aria-hidden="true"
                          className="size-5 text-primary"
                        />
                        <span className="sr-only">{t`Checked`}</span>
                      </>
                    )}
                  </span>
                  <span className="min-w-0 flex-1 py-2">
                    <span className="block font-semibold break-words">
                      {item.name}
                    </span>
                    {item.note && (
                      <span className="line-clamp-1 text-sm text-muted-foreground">
                        {item.note}
                      </span>
                    )}
                  </span>
                  {quantity && (
                    <span className="shrink-0 pr-3 text-sm text-muted-foreground">
                      {quantity}
                    </span>
                  )}
                  <ItemLinks note={item.note} />
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
