// Purpose: the Edit item form, in the form window.
// Logic: checks the fields, steps the quantity by the unit's step, counts the
// line's total, shows the category picker, offers "Update catalog price"
// (it writes the price and unit to the product of the same name, and its tick
// belongs to the one product it was given for), saves or removes the item.
// A save without a unit closes the form at once; one with a unit waits for the
// answer, Save busy and Cancel off, and keeps the form open when a unit or
// category deleted meanwhile refuses it (404), saying which at its field and,
// for a category, emptying it and reading the catalog again. Decides where the
// focus goes after closing.
// Offline, Save and Remove item are disabled.
// Exports: `EditItem`, for the list page and the haul's drawer.

import { zodResolver } from "@hookform/resolvers/zod";
import { t } from "@lingui/core/macro";
import { useQueryClient } from "@tanstack/react-query";
import { Minus, Plus } from "lucide-react";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useForm, useWatch } from "react-hook-form";
import {
  itemLimits,
  lineTotal,
  parseAmount,
  stepOf,
  type Catalog,
  type CurrencyCode,
  type CatalogUnit,
  type ListItem,
  type UpdateItem,
} from "@szop/shared";
import {
  formatAmountInput,
  formatPrice,
  formatQuantity,
} from "../../i18n/format.ts";
import { ApiRequestError } from "../../api/client.ts";
import { ActionRow } from "@/components/ui/action-row.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Checkbox } from "@/components/ui/checkbox.tsx";
import {
  FieldRow,
  FormField,
  fieldControl,
} from "@/components/ui/form-field.tsx";
import { FormWindow } from "@/components/ui/form-window.tsx";
import { TextAction } from "@/components/ui/text-action.tsx";
import { cn } from "@/lib/utils.ts";
import {
  CategoryField,
  labelOption,
  NameField,
  PriceField,
  UnitField,
} from "../../catalog/product-fields.tsx";
import { findProduct, useSaveProduct } from "../../catalog/use-products.ts";
import { desktopQuery, useMediaQuery } from "../../shell/use-media-query.ts";
import { showFailed } from "../../shell/toasts.tsx";
import { useOnline } from "../../shell/use-online.ts";
import { useRemoveItem, useUpdateItem } from "../use-items.ts";
import { CategoryPicker } from "./category-picker.tsx";
import {
  itemFormSchema,
  toFormValues,
  type ItemFormValues,
} from "./item-form.ts";

// 48 px tall (NFR-2.3) inside the 48 px box: the negative margin lets the
// button cover the box's 2 px border.
const stepper =
  // Stryker disable next-line StringLiteral: Tailwind class name: jsdom applies no CSS; the 48 px height is checked in E2E "ITM-6.1: Quantity is as tall as the other fields (#413)"
  "-my-0.5 h-12 w-12 shrink-0 outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring disabled:opacity-40 inline-flex items-center justify-center";

const codeOf = (error: unknown) =>
  error instanceof ApiRequestError ? error.code : undefined;

// "Edit item" (ITM-6).
export function EditItem({
  listId,
  item,
  open,
  opener,
  ringOnClose,
  onOpenChange,
  onRemoved,
  units,
  catalog,
  currency,
  fallbackFocus,
}: {
  listId: string;
  item: ListItem;
  open: boolean;
  opener: HTMLElement;
  ringOnClose: boolean;
  onOpenChange: (open: boolean) => void;
  onRemoved: (item: ListItem) => void;
  units: CatalogUnit[];
  catalog: Catalog;
  currency: CurrencyCode;
  // Where the focus goes when the item is gone, in place of the add bar or the
  // page: a window over another (the haul's drawer) keeps it inside.
  fallbackFocus?: () => HTMLElement | null;
}) {
  const desktop = useMediaQuery(desktopQuery);
  // The picker replaces the dialog's content on a desktop, so the heading
  // and ✕ of the edit form give way to its own.
  const [picking, setPicking] = useState(false);
  const removed = useRef(false);
  // A save with a unit waits for its answer: nothing closes the window then.
  const [waiting, setWaiting] = useState(false);
  const form = (
    <EditForm
      setWaiting={setWaiting}
      listId={listId}
      item={item}
      onOpenChange={onOpenChange}
      onRemoved={(item) => {
        removed.current = true;
        onRemoved(item);
      }}
      units={units}
      catalog={catalog}
      currency={currency}
      desktop={desktop}
      picking={picking}
      setPicking={setPicking}
    />
  );
  // The focus goes back to the item, with its ring only when the item was
  // opened from the keyboard (#415); browsers show it after a field had focus.
  const refocus = () => {
    // A category change may move the item to another card and Remove takes it
    // away, both once the list has been redrawn: look the row up again, and
    // with none left take the add bar after the keyboard (no phone keyboard to
    // raise), else the page, so a tap never opens one.
    const row = removed.current
      ? null
      : opener.isConnected
        ? opener
        : document.querySelector<HTMLElement>(`[data-item-id="${item.id}"]`);
    const target =
      row ??
      fallbackFocus?.() ??
      document.querySelector<HTMLElement>(
        ringOnClose ? "[data-add-bar]" : "main",
      );
    // The item may hold the focus already, and focusing it again would keep
    // its ring as it is.
    target?.blur();
    target?.focus({ focusVisible: ringOnClose });
  };
  const finalFocus = () => {
    refocus();
    // The list is drawn again after this: a row that held the focus is gone.
    requestAnimationFrame(() => {
      const focused = document.activeElement;
      // React gives the focus back to a removed item's row while it is still drawn.
      if (focused === document.body || (removed.current && focused === opener))
        refocus();
    });
    // Stryker disable next-line BooleanLiteral: `true` lets Base UI move the focus itself; whether the ring shows is the browser's focus-visible rule, which jsdom lacks (E2E "ITM-6.1: closing Edit item gives the focus back to the item, with a ring only when it was opened from the keyboard (#415)")
    return false;
  };

  return (
    <FormWindow
      open={open}
      onOpenChange={(next) => {
        if (next || !waiting) onOpenChange(next);
      }}
      title={t`Edit item`}
      finalFocus={finalFocus}
      picking={picking}
    >
      {form}
    </FormWindow>
  );
}

function EditForm({
  setWaiting,
  listId,
  item,
  onOpenChange,
  onRemoved,
  units,
  catalog,
  currency,
  desktop,
  picking,
  setPicking,
}: {
  setWaiting: (waiting: boolean) => void;
  listId: string;
  item: ListItem;
  onOpenChange: (open: boolean) => void;
  onRemoved: (item: ListItem) => void;
  units: CatalogUnit[];
  catalog: Catalog;
  currency: CurrencyCode;
  desktop: boolean;
  picking: boolean;
  setPicking: (picking: boolean) => void;
}) {
  // The form stays open only for a save with a unit, and then says these itself.
  const online = useOnline();
  const update = useUpdateItem(
    listId,
    item.id,
    (error, { unitId }) =>
      Boolean(unitId) &&
      ["unit_not_found", "category_not_found"].includes(codeOf(error) ?? ""),
  );
  const queryClient = useQueryClient();
  // The name of the unit a save found deleted; the item keeps it as its label.
  const [deletedUnit, setDeletedUnit] = useState<string | null>(null);
  const [categoryDeleted, setCategoryDeleted] = useState(false);
  const remove = useRemoveItem(listId, item.id);
  const form = useForm<ItemFormValues, unknown, UpdateItem>({
    resolver: zodResolver(itemFormSchema),
    defaultValues: toFormValues(item),
    mode: "onBlur",
  });
  const { register, handleSubmit, setValue, control, formState } = form;
  const { errors } = formState;
  const [nameText, quantityText, unitId, priceText, categoryId] = useWatch({
    control,
    name: ["name", "quantity", "unitId", "price", "categoryId"],
  });
  const [tickedId, setTickedId] = useState<string | null>(null);
  const category = catalog.categories.find((c) => c.id === categoryId);

  const quantity = parseAmount(quantityText, 3);
  const price = parseAmount(priceText, 2);
  const current = quantity.ok ? quantity.value : undefined;
  // The unit picked: none for "No unit" and for the kept label.
  const pickedUnit = unitId === "" || unitId === labelOption ? null : unitId;
  const unitStep = stepOf(pickedUnit, units);
  const canIncrease =
    current !== undefined &&
    (current ?? 0) + unitStep <= itemLimits.quantity.max;
  // An empty (null) or unreadable (undefined) quantity has nothing to lower.
  const canDecrease = current !== undefined && (current ?? 0) - unitStep > 0;
  const step = (by: number) => {
    setValue("quantity", formatAmountInput((current ?? 0) + by, 3));
  };
  // The catalog product the name in the form stands for, and what Save would
  // write to it. Compared as numbers: 1.5 and 1.50 are the same; an unreadable
  // price counts as no change.
  const product = findProduct(catalog, nameText);
  const saveProduct = useSaveProduct(product?.id);
  const differs =
    product !== undefined &&
    price.ok &&
    (price.value !== product.price || pickedUnit !== product.unitId);
  // Back to the catalog's values, or another product: the box unticks.
  if (tickedId !== null && !(differs && product.id === tickedId))
    setTickedId(null);
  const ticked = tickedId !== null;
  const unitName = (id: string | null) => units.find((u) => u.id === id)?.name;
  const priceLine = (cents: number | null, id: string | null) => {
    const name = unitName(id);
    const text = cents === null ? t`no price` : formatPrice(cents, currency);
    return name === undefined ? text : `${text} / ${name}`;
  };
  // Empty (a no-break space) without both numbers: "1.00 = 1.00" says nothing.
  const total =
    quantity.ok && quantity.value !== null && price.ok && price.value !== null
      ? `${formatQuantity(quantity.value)} × ${formatPrice(price.value, currency)} = ${formatPrice(
          // A price that is there always has a total; the fallback only satisfies the type.
          lineTotal({ price: price.value, quantity: quantity.value }) ??
            price.value,
          currency,
        )}`
      : "\u00a0";

  return (
    <>
      <form
        noValidate
        className={cn(
          // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
          "mt-3 flex flex-col gap-3",
          // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
          desktop && picking && "hidden",
        )}
        onSubmit={(event) => {
          void handleSubmit(async (values) => {
            // The kept label sends no unit: the key goes, or the optimistic
            // item would get an undefined unit.
            if (values.unitId === undefined) delete values.unitId;
            // The catalog price goes only once the item's own save has succeeded.
            const saveCatalogPrice = () => {
              if (!ticked || !differs) return;
              // mutateAsync, not mutate's onError: the form is closed by then
              // and TanStack Query would not call it.
              saveProduct
                .mutateAsync({
                  id: product.id,
                  changes: { price: values.price, unitId: values.unitId },
                })
                .catch((error: unknown) => {
                  showFailed(
                    t`${{ name: product.name }}'s catalog price wasn't saved.`,
                    error,
                  );
                });
            };
            // A save without a unit cannot be refused for one: it is optimistic
            // and silent, the form closes at once and a failure speaks through
            // the toast (visual-design.md, Feedback).
            if (!values.unitId) {
              const saved = update.mutateAsync(values);
              onOpenChange(false);
              saved.then(saveCatalogPrice, (error: unknown) => {
                if (codeOf(error) === "category_not_found")
                  void queryClient.invalidateQueries({ queryKey: ["catalog"] });
              });
              return;
            }
            // A save with a unit waits, Save busy: a unit or category deleted
            // meanwhile refuses it (404), and the form stays with its message.
            // Any other failure closes it, as for an item, list or template
            // that is gone.
            setWaiting(true);
            try {
              await update.mutateAsync(values);
            } catch (error: unknown) {
              setWaiting(false);
              // One message at a time: the last refusal's.
              setCategoryDeleted(false);
              const code = codeOf(error);
              if (code === "unit_not_found") {
                // The server keeps the deleted unit's name as the label.
                const name = units.find(
                  (unit) => unit.id === values.unitId,
                )?.name;
                // The label's option is drawn first, or the select could not take it.
                flushSync(() => {
                  setDeletedUnit(name ?? "");
                });
                setValue("unitId", name ? labelOption : "");
              } else if (code === "category_not_found") {
                setCategoryDeleted(true);
                setValue("categoryId", null);
                void queryClient.invalidateQueries({ queryKey: ["catalog"] });
              } else {
                onOpenChange(false);
              }
              return;
            }
            setWaiting(false);
            saveCatalogPrice();
            onOpenChange(false);
          })(event);
        }}
      >
        <NameField
          id="edit-name"
          registration={register("name")}
          error={errors.name?.message}
        />
        <FieldRow>
          <FormField
            label={t`Quantity`}
            htmlFor="edit-quantity"
            optional
            error={errors.quantity?.message}
          >
            <div className="flex rounded-control border-2 border-input bg-card focus-within:ring-3 focus-within:ring-ring">
              <button
                type="button"
                aria-label={t`Decrease quantity`}
                className={stepper}
                disabled={!canDecrease}
                onClick={() => {
                  step(-unitStep);
                }}
              >
                <Minus aria-hidden="true" />
              </button>
              <input
                id="edit-quantity"
                {...register("quantity")}
                inputMode="decimal"
                autoComplete="off"
                aria-invalid={!!errors.quantity}
                aria-describedby={
                  errors.quantity ? "edit-quantity-error" : undefined
                }
                onKeyDown={(event) => {
                  const by = { ArrowUp: unitStep, ArrowDown: -unitStep }[
                    event.key
                  ];
                  if (by === undefined) return;
                  event.preventDefault();
                  // Stryker disable next-line EqualityOperator: `by` is the step or its negative, never 0
                  if (by > 0 ? canIncrease : canDecrease) step(by);
                }}
                className="min-h-11 min-w-0 flex-1 border-x-2 border-input bg-transparent px-1 text-center outline-none aria-invalid:border-destructive"
              />
              <button
                type="button"
                aria-label={t`Increase quantity`}
                className={stepper}
                disabled={!canIncrease}
                onClick={() => {
                  step(unitStep);
                }}
              >
                <Plus aria-hidden="true" />
              </button>
            </div>
          </FormField>
          <UnitField
            id="edit-unit"
            registration={register("unitId", {
              onChange: () => {
                setDeletedUnit(null);
              },
            })}
            units={units}
            label={deletedUnit || item.unitLabel}
            error={
              deletedUnit !== null
                ? t`This unit was deleted. Pick another or save without one.`
                : undefined
            }
          />
        </FieldRow>
        <PriceField
          id="edit-price"
          currency={currency}
          registration={register("price")}
          error={errors.price?.message}
        >
          {/* The line is always there, empty or with the price's error in its
              place, so the form keeps its height. */}
          {!errors.price && (
            <p className="mt-1 text-sm text-muted-foreground">{total}</p>
          )}
        </PriceField>
        {product && (
          <Checkbox
            checked={ticked}
            onCheckedChange={(on) => {
              setTickedId(on ? product.id : null);
            }}
            disabled={!differs}
            label={t`Update catalog price`}
            hint={
              // A no-break space keeps the box two lines tall.
              !price.ok
                ? "\u00a0"
                : differs
                  ? `${priceLine(product.price, product.unitId)} → ${priceLine(price.value, pickedUnit)}`
                  : t`Same as in the catalog`
            }
          />
        )}
        <CategoryField
          id="edit-category"
          category={category}
          picking={picking}
          error={
            categoryDeleted
              ? t`This category was deleted. Pick another or save without one.`
              : undefined
          }
          onOpen={() => {
            setPicking(true);
          }}
        />
        <FormField label={t`Note`} htmlFor="edit-note" optional>
          <textarea
            id="edit-note"
            {...register("note")}
            maxLength={itemLimits.note}
            rows={2}
            // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
            className={cn(fieldControl, "field-sizing-content py-2")}
          />
        </FormField>
        <div className="mt-3">
          <ActionRow
            primary={
              <Button
                type="submit"
                busy={update.isPending}
                disabled={!online}
                blocked={Object.keys(errors).length > 0}
              >
                {t`Save`}
              </Button>
            }
            cancel={
              <Button
                type="button"
                variant="outline"
                disabled={update.isPending}
                onClick={() => {
                  onOpenChange(false);
                }}
              >
                {t`Cancel`}
              </Button>
            }
            side={
              <TextAction
                tone="destructive"
                disabled={!online}
                onClick={() => {
                  remove.mutate();
                  onRemoved(item);
                  onOpenChange(false);
                }}
              >
                {t`Remove item`}
              </TextAction>
            }
          />
        </div>
      </form>
      {picking && (
        <CategoryPicker
          catalog={catalog}
          value={categoryId}
          onPick={(id) => {
            setValue("categoryId", id);
            setCategoryDeleted(false);
            setPicking(false);
          }}
          onBack={() => {
            setPicking(false);
          }}
        />
      )}
    </>
  );
}
