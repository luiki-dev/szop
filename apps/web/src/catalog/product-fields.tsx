// Purpose: the fields an item and a product have in common: name, unit,
// price per unit and category.
// Logic: none of them knows a form type: each takes the result of `register`,
// the error's message and what it shows. The Category field gives the focus
// back to itself when the picker closes.
// Exports: `NameField`, `UnitField`, `PriceField` and `CategoryField`, for the
// Edit item form and the product form. Name is required; the others are
// optional and say so in their labels.

import { ChevronRight } from "lucide-react";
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

export function UnitField({
  id,
  registration,
  units,
}: {
  id: string;
  registration: UseFormRegisterReturn;
  units: CatalogUnit[];
}) {
  return (
    <FormField label="Unit" htmlFor={id} optional>
      <select id={id} {...registration} className={fieldControl}>
        <option value="">No unit</option>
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

// The button that opens the picker; `picking` says the picker is open.
export function CategoryField({
  id,
  category,
  picking,
  onOpen,
}: {
  id: string;
  category: CatalogCategory | undefined;
  picking: boolean;
  onOpen: () => void;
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
        Category <OptionalMark />
      </span>
      <button
        ref={button}
        type="button"
        aria-labelledby={`${id}-label ${id}-value`}
        onClick={onOpen}
        className={cn(
          fieldControl,
          // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
          "flex items-center justify-between text-left",
        )}
      >
        <span
          id={`${id}-value`}
          // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
          className={cn(!category && "italic")}
        >
          {category?.name ?? "No category"}
        </span>
        <ChevronRight aria-hidden="true" className="size-5" />
      </button>
    </div>
  );
}
