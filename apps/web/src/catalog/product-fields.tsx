// Purpose: the fields an item and a product have in common: name, quantity
// with - and +, unit, price per unit and category.
// Logic: counts the line's total, steps the quantity by 1, and gives the focus
// back to the Category field when the picker closes. The picker itself and
// what only items have (the note) stay with the form.
// Exports: `ProductFields`, `Field` and `fieldControl`, for the Edit item
// form and the product form.

import { ChevronRight, CircleAlert, Minus, Plus } from "lucide-react";
import { useEffect, useRef } from "react";
import { useWatch, type UseFormReturn } from "react-hook-form";
import {
  formatAmountInput,
  formatPrice,
  formatQuantity,
  itemLimits,
  lineTotal,
  parseAmount,
  type Catalog,
  type CatalogUnit,
  type UpdateItem,
} from "@szop/shared";
import { cn } from "@/lib/utils.ts";
import type { ItemFormValues } from "../lists/items/item-form.ts";

export const fieldControl =
  // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
  "min-h-12 w-full rounded-control border-2 border-input bg-card px-3 outline-none focus:ring-3 focus:ring-ring aria-invalid:border-destructive";
// 48 px tall (NFR-2.3) inside the 48 px box: the negative margin lets the
// button cover the box's 2 px border.
const stepper =
  // Stryker disable next-line StringLiteral: Tailwind class name: jsdom applies no CSS; the 48 px height is checked in E2E "ITM-6.1: Quantity is as tall as the other fields (#413)"
  "-my-0.5 h-12 w-12 shrink-0 outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring disabled:opacity-40 inline-flex items-center justify-center";

export function Field({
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

export function ProductFields({
  form,
  units,
  catalog,
  picking,
  setPicking,
}: {
  form: UseFormReturn<ItemFormValues, unknown, UpdateItem>;
  units: CatalogUnit[];
  catalog: Catalog;
  picking: boolean;
  setPicking: (picking: boolean) => void;
}) {
  const { register, control: formControl, setValue, formState } = form;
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
      <Field label="Name" htmlFor="edit-name" error={errors.name?.message}>
        <input
          id="edit-name"
          {...register("name")}
          maxLength={itemLimits.name}
          autoComplete="off"
          aria-invalid={!!errors.name}
          aria-describedby={errors.name ? "edit-name-error" : undefined}
          className={fieldControl}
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
          <select
            id="edit-unit"
            {...register("unitId")}
            className={fieldControl}
          >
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
            className={cn(fieldControl, "pl-8")}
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
            fieldControl,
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
    </>
  );
}
