// Purpose: the shape and the limits of an item on a list.
// Logic: checks the name, the note, the quantity, the price and the unit
// label; a change must name at least one field, a noteBase only comes with a
// note, and the items of a batch must have distinct IDs. Tells the text of an item's unit.
// Exports: the schemas to read, create (one or a batch), update, increase and
// check (a batch) items, with their types, the checks of the name and the
// note, the parts of a change shared with a template's item, `itemShape`,
// `itemFields`, `itemLimits` and `unitText`. The API's routes and the item
// screens use them.

import { z } from "zod";
import { i18n } from "./messages.ts";
import { nameSchema } from "./names.ts";

// The limits, once (LIM-2.1). Quantity is in thousandths, price in cents.
export const itemLimits = {
  name: 100,
  note: 500,
  quantity: { min: 1, max: 9_999_000 },
  price: { min: 0, max: 9_999_999 },
  unitLabel: 100,
  // Items a list holds: the API's default quota, which LIMITS can override.
  perList: 500,
} as const;

export const itemNameSchema = nameSchema(
  () => i18n._({ id: "Enter a name." }),
  itemLimits.name,
);

export const itemNoteSchema = z
  .string()
  .refine((value) => Array.from(value).length <= itemLimits.note, {
    error: () =>
      i18n._({
        id: "Note is too long (at most {max} characters)",
        values: { max: itemLimits.note },
      }),
  })
  .transform((value) => (value === "" ? null : value));

const quantitySchema = z
  .int()
  .min(itemLimits.quantity.min)
  .max(itemLimits.quantity.max);
const priceSchema = z.int().min(itemLimits.price.min).max(itemLimits.price.max);

// The fields of an item on a list and on a template.
export const itemShape = {
  id: z.uuid(),
  name: z.string(),
  quantity: z.int().nullable(),
  unitId: z.uuid().nullable(),
  // The name of a deleted unit, kept as text; the unit's name wins over it.
  unitLabel: z.string().nullable(),
  price: z.int().nullable(),
  categoryId: z.uuid().nullable(),
  note: z.string().nullable(),
};

export const listItemSchema = z.object({
  ...itemShape,
  checkedAt: z.iso.datetime().nullable(),
  // Who checked it; null when it isn't checked, or when nobody knows.
  checkedBy: z.uuid().nullable(),
});

// The editable fields; null clears one.
export const itemFields = {
  name: itemNameSchema,
  quantity: quantitySchema.nullable().optional(),
  unitId: z.uuid().nullable().optional(),
  price: priceSchema.nullable().optional(),
  categoryId: z.uuid().nullable().optional(),
  note: itemNoteSchema.nullable().optional(),
};

// Undo sends every field back, checkedAt and checkedBy included.
export const createItemSchema = z.object({
  // Lowercase, as the database gives an ID back: a capital would not match.
  id: z.uuid().toLowerCase(),
  ...itemFields,
  // Absent is null: the API writes none.
  unitLabel: nameSchema(
    () => i18n._({ id: "Enter a unit label." }),
    itemLimits.unitLabel,
  )
    .nullable()
    .optional(),
  checkedAt: z.iso.datetime().nullable().optional(),
  // Absent is the user who adds the item; null is nobody known.
  checkedBy: z.uuid().toLowerCase().nullable().optional(),
});

// noteBase is no field to save: the note as it was last answered, which `note`
// may replace only while the item still has it (LST-7.3).
export const noteBaseSchema = z.string().nullable().optional();
export const changesAField = (body: object) =>
  Object.keys(body).some((key) => key !== "noteBase");
export const noteBaseHasNote = (body: {
  note?: string | null | undefined;
  noteBase?: string | null | undefined;
}) => body.noteBase === undefined || body.note !== undefined;

export const updateItemSchema = z
  .object({
    ...itemFields,
    name: itemNameSchema.optional(),
    checked: z.boolean().optional(),
    noteBase: noteBaseSchema,
  })
  .refine(changesAField, { error: "Send at least one field" })
  .refine(noteBaseHasNote, { error: "Send a note with noteBase" });

export const createItemsSchema = z.object({
  items: z
    .array(createItemSchema)
    .min(1)
    .max(itemLimits.perList)
    .refine((items) => new Set(items.map((i) => i.id)).size === items.length, {
      error: "Item IDs must be distinct",
    }),
});

// "Put all back" and its Undo: each item's new checkedAt.
export const checkItemsSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.uuid().toLowerCase(),
        checkedAt: z.iso.datetime().nullable(),
      }),
    )
    .min(1)
    .max(itemLimits.perList)
    .refine((items) => new Set(items.map((i) => i.id)).size === items.length, {
      error: "Item IDs must be distinct",
    }),
});

export const increaseItemSchema = z.object({ by: quantitySchema });

export type ListItem = z.infer<typeof listItemSchema>;
export type CreateItem = z.infer<typeof createItemSchema>;
export type UpdateItem = z.infer<typeof updateItemSchema>;
export type CreateItems = z.infer<typeof createItemsSchema>;
export type IncreaseItem = z.infer<typeof increaseItemSchema>;
export type CheckItems = z.infer<typeof checkItemsSchema>;

// unitNames: unit ID to name, from the catalog.
export function unitText(
  item: Pick<ListItem, "unitId" | "unitLabel">,
  unitNames: ReadonlyMap<string, string>,
): string {
  return (
    (item.unitId === null ? undefined : unitNames.get(item.unitId)) ??
    item.unitLabel ??
    ""
  );
}
