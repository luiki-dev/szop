// Purpose: the Edit item form, in the form window.
// Logic: checks the fields, steps the quantity, counts the line's total, shows
// the category picker, saves or removes the item, and decides where the focus
// goes after closing.
// Exports: `EditItem`, for the list page.

import { zodResolver } from "@hookform/resolvers/zod";
import { Minus, Plus } from "lucide-react";
import { useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import {
  formatAmountInput,
  formatPrice,
  formatQuantity,
  itemLimits,
  lineTotal,
  parseAmount,
  type Catalog,
  type CatalogUnit,
  type ListItem,
  type UpdateItem,
} from "@szop/shared";
import { ActionRow } from "@/components/ui/action-row.tsx";
import { Button } from "@/components/ui/button.tsx";
import { FormField, fieldControl } from "@/components/ui/form-field.tsx";
import { FormWindow } from "@/components/ui/form-window.tsx";
import { TextAction } from "@/components/ui/text-action.tsx";
import { cn } from "@/lib/utils.ts";
import {
  CategoryField,
  NameField,
  PriceField,
  UnitField,
} from "../../catalog/product-fields.tsx";
import { desktopQuery, useMediaQuery } from "../../shell/use-media-query.ts";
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
}) {
  const desktop = useMediaQuery(desktopQuery);
  // The picker replaces the dialog's content on a desktop, so the heading
  // and ✕ of the edit form give way to its own.
  const [picking, setPicking] = useState(false);
  const removed = useRef(false);
  const form = (
    <EditForm
      listId={listId}
      item={item}
      onOpenChange={onOpenChange}
      onRemoved={(item) => {
        removed.current = true;
        onRemoved(item);
      }}
      units={units}
      catalog={catalog}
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
      if (document.activeElement === document.body) refocus();
    });
    // Stryker disable next-line BooleanLiteral: `true` lets Base UI move the focus itself; whether the ring shows is the browser's focus-visible rule, which jsdom lacks (E2E "ITM-6.1: closing Edit item gives the focus back to the item, with a ring only when it was opened from the keyboard (#415)")
    return false;
  };

  return (
    <FormWindow
      open={open}
      onOpenChange={onOpenChange}
      title="Edit item"
      finalFocus={finalFocus}
      picking={picking}
    >
      {form}
    </FormWindow>
  );
}

function EditForm({
  listId,
  item,
  onOpenChange,
  onRemoved,
  units,
  catalog,
  desktop,
  picking,
  setPicking,
}: {
  listId: string;
  item: ListItem;
  onOpenChange: (open: boolean) => void;
  onRemoved: (item: ListItem) => void;
  units: CatalogUnit[];
  catalog: Catalog;
  desktop: boolean;
  picking: boolean;
  setPicking: (picking: boolean) => void;
}) {
  const update = useUpdateItem(listId, item.id);
  const remove = useRemoveItem(listId, item.id);
  const form = useForm<ItemFormValues, unknown, UpdateItem>({
    resolver: zodResolver(itemFormSchema),
    defaultValues: toFormValues(item),
    mode: "onBlur",
  });
  const { register, handleSubmit, setValue, control, formState } = form;
  const { errors } = formState;
  const [quantityText, priceText, categoryId] = useWatch({
    control,
    name: ["quantity", "price", "categoryId"],
  });
  const category = catalog.categories.find((c) => c.id === categoryId);

  const quantity = parseAmount(quantityText, 3);
  const price = parseAmount(priceText, 2);
  const current = quantity.ok ? quantity.value : undefined;
  const canIncrease =
    current !== undefined && (current ?? 0) + 1000 <= itemLimits.quantity.max;
  // An empty (null) or unreadable (undefined) quantity has nothing to lower.
  const canDecrease = (current ?? 0) > 1000;
  const step = (by: number) => {
    setValue("quantity", formatAmountInput((current ?? 0) + by, 3));
  };
  const line =
    quantity.ok && price.ok && price.value !== null
      ? {
          quantity: quantity.value,
          price: price.value,
          // A price that is there always has a total; the fallback only satisfies the type.
          total:
            lineTotal({ price: price.value, quantity: quantity.value }) ??
            price.value,
        }
      : null;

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
          void handleSubmit((values) => {
            update.mutate(values);
            onOpenChange(false);
          })(event);
        }}
      >
        <NameField
          id="edit-name"
          registration={register("name")}
          error={errors.name?.message}
        />
        <div className="flex gap-3">
          <FormField
            label="Quantity"
            htmlFor="edit-quantity"
            error={errors.quantity?.message}
          >
            <div className="flex rounded-control border-2 border-input bg-card focus-within:ring-3 focus-within:ring-ring">
              <button
                type="button"
                aria-label="Decrease quantity"
                className={stepper}
                disabled={!canDecrease}
                onClick={() => {
                  step(-1000);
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
                  const by = { ArrowUp: 1000, ArrowDown: -1000 }[event.key];
                  if (by === undefined) return;
                  event.preventDefault();
                  // Stryker disable next-line EqualityOperator: `by` is 1000 or -1000, never 0
                  if (by > 0 ? canIncrease : canDecrease) step(by);
                }}
                className="min-h-11 min-w-0 flex-1 border-x-2 border-input bg-transparent px-1 text-center outline-none aria-invalid:border-destructive"
              />
              <button
                type="button"
                aria-label="Increase quantity"
                className={stepper}
                disabled={!canIncrease}
                onClick={() => {
                  step(1000);
                }}
              >
                <Plus aria-hidden="true" />
              </button>
            </div>
          </FormField>
          <UnitField
            id="edit-unit"
            registration={register("unitId")}
            units={units}
          />
        </div>
        <PriceField
          id="edit-price"
          registration={register("price")}
          error={errors.price?.message}
        >
          {line !== null && (
            <p className="mt-1 text-sm text-muted-foreground">
              {line.quantity === null
                ? ""
                : `${formatQuantity(line.quantity)} × `}
              {formatPrice(line.price)} = {formatPrice(line.total)}
            </p>
          )}
        </PriceField>
        <CategoryField
          id="edit-category"
          category={category}
          picking={picking}
          onOpen={() => {
            setPicking(true);
          }}
        />
        <FormField label="Note" htmlFor="edit-note">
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
            primary={<Button type="submit">Save</Button>}
            cancel={
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  onOpenChange(false);
                }}
              >
                Cancel
              </Button>
            }
            side={
              <TextAction
                tone="destructive"
                onClick={() => {
                  remove.mutate();
                  onRemoved(item);
                  onOpenChange(false);
                }}
              >
                Remove item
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
