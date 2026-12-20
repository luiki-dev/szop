// Purpose: the fields an item and a product have in common: name, unit,
// price per unit and category.
// Logic: none of them knows a form type: each takes the result of `register`,
// the error's message and what it shows. The Category field gives the focus
// back to itself when the picker closes; as the category form's Parent it is
// required, says "Top level" for none and can show an error.
// Exports: `NameField`, `UnitField` (with `labelOption`, its value for an
// item's kept label), `PriceField` and `CategoryField`, for the Edit item form
// and the product form; the category form uses `NameField` and
// `CategoryField`. Name is required; the others are optional and say so in
// their labels.

import { ChevronRight, CircleAlert } from "lucide-react";
import { useEffect, useRef } from "react";
import type { UseFormRegisterReturn } from "react-hook-form";
import {
  itemLimits,
  type CatalogCategory,
  type CatalogUnit,
} from "@szop/shared";
import {
  FormField,
  OptionalMark,
  fieldControl,
  noPasswordManager,
} from "@/components/ui/form-field.tsx";
import { cn } from "@/lib/utils.ts";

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
    <FormField label="Name" htmlFor={id} error={error}>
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
    <FormField label="Unit" htmlFor={id} optional error={error}>
      <select id={id} {...registration} className={fieldControl}>
        <option value="">No unit</option>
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
  registration,
  error,
  children,
}: {
  id: string;
  registration: UseFormRegisterReturn;
  error: string | undefined;
  children?: React.ReactNode;
}) {
  return (
    <FormField label="Price per unit" htmlFor={id} error={error} optional>
      <div className="relative">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted-foreground"
        >
          €
        </span>
        <input
          id={id}
          {...registration}
          inputMode="decimal"
          autoComplete="off"
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
          // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
          className={cn(fieldControl, "pl-8")}
        />
      </div>
      {children}
    </FormField>
  );
}

// The button that opens the picker; `picking` says the picker is open. The
// category form's Parent is the same field: a required one that says "Top
// level" for none.
export function CategoryField({
  id,
  category,
  picking,
  onOpen,
  label = "Category",
  empty = "No category",
  optional = true,
  error,
}: {
  id: string;
  category: CatalogCategory | undefined;
  picking: boolean;
  onOpen: () => void;
  label?: string;
  empty?: string;
  optional?: boolean;
  error?: string | undefined;
}) {
  const button = useRef<HTMLButtonElement>(null);
  // Back from the picker: the focus returns to the Category field.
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
        <span
          id={`${id}-value`}
          // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
          className={cn(optional && !category && "italic")}
        >
          {category?.name ?? empty}
        </span>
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
