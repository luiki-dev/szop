// Purpose: the fields an item and a product have in common: name, unit,
// price per unit and category.
// Logic: none of them knows a form type: each takes the result of `register`,
// the error's message and what it shows. The Category field gives the focus
// back to itself when the picker closes and shows the category's icon before
// its name; as the category form's Parent it is
// required, says "Top level" for none and can show an error. The price field
// shows the currency's symbol beside the number, on the side it is written.
// Exports: `NameField`, `UnitField` (with `labelOption`, its value for an
// item's kept label), `PriceField` and `CategoryField`, for the Edit item form
// and the product form; the category form uses `NameField`, `CategoryField`
// and `PickerField`, the button that opens a picker, which `CategoryField` is
// built on. Name is required; the others are optional and say so in their
// labels.

import { ChevronRight, CircleAlert } from "lucide-react";
import { useEffect, useRef } from "react";
import { t } from "@lingui/core/macro";
import type { UseFormRegisterReturn } from "react-hook-form";
import {
  currencies,
  itemLimits,
  type CatalogCategory,
  type CatalogUnit,
  type CurrencyCode,
} from "@szop/shared";
import {
  FormField,
  OptionalMark,
  fieldBox,
  fieldControl,
  noPasswordManager,
} from "@/components/ui/form-field.tsx";
import { CategoryIcon } from "@/components/ui/category-icon.tsx";
import { cn } from "@/lib/utils.ts";
import { iconAt, iconsOf } from "./category-icon.ts";

export function NameField({
  id,
  registration,
  error,
}: {
  id: string;
  registration: UseFormRegisterReturn;
  error: string | undefined;
}) {
  return (
    <FormField label={t`Name`} htmlFor={id} error={error}>
      <input
        id={id}
        {...registration}
        {...noPasswordManager}
        maxLength={itemLimits.name}
        autoComplete="off"
        aria-required="true"
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : undefined}
        className={fieldControl}
      />
    </FormField>
  );
}

// The unit field's value for the item's kept label: no unit ID, the label stays.
export const labelOption = "label";

export function UnitField({
  id,
  registration,
  units,
  label,
  error,
}: {
  id: string;
  registration: UseFormRegisterReturn;
  units: CatalogUnit[];
  // The name of a deleted unit, which an item keeps (UNT-1.3): an option of
  // its own, `labelOption`, under "No unit", which clears it.
  label?: string | null;
  error?: string;
}) {
  return (
    <FormField label={t`Unit`} htmlFor={id} optional error={error}>
      <select id={id} {...registration} className={fieldControl}>
        <option value="">{t`No unit`}</option>
        {label && <option value={labelOption}>{label}</option>}
        {units.map((unit) => (
          <option key={unit.id} value={unit.id}>
            {unit.name}
          </option>
        ))}
      </select>
    </FormField>
  );
}

// `children` stands under the field: the item's line total, until an error
// takes its place.
export function PriceField({
  id,
  currency,
  registration,
  error,
  children,
}: {
  id: string;
  currency: CurrencyCode;
  registration: UseFormRegisterReturn;
  error: string | undefined;
  children?: React.ReactNode;
}) {
  const written = currencies.find((one) => one.code === currency);
  const affix = (text: string | undefined) =>
    text && (
      <span aria-hidden="true" className="shrink-0 text-muted-foreground">
        {text.trim()}
      </span>
    );
  return (
    <FormField label={t`Price per unit`} htmlFor={id} error={error} optional>
      {/* The box looks like one field, so a tap anywhere in it, on the symbol
          or the padding too, goes to the input. */}
      <div
        onClick={(event) => {
          event.currentTarget.querySelector("input")?.focus();
        }}
        className={fieldBox}
      >
        {affix(written?.prefix)}
        <input
          id={id}
          {...registration}
          inputMode="decimal"
          autoComplete="off"
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
          // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
          className="-my-0.5 min-h-12 min-w-0 flex-1 bg-transparent outline-none"
        />
        {affix(written?.suffix)}
      </div>
      {children}
    </FormField>
  );
}

// A field that is a button opening a picker, named by its label and what it
// shows; `picking` says its picker is open.
export function PickerField({
  id,
  label,
  optional,
  picking,
  onOpen,
  error,
  children,
}: {
  id: string;
  label: string;
  optional?: boolean;
  picking: boolean;
  onOpen: () => void;
  error?: string | undefined;
  children: React.ReactNode;
}) {
  const button = useRef<HTMLButtonElement>(null);
  // Back from the picker: the focus returns to the field.
  const wasPicking = useRef(false);
  useEffect(() => {
    // Stryker disable next-line OptionalChaining: the field is mounted whenever this runs
    if (wasPicking.current && !picking) button.current?.focus();
    wasPicking.current = picking;
  }, [picking]);

  return (
    <div>
      <span id={`${id}-label`} className="mb-1 block text-sm font-semibold">
        {label} {optional && <OptionalMark />}
      </span>
      <button
        ref={button}
        type="button"
        aria-labelledby={`${id}-label ${id}-value`}
        onClick={onOpen}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : undefined}
        className={cn(
          fieldControl,
          // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
          "flex items-center justify-between text-left",
        )}
      >
        <span id={`${id}-value`}>{children}</span>
        <ChevronRight aria-hidden="true" className="size-5" />
      </button>
      {error && (
        <p
          id={`${id}-error`}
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

// The button that opens the category picker. The category form's Parent is the
// same field: a required one that says "Top level" for none.
export function CategoryField({
  category,
  categories,
  label = t`Category`,
  empty = t`No category`,
  optional = true,
  ...field
}: {
  id: string;
  category: CatalogCategory | undefined;
  // All of them: an icon may be the parent's.
  categories: readonly CatalogCategory[];
  picking: boolean;
  onOpen: () => void;
  label?: string;
  empty?: string;
  optional?: boolean;
  error?: string | undefined;
}) {
  return (
    <PickerField {...field} label={label} optional={optional}>
      {category ? (
        <span className="flex items-center gap-2">
          <CategoryIcon {...iconAt(iconsOf(categories), category.id)} />
          {category.name}
        </span>
      ) : (
        <span
          // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
          className={cn(optional && "italic")}
        >
          {empty}
        </span>
      )}
    </PickerField>
  );
}
