// Purpose: the rules of the form that edits an item.
// Logic: turns an item into the form's text fields and back, reading quantities
// and prices as the user types them and checking their limits.
// Exports: `toFormValues`, `itemFormSchema` and the type `ItemFormValues`, used
// by edit-item.tsx and add-bar.tsx.

import { z } from "zod";
import {
  itemLimits,
  itemNameSchema,
  itemNoteSchema,
  type ListItem,
} from "@szop/shared";
import { formatAmountInput } from "../../i18n/format.ts";
import { labelOption } from "@/catalog/product-fields.tsx";
import { amount } from "@/lib/amount-schema.ts";

// The edit form's values are the fields' text, so a decimal comma or point
// reaches parseAmount as typed. unitId is "" for "No unit", which clears a
// kept label, and `labelOption` for the label, which sends no unit at all.
export type ItemFormValues = {
  name: string;
  quantity: string;
  unitId: string;
  price: string;
  categoryId: string | null;
  note: string;
};

export function toFormValues(item: ListItem): ItemFormValues {
  return {
    name: item.name,
    quantity: item.quantity === null ? "" : formatAmountInput(item.quantity, 3),
    unitId: item.unitId ?? (item.unitLabel === null ? "" : labelOption),
    price: item.price === null ? "" : formatAmountInput(item.price, 2),
    categoryId: item.categoryId,
    note: item.note ?? "",
  };
}

export const itemFormSchema = z.object({
  name: itemNameSchema,
  quantity: amount(3, itemLimits.quantity.min, itemLimits.quantity.max),
  unitId: z
    .string()
    .transform((id) =>
      id === "" ? null : id === labelOption ? undefined : id,
    ),
  price: amount(2, itemLimits.price.min, itemLimits.price.max),
  categoryId: z.string().nullable(),
  note: z.string().pipe(itemNoteSchema),
});
