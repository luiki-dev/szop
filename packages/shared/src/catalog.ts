// Purpose: the shape of the catalog (categories, products, units) between the
// API and the browser.
// Logic: checks a product, a category or a unit to create or change (a change
// must name at least one field), a new order of sibling categories and a saved
// order of the categories (its name, its positions), and walks the categories
// in the order they are shown, parents before children; a saved order's
// positions replace the current ones, and a level is renumbered.
// Exports: the schemas and their types, `productLimits`, `categoryLimits`,
// `unitLimits`, `orderCategories` with `OrderedCategory`, and
// `withSavedOrder`, `levelPositions`, `categoryOrderLimits` and the saved
// orders' schemas, and the answers about the starting catalog's language
// (`startingLanguageSchema`, `startingChangedSchema`). The API checks
// requests and answers with them, and the web application reads them.

import { z } from "zod";
import { categoryIconSchema } from "./category-icons.ts";
import { currencySchema } from "./currencies.ts";
import { itemLimits } from "./items.ts";
import { languageSchema } from "./languages.ts";
import { i18n } from "./messages.ts";
import { compareNames, nameSchema } from "./names.ts";

// The body of GET /api/catalog (PH-15a spec): the seed catalog, flattened.
// A category's parentId is null at the top level; position is its index
// among its siblings. A category's icon is the one the user chose, and
// startingIcon the one it came with; either may be missing. A product's
// categoryId and unitId are null when it has no category or no unit. Names are
// 1 to 100 characters.
export const catalogCategorySchema = z.object({
  id: z.string(),
  parentId: z.string().nullable(),
  position: z.number().int().min(0),
  name: z.string().min(1).max(100),
  icon: categoryIconSchema.nullish(),
  startingIcon: categoryIconSchema.nullish(),
});

export const catalogProductSchema = z.object({
  id: z.string(),
  name: z.string().min(1).max(100),
  categoryId: z.string().nullable(),
  unitId: z.string().nullable(),
  price: z.int().min(itemLimits.price.min).max(itemLimits.price.max).nullable(),
});

// step: how much - and + change a quantity, in thousandths of the unit.
export const catalogUnitSchema = z.object({
  id: z.string(),
  name: z.string().min(1).max(100),
  step: z.int().min(1),
});

export const catalogSchema = z.object({
  categories: z.array(catalogCategorySchema),
  products: z.array(catalogProductSchema),
  units: z.array(catalogUnitSchema),
});

// timesListed: product ID to the number of items with its name on the user's
// lists, only where above 0. currency: what the workspace's prices are in.
export const catalogResponseSchema = catalogSchema.extend({
  timesListed: z.record(z.string(), z.int()),
  currency: currencySchema,
});

export const productLimits = {
  name: 100,
  perWorkspace: 2000,
  price: itemLimits.price,
} as const;

// What a change of the starting catalog's language would do: the language most
// of the names to change are in, and how many there are (LNG-4.2).
export const startingLanguageSchema = z.object({
  from: languageSchema,
  count: z.int().min(1),
});

export type StartingLanguage = z.infer<typeof startingLanguageSchema>;

// How many names a change of that language changed (LNG-4.6).
export const startingChangedSchema = z.object({ changed: z.int().min(0) });

const productFields = {
  name: nameSchema(() => i18n._({ id: "Enter a name." }), productLimits.name),
  categoryId: z.uuid().nullable(),
  unitId: z.uuid().nullable(),
  price: z
    .int()
    .min(productLimits.price.min)
    .max(productLimits.price.max)
    .nullable(),
};

export const createProductSchema = z.object({
  id: z.uuid(),
  name: productFields.name,
  categoryId: productFields.categoryId.default(null),
  unitId: productFields.unitId.default(null),
  price: productFields.price.default(null),
});

// A field left out stays as it is, so none has a default.
export const updateProductSchema = z
  .object({
    name: productFields.name.optional(),
    categoryId: productFields.categoryId.optional(),
    unitId: productFields.unitId.optional(),
    price: productFields.price.optional(),
  })
  .refine((body) => Object.keys(body).length > 0, {
    error: "Send at least one field",
  });

export const categoryLimits = {
  name: 100,
  perWorkspace: 300,
  depth: 5,
} as const;
export const unitLimits = { name: 100, perWorkspace: 50 } as const;

const categoryName = nameSchema(
  () => i18n._({ id: "Enter a name." }),
  categoryLimits.name,
);

export const createCategorySchema = z.object({
  id: z.uuid().toLowerCase(),
  name: categoryName,
  parentId: z.uuid().toLowerCase().nullable(),
  icon: categoryIconSchema.nullish(),
});

export const updateCategorySchema = z
  .object({
    name: categoryName.optional(),
    parentId: z.uuid().toLowerCase().nullable().optional(),
    // null: back to the default icon.
    icon: categoryIconSchema.nullable().optional(),
  })
  .refine((body) => Object.keys(body).length > 0, {
    error: "Send at least one field",
  });

// ids: the parent's children in their new order (null: the top level).
export const orderCategoriesSchema = z.object({
  parentId: z.uuid().toLowerCase().nullable(),
  ids: z
    .array(z.uuid().toLowerCase())
    .min(1)
    .max(categoryLimits.perWorkspace)
    .refine((ids) => new Set(ids).size === ids.length, {
      error: "Category IDs must be distinct",
    }),
});

const unitName = nameSchema(
  () => i18n._({ id: "Enter a name." }),
  unitLimits.name,
);
// Up to the largest quantity, as the database's check says.
const unitStep = z.int().min(1).max(itemLimits.quantity.max);

export const createUnitSchema = z.object({
  id: z.uuid().toLowerCase(),
  name: unitName,
  step: unitStep,
});

export const updateUnitSchema = z
  .object({ name: unitName.optional(), step: unitStep.optional() })
  .refine((body) => Object.keys(body).length > 0, {
    error: "Send at least one field",
  });

export type CatalogCategory = z.infer<typeof catalogCategorySchema>;
export type CatalogProduct = z.infer<typeof catalogProductSchema>;
export type CatalogUnit = z.infer<typeof catalogUnitSchema>;
export type Catalog = z.infer<typeof catalogSchema>;
export type CatalogResponse = z.infer<typeof catalogResponseSchema>;
export type CreateProduct = z.infer<typeof createProductSchema>;
export type UpdateProduct = z.infer<typeof updateProductSchema>;
export type CreateCategory = z.infer<typeof createCategorySchema>;
export type UpdateCategory = z.infer<typeof updateCategorySchema>;
export type OrderCategories = z.infer<typeof orderCategoriesSchema>;
export type CreateUnit = z.infer<typeof createUnitSchema>;
export type UpdateUnit = z.infer<typeof updateUnitSchema>;

export type OrderedCategory = CatalogCategory & { depth: number };

// The categories in walking order (ORD-2.1, ORD-3.1): siblings by position,
// then by name, and each category directly followed by its own subtree
// (depth first). depth is the number of ancestors. The input order does not
// matter. Broken input still ends: a category whose parentId names no
// category is treated as top-level, and categories reachable only through a
// cycle are dropped.
export function orderCategories(
  categories: readonly CatalogCategory[],
): OrderedCategory[] {
  const ids = new Set(categories.map((c) => c.id));
  const children = new Map<string | null, CatalogCategory[]>();
  for (const category of categories) {
    const key =
      category.parentId !== null && ids.has(category.parentId)
        ? category.parentId
        : null;
    const group = children.get(key);
    if (group) group.push(category);
    else children.set(key, [category]);
  }
  for (const group of children.values()) {
    group.sort(
      (a, b) => a.position - b.position || compareNames(a.name, b.name),
    );
  }

  const ordered: OrderedCategory[] = [];
  const walk = (parent: string | null, depth: number) => {
    for (const category of children.get(parent) ?? []) {
      ordered.push({ ...category, depth });
      walk(category.id, depth + 1);
    }
  };
  walk(null, 0);
  return ordered;
}

// CAT-4.2: puts a saved order on the categories: a saved category takes its
// saved position, the others go after them in today's order. A null leaves the
// order as it is. Pass the result to `orderCategories`.
export function withSavedOrder(
  categories: readonly CatalogCategory[],
  positions: Readonly<Record<string, number>> | null,
): CatalogCategory[] {
  if (positions === null) return [...categories];
  return categories.map((c) => ({
    ...c,
    position: positions[c.id] ?? 1_000_000 + c.position,
  }));
}

// Each level renumbered 0 to n-1 in `orderCategories`' order: what "Load"
// sends to make a saved order the current one.
export function levelPositions(
  categories: readonly CatalogCategory[],
): { id: string; position: number }[] {
  const next = new Map<string | null, number>();
  return orderCategories(categories).map(({ id, parentId }) => {
    const level = categories.some((c) => c.id === parentId) ? parentId : null;
    const position = next.get(level) ?? 0;
    next.set(level, position + 1);
    return { id, position };
  });
}

export const categoryOrderLimits = { name: 100, perWorkspace: 100 } as const;

// A saved order of categories, with how many lists and templates use it.
export const categoryOrderSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  listCount: z.int().min(0),
  templateCount: z.int().min(0),
});

export const categoryOrdersResponseSchema = z.object({
  orders: z.array(categoryOrderSchema),
});

// One saved order with its positions, as the positions PUT takes them.
export const categoryOrderPositionsSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  positions: z.array(z.object({ id: z.uuid(), position: z.int().min(0) })),
});

export const createCategoryOrderSchema = z.object({
  id: z.uuid(),
  name: nameSchema(
    () => i18n._({ id: "Enter a name." }),
    categoryOrderLimits.name,
  ),
});

// overwrite: save the current order over this one.
export const updateCategoryOrderSchema = z
  .object({
    name: nameSchema(
      () => i18n._({ id: "Enter a name." }),
      categoryOrderLimits.name,
    ).optional(),
    overwrite: z.literal(true).optional(),
  })
  .refine((body) => Object.keys(body).length > 0, {
    error: "Send at least one field",
  });

export const categoryPositionsSchema = z.object({
  positions: z
    .array(z.object({ id: z.uuid(), position: z.int().min(0) }))
    .min(1)
    .max(categoryLimits.perWorkspace)
    .refine((xs) => new Set(xs.map((x) => x.id)).size === xs.length, {
      error: "Category IDs must be distinct",
    }),
});

export type CategoryOrdersResponse = z.infer<
  typeof categoryOrdersResponseSchema
>;
export type CategoryOrderPositions = z.infer<
  typeof categoryOrderPositionsSchema
>;
export type CategoryOrder = z.infer<typeof categoryOrderSchema>;
export type CreateCategoryOrder = z.infer<typeof createCategoryOrderSchema>;
export type UpdateCategoryOrder = z.infer<typeof updateCategoryOrderSchema>;
export type CategoryPositions = z.infer<typeof categoryPositionsSchema>;
