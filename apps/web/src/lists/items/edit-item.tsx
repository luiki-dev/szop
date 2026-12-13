// Purpose: the Edit item form: a sheet on a phone, a dialog on a desktop.
// Logic: checks the fields, steps the quantity, counts the line's total, opens
// the category picker, saves or removes the item, and decides where the focus
// goes after closing.
// Exports: `EditItem`, for the list page.

import { zodResolver } from "@hookform/resolvers/zod";
import { Dialog } from "@base-ui/react/dialog";
import { ChevronRight, CircleAlert, Minus, Plus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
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
import { Sheet, SheetContent } from "@/components/ui/sheet.tsx";
import { TextAction } from "@/components/ui/text-action.tsx";
import { cn } from "@/lib/utils.ts";
import { desktopQuery, useMediaQuery } from "../../shell/use-media-query.ts";
import { useRemoveItem, useUpdateItem } from "../use-items.ts";
import { CategoryPicker } from "./category-picker.tsx";
import {
  itemFormSchema,
  toFormValues,
  type ItemFormValues,
} from "./item-form.ts";

const control =
  // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
  "min-h-12 w-full rounded-control border-2 border-input bg-card px-3 outline-none focus:ring-3 focus:ring-ring aria-invalid:border-destructive";
// 48 px tall (NFR-2.3) inside the 48 px box: the negative margin lets the
// button cover the box's 2 px border.
const stepper =
  // Stryker disable next-line StringLiteral: Tailwind class name: jsdom applies no CSS; the 48 px height is checked in E2E "ITM-6.1: Quantity is as tall as the other fields (#413)"
  "-my-0.5 h-12 w-12 shrink-0 outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring disabled:opacity-40 inline-flex items-center justify-center";

// "Edit item" (ITM-6): a bottom sheet on a phone, a centered dialog from `lg`.
// No field takes the focus on opening, so the phone's keyboard stays down.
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
  const hideEdit = desktop && picking;
  const popup = useRef<HTMLDivElement>(null);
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

  const close = <X aria-hidden="true" />;
  const closeButton = (
    <Button
      variant="ghost"
      size="icon"
      className="absolute top-2 right-2"
      aria-label="Close"
    />
  );
  // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
  const heading = "pr-12 text-lg font-bold";
  // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
  const titleClass = hideEdit ? "sr-only" : heading;
  const backdrop =
    // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
    "fixed inset-0 z-overlay bg-backdrop data-ending-style:opacity-0 data-starting-style:opacity-0 motion-safe:transition-opacity motion-safe:duration-200";
  if (desktop) {
    return (
      <Dialog.Root open={open} onOpenChange={onOpenChange}>
        <Dialog.Portal>
          <Dialog.Backdrop className={backdrop} />
          <Dialog.Popup
            // The dialog itself, not a field: the focus must leave the list
            // behind, or Tab walks through it first (#405).
            initialFocus={popup}
            finalFocus={finalFocus}
            ref={popup}
            className={cn(
              // Centered on the column beside the 16rem sidebar (#406).
              // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
              "fixed top-1/2 left-(--column-center) z-overlay max-h-sheet-tall w-full max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-surface bg-card p-4 text-card-foreground shadow-lg outline-none",
              // The picker keeps one height while its results change (#406).
              // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
              hideEdit && "h-sheet-tall",
            )}
          >
            <Dialog.Title className={titleClass}>Edit item</Dialog.Title>
            {!hideEdit && (
              <Dialog.Close render={closeButton}>{close}</Dialog.Close>
            )}
            {form}
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    );
  }
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        title="Edit item"
        side="bottom"
        initialFocus={false}
        finalFocus={finalFocus}
      >
        {form}
      </SheetContent>
    </Sheet>
  );
}

function Field({
  label,
  htmlFor,
  error,
  children,
}: {
  label: string;
  htmlFor: string;
  error?: string | undefined;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0 flex-1">
      <label htmlFor={htmlFor} className="mb-1 block text-sm font-semibold">
        {label}
      </label>
      {children}
      {error && (
        <p
          id={`${htmlFor}-error`}
          role="alert"
          className="mt-1 flex items-start gap-1 text-sm font-semibold text-destructive-text"
        >
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {error}
        </p>
      )}
    </div>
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
  const {
    register,
    handleSubmit,
    control: formControl,
    setValue,
    formState,
  } = useForm<ItemFormValues, unknown, UpdateItem>({
    resolver: zodResolver(itemFormSchema),
    defaultValues: toFormValues(item),
    mode: "onBlur",
  });
  const { errors } = formState;
  const [quantityText, priceText, categoryId] = useWatch({
    control: formControl,
    name: ["quantity", "price", "categoryId"],
  });
  const category = catalog.categories.find((c) => c.id === categoryId);
  const categoryField = useRef<HTMLButtonElement>(null);
  // Back from the picker: the focus returns to the Category field.
  const wasPicking = useRef(false);
  useEffect(() => {
    // Stryker disable next-line OptionalChaining: the field is mounted whenever this runs
    if (wasPicking.current && !picking) categoryField.current?.focus();
    wasPicking.current = picking;
  }, [picking]);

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
        <Field label="Name" htmlFor="edit-name" error={errors.name?.message}>
          <input
            id="edit-name"
            {...register("name")}
            maxLength={itemLimits.name}
            autoComplete="off"
            aria-invalid={!!errors.name}
            aria-describedby={errors.name ? "edit-name-error" : undefined}
            className={control}
          />
        </Field>
        <div className="flex gap-3">
          <Field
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
          </Field>
          <Field label="Unit" htmlFor="edit-unit">
            <select id="edit-unit" {...register("unitId")} className={control}>
              <option value="">No unit</option>
              {units.map((unit) => (
                <option key={unit.id} value={unit.id}>
                  {unit.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field
          label="Price per unit"
          htmlFor="edit-price"
          error={errors.price?.message}
        >
          <div className="relative">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted-foreground"
            >
              €
            </span>
            <input
              id="edit-price"
              {...register("price")}
              inputMode="decimal"
              autoComplete="off"
              aria-invalid={!!errors.price}
              aria-describedby={errors.price ? "edit-price-error" : undefined}
              // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
              className={cn(control, "pl-8")}
            />
          </div>
          {line !== null && (
            <p className="mt-1 text-sm text-muted-foreground">
              {line.quantity === null
                ? ""
                : `${formatQuantity(line.quantity)} × `}
              {formatPrice(line.price)} = {formatPrice(line.total)}
            </p>
          )}
        </Field>
        <div>
          <span
            id="edit-category-label"
            className="mb-1 block text-sm font-semibold"
          >
            Category
          </span>
          <button
            ref={categoryField}
            type="button"
            aria-labelledby="edit-category-label edit-category-value"
            onClick={() => {
              setPicking(true);
            }}
            className={cn(
              control,
              // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
              "flex items-center justify-between text-left",
            )}
          >
            <span
              id="edit-category-value"
              // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
              className={cn(!category && "italic")}
            >
              {category?.name ?? "No category"}
            </span>
            <ChevronRight aria-hidden="true" className="size-5" />
          </button>
        </div>
        <Field label="Note" htmlFor="edit-note">
          <textarea
            id="edit-note"
            {...register("note")}
            maxLength={itemLimits.note}
            rows={2}
            // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
            className={cn(control, "field-sizing-content py-2")}
          />
        </Field>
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
