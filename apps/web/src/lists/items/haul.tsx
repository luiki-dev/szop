// Purpose: the haul: the tray with the checked items, and the drawer that shows
// all of them.
// Logic: puts the newest first, measures how many chips fit, counts k of n,
// puts an item back or all of them (with an Undo that skips an item
// removed meanwhile), says the amounts, opens the
// drawer on a tap or a drag, opens an item's edit
// over the drawer on a tap on its row, and folds to one line while an item is
// being typed. Chips and rows have the category's icon in greyscale. Offline,
// nothing can be put back.
// On a list with others, a row of the drawer says who took the item (SHR-4.6).
// A shopper (no `onRemoved`) removes nothing and opens the item's note only.
// Exports: `Haul`, for the list page.

import { Undo2 } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { plural, t } from "@lingui/core/macro";
import {
  haulAmounts,
  haulItems,
  lineTotal,
  type Catalog,
  type CatalogResponse,
  type CurrencyCode,
  type ListItem,
  type ListWithItems,
  type Person,
  unitText,
  type CategoryIcon as IconName,
} from "@szop/shared";
import { CategoryIcon } from "@/components/ui/category-icon.tsx";
import { iconAt, iconsOf } from "../../catalog/category-icon.ts";
import { formatPrice, formatQuantity } from "../../i18n/format.ts";
import { Button } from "@/components/ui/button.tsx";
import { Sheet, SheetContent } from "@/components/ui/sheet.tsx";
import { ItemActions } from "./item-actions.tsx";
import { ItemWindow } from "./item-window.tsx";
import { nameOf } from "../../sharing/use-sharing.ts";
import { useCheckItems } from "./use-check-items.ts";
import { useUpdateItem } from "../use-items.ts";
import { useHandedness } from "../../shell/handedness.ts";
import { useOnline } from "../../shell/use-online.ts";
import { showFailed, toastManager } from "../../shell/toasts.tsx";
import { fitChips } from "./fit-chips.ts";

const GAP = 8;
const chipClass =
  // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
  "inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-haul-chip px-3 text-sm whitespace-nowrap";

// A chip or a ↶ button sends `checked: false`: the item returns to its card.
function usePutBack(listId: string, item: ListItem) {
  const update = useUpdateItem(listId, item.id);
  return () => {
    update.mutate({ checked: false });
  };
}

function ChipContent({
  item,
  icon,
  currency,
}: {
  icon: IconName;
  item: ListItem;
  currency: CurrencyCode;
}) {
  const total = lineTotal(item);
  return (
    <>
      <CategoryIcon icon={icon} size={20} muted />
      <span className="max-w-chip truncate font-bold">{item.name}</span>
      {total !== null && (
        <span className="text-xs text-haul-muted">
          {formatPrice(total, currency)}
        </span>
      )}
    </>
  );
}

// A chip enters with a short animation only when it is new: the ones already
// in the tray do not replay it when the tray unfolds.
function Chip({
  listId,
  item,
  icon,
  seen,
  currency,
}: {
  icon: IconName;
  listId: string;
  item: ListItem;
  currency: CurrencyCode;
  seen: ReadonlySet<string>;
}) {
  const online = useOnline();
  const putBack = usePutBack(listId, item);
  const [animate] = useState(() => !seen.has(item.id));
  return (
    <button
      type="button"
      aria-label={t`Put ${{ name: item.name }} back`}
      disabled={!online}
      onClick={putBack}
      // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
      className={`${chipClass} pressable-dark outline-none focus-visible:ring-3 focus-visible:ring-haul-accent disabled:opacity-50 ${animate ? "motion-safe:animate-chip-in" : ""}`}
    >
      <ChipContent item={item} icon={icon} currency={currency} />
    </button>
  );
}

function DrawerRow({
  listId,
  item,
  icon,
  unitName,
  takenBy,
  currency,
  onEdit,
  onRemoved,
}: {
  listId: string;
  item: ListItem;
  icon: IconName;
  unitName: string | null;
  // Who put it in the cart, when the list is shared.
  takenBy: string | undefined;
  currency: CurrencyCode;
  // keyboard: opened by Enter or Space, whose click has no pointer (detail 0).
  onEdit: (item: ListItem, keyboard: boolean, opener: HTMLElement) => void;
  onRemoved: ((item: ListItem) => void) | undefined;
}) {
  const online = useOnline();
  const putBack = usePutBack(listId, item);
  const left = useHandedness() === "left";
  const total = lineTotal(item);
  const undo = (
    <button
      type="button"
      aria-label={t`Put ${{ name: item.name }} back`}
      disabled={!online}
      onClick={putBack}
      className="flex size-12 shrink-0 items-center justify-center rounded-control border border-haul-muted outline-none focus-visible:ring-3 focus-visible:ring-haul-accent disabled:opacity-50"
    >
      <Undo2 aria-hidden="true" />
    </button>
  );
  const quantity =
    item.quantity === null
      ? null
      : [formatQuantity(item.quantity), unitName].filter(Boolean).join(" ");
  return (
    <li
      data-row={item.id}
      className="flex min-h-14 items-center gap-3 border-t border-haul-chip px-3"
    >
      <ItemActions listId={listId} item={item} onRemoved={onRemoved} />
      {left && undo}
      <button
        type="button"
        data-item-id={item.id}
        data-row-main
        onClick={(event) => {
          onEdit(item, event.detail === 0, event.currentTarget);
        }}
        // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
        className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-control pressable-dark py-2 text-left outline-none"
      >
        <CategoryIcon icon={icon} muted />
        <span className="min-w-0 flex-1 font-semibold break-words">
          {item.name}
          {takenBy && (
            <span className="block text-sm font-normal text-haul-muted">
              {takenBy}
            </span>
          )}
        </span>
        <span className="flex shrink-0 flex-col items-end text-sm">
          {quantity && <span className="text-haul-muted">{quantity}</span>}
          {total !== null && (
            <span className="font-bold">{formatPrice(total, currency)}</span>
          )}
        </span>
      </button>
      {!left && undo}
    </li>
  );
}

type Amounts = ReturnType<typeof haulAmounts>;

// The header line: "<in the haul> of <the total>", or the count when no item
// has a price. With items lacking a price, "of <the total>" drops to a second
// line and the count of those items stands at its left (mockup d3).
function Lead({
  title,
  count,
  amounts,
  currency,
}: {
  title?: string;
  count: string;
  amounts: Amounts;
  currency: CurrencyCode;
}) {
  const { total, inHaul, noPrice } = amounts;
  const ofTotal =
    total !== null && t`of ${{ total: formatPrice(total, currency) }}`;
  const muted = "text-xs font-normal text-haul-muted";
  const row = "flex items-baseline justify-between gap-2";
  return (
    <span className="block">
      <span className={row}>
        <span className="text-lg font-bold">{title}</span>
        {total === null ? (
          <span className="font-bold">{count}</span>
        ) : noPrice === 0 ? (
          <span className="font-bold">
            {formatPrice(inHaul, currency)}{" "}
            <span className={muted}>{ofTotal}</span>
          </span>
        ) : (
          <span className="font-bold">{formatPrice(inHaul, currency)}</span>
        )}
      </span>
      {total !== null && noPrice > 0 && (
        <span className={`${row} ${muted}`}>
          <span>
            {plural(noPrice, {
              one: "# item has no price",
              other: "# items have no price",
            })}
          </span>
          <span>{ofTotal}</span>
        </span>
      )}
    </span>
  );
}

// Under the bar: the items checked and the money still to go.
function Beneath({
  count,
  amounts,
  currency,
}: {
  count: string;
  amounts: Amounts;
  currency: CurrencyCode;
}) {
  if (amounts.total === null) return null;
  return (
    <p className="mt-1 flex items-baseline justify-between gap-2 text-sm">
      <span>{count}</span>
      <span>{t`${{ money: formatPrice(amounts.toGo, currency) }} to go`}</span>
    </p>
  );
}

function Progress({ k, n }: { k: number; n: number }) {
  return (
    <div
      role="progressbar"
      aria-label={t`Cart`}
      aria-valuemin={0}
      aria-valuenow={k}
      aria-valuemax={n}
      className="h-2 overflow-hidden rounded-full bg-haul-chip"
    >
      <div
        className="h-full bg-haul-accent"
        style={{ width: `${String(n ? (k / n) * 100 : 0)}%` }}
      />
    </div>
  );
}

// The haul (ORD-1): the checked items, newest first, as a tray under the add
// bar. Hidden while the list has no items and the drawer is closed. The drawer
// opens by a tap on the header or "+N more", or by dragging the handle up.
export function Haul({
  listId,
  items,
  catalog,
  own,
  currency,
  people = [],
  folded,
  onRemoved,
}: {
  listId: string;
  items: ListItem[];
  catalog: Catalog;
  // Mine, for the item's window.
  own: CatalogResponse | undefined;
  currency: CurrencyCode;
  // Those on the list, when it is one.
  people?: Person[];
  folded: boolean;
  onRemoved?: ((item: ListItem) => void) | undefined;
}) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<{
    item: ListItem;
    keyboard: boolean;
    opener: HTMLElement;
  } | null>(null);
  const rows = useRef<HTMLUListElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const measure = useRef<HTMLDivElement>(null);
  // How many chips fit; null until measured (then all are shown).
  const [fit, setFit] = useState<number | null>(null);
  const queryClient = useQueryClient();
  const haul = haulItems(items);
  const [seen] = useState(() => new Set(haul.map((item) => item.id)));
  useEffect(() => {
    haul.forEach((item) => seen.add(item.id));
  });
  const amounts = haulAmounts(items);
  const online = useOnline();
  const check = useCheckItems(listId);
  const n = items.length;
  const k = haul.length;
  const names = haul
    .map((item) => `${item.name}|${String(lineTotal(item))}`)
    .join();

  useLayoutEffect(() => {
    const rowEl = row.current;
    const measureEl = measure.current;
    if (!rowEl || !measureEl) return;
    const update = () => {
      const sizes = Array.from(measureEl.children, (c) =>
        c instanceof HTMLElement ? c.offsetWidth : 0,
      );
      const more = sizes.pop() ?? 0;
      // No layout (a hidden row, jsdom): show every chip.
      setFit(
        rowEl.clientWidth === 0
          ? null
          : fitChips(sizes, rowEl.clientWidth, more, GAP),
      );
    };
    update();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(update);
    observer.observe(rowEl);
    return () => {
      observer.disconnect();
    };
  }, [names, currency, folded]);

  // Both can be undone, so they act at once and are silent while in flight;
  // only a failure speaks (visual-design.md, the save-state rule).
  const send = (
    body: { id: string; checkedAt: string | null }[],
    failure: string,
    onFailure?: () => void,
  ) => {
    check.mutateAsync({ items: body }).catch((error: unknown) => {
      onFailure?.();
      showFailed(failure, error);
    });
  };
  // The offer holds the times of this moment, so an item checked meanwhile
  // is not touched by the Undo.
  const putAllBack = () => {
    const former = haul.map(({ id, checkedAt }) => ({ id, checkedAt }));
    setOpen(false);
    setEditing(null);
    const toast = toastManager.add({
      description: plural(k, {
        one: "# item put back",
        other: "# items put back",
      }),
      actionProps: {
        children: t`Undo`,
        onClick: () => {
          // An item removed meanwhile would fail the whole batch with 404.
          const present = new Set(
            queryClient
              .getQueryData<ListWithItems>(["lists", listId])
              ?.items.map((item) => item.id),
          );
          const kept = former.filter(({ id }) => present.has(id));
          if (kept.length > 0) send(kept, t`Undo wasn't saved.`);
          toastManager.close(toast);
        },
      },
    });
    send(
      former.map(({ id }) => ({ id, checkedAt: null })),
      t`Put all back wasn't saved.`,
      () => {
        toastManager.close(toast);
      },
    );
  };

  // An open drawer stays while its last item is removed, with the edit that
  // is closing inside it (it gives the focus back).
  if (n === 0 && !open) return null;

  const unitNames = new Map(catalog.units.map((unit) => [unit.id, unit.name]));
  const icons = iconsOf(catalog.categories);
  const iconOf = (item: ListItem) => iconAt(icons, item.categoryId).icon;
  const shown = fit === null ? k : fit;
  // Nobody to tell apart on a list only its owner is on; a person who left is
  // not in `people`.
  const takenBy = (item: ListItem) => {
    const person =
      people.length > 1
        ? people.find((one) => one.id === item.checkedBy)
        : undefined;
    return person && (person.you ? t`You` : nameOf(person));
  };
  const count = t`${k} of ${plural(n, { one: "# item", other: "# items" })}`;
  // With no price on the list the header says the count, as before.
  const lead =
    amounts.total === null ? count : formatPrice(amounts.inHaul, currency);
  // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
  const tray = "rounded-t-surface bg-haul px-4 text-haul-foreground md:px-6";

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setEditing(null);
      }}
    >
      {folded ? (
        <button
          type="button"
          data-shortcut="cart"
          onClick={() => {
            setOpen(true);
          }}
          // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
          className={`${tray} flex min-h-11 w-full items-center text-left font-bold outline-none focus-visible:ring-3 focus-visible:ring-haul-accent`}
        >
          {t`Cart · ${lead}`}
        </button>
      ) : (
        // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
        <section aria-label={t`Cart`} className={`${tray} pb-3`}>
          <button
            type="button"
            data-shortcut="cart"
            onClick={() => {
              setOpen(true);
            }}
            onPointerDown={(event) => {
              // The release may land outside the handle: listen on the window.
              const from = event.clientY;
              const end = (up: PointerEvent) => {
                window.removeEventListener("pointerup", end);
                // Stryker disable next-line StringLiteral: a pointercancel listener left behind only ever sees a cancel, which opens nothing
                // Stryker disable next-line CallExpression: same: the listener left behind opens nothing
                window.removeEventListener("pointercancel", end);
                if (up.type === "pointerup" && from - up.clientY > 24)
                  setOpen(true);
              };
              window.addEventListener("pointerup", end);
              window.addEventListener("pointercancel", end);
            }}
            className="block w-full touch-none py-2 text-left outline-none focus-visible:ring-3 focus-visible:ring-haul-accent"
          >
            <span className="mx-auto mb-2 block h-1 w-10 rounded-full bg-haul-chip" />
            <Lead
              title={t`Cart`}
              count={count}
              amounts={amounts}
              currency={currency}
            />
          </button>
          <Progress k={k} n={n} />
          <Beneath count={count} amounts={amounts} currency={currency} />
          {k === 0 ? (
            <p className="mt-2 flex min-h-11 items-center text-sm text-haul-muted">
              {t`Check items off to drop them here`}
            </p>
          ) : (
            <div ref={row} className="relative mt-2 flex gap-2 overflow-hidden">
              {haul.slice(0, shown).map((item) => (
                <Chip
                  key={item.id}
                  listId={listId}
                  item={item}
                  icon={iconOf(item)}
                  seen={seen}
                  currency={currency}
                />
              ))}
              {shown < k && (
                <button
                  type="button"
                  aria-label={plural(k, {
                    one: "Show # item in the cart",
                    other: "Show all # items in the cart",
                  })}
                  onClick={() => {
                    setOpen(true);
                  }}
                  // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
                  className={`${chipClass} border border-haul-muted pressable-dark outline-none focus-visible:ring-3 focus-visible:ring-haul-accent`}
                >
                  {t`+${{ count: k - shown }} more`}
                </button>
              )}
              {/* Hidden copies, measured to see how many chips fit. */}
              <div
                ref={measure}
                aria-hidden="true"
                className="pointer-events-none invisible absolute flex gap-2"
              >
                {haul.map((item) => (
                  <span key={item.id} className={chipClass}>
                    <ChipContent
                      item={item}
                      icon={iconOf(item)}
                      currency={currency}
                    />
                  </span>
                ))}
                <span className={chipClass}>{t`+${{ count: k }} more`}</span>
              </div>
            </div>
          )}
        </section>
      )}
      <SheetContent
        title={t`Cart`}
        side="bottom"
        surface="haul"
        className="h-sheet-mid"
        // The opener goes with the last item, so the add field takes the focus.
        finalFocus={() =>
          n === 0 ? document.querySelector<HTMLElement>("[data-add-bar]") : true
        }
      >
        <Lead count={count} amounts={amounts} currency={currency} />
        <div className="mt-2">
          <Progress k={k} n={n} />
        </div>
        <Beneath count={count} amounts={amounts} currency={currency} />
        <p className="mt-2 pb-2 text-xs text-haul-muted">
          {t`Newest first · ↶ puts an item back`}
        </p>
        <ul
          ref={rows}
          tabIndex={-1}
          className="-mx-3 min-h-0 flex-1 overflow-y-auto outline-none focus-visible:ring-3 focus-visible:ring-haul-accent"
        >
          {haul.map((item) => (
            <DrawerRow
              key={item.id}
              listId={listId}
              item={item}
              icon={iconOf(item)}
              onRemoved={onRemoved}
              onEdit={(item, keyboard, opener) => {
                setEditing({ item, keyboard, opener });
              }}
              unitName={unitText(item, unitNames) || null}
              currency={currency}
              takenBy={takenBy(item)}
            />
          ))}
        </ul>
        {k > 0 && (
          <Button
            variant="outline"
            className="mt-3 w-full"
            disabled={!online}
            onClick={putAllBack}
          >
            {t`Put all back`}
          </Button>
        )}
        {/* Inside the drawer, so the windows nest: Esc and the backdrop
            close only the edit. */}
        {editing && (
          <ItemWindow
            key={editing.item.id}
            listId={listId}
            itemId={editing.item.id}
            // All of them: an item put back meanwhile keeps its window.
            items={items}
            opener={editing.opener}
            ringOnClose={editing.keyboard}
            onClose={() => {
              setEditing(null);
            }}
            onRemoved={onRemoved}
            catalog={catalog}
            own={own}
            currency={currency}
            fallbackFocus={() => rows.current}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}
