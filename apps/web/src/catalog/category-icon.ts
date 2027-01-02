// Purpose: which icon a category shows.
// Logic: the first of the icon the user chose, the starting one, the parent's
// result and the neutral one.
// Exports: `iconsOf`, the icon of every category by its ID, `iconAt`, what an
// item of a category shows, and `defaultIconOf`, what a category shows without
// its own, for the category form.

import {
  neutralIcon,
  type CatalogCategory,
  type CategoryIcon,
} from "@szop/shared";

type Inherits = Pick<CatalogCategory, "parentId" | "startingIcon">;

function resolve(
  category: Inherits & Pick<CatalogCategory, "icon">,
  byId: ReadonlyMap<string, CatalogCategory>,
): CategoryIcon {
  const own = category.icon ?? category.startingIcon;
  if (own) return own;
  const parent =
    category.parentId === null ? undefined : byId.get(category.parentId);
  return parent ? resolve(parent, byId) : neutralIcon;
}

const byIds = (categories: readonly CatalogCategory[]) =>
  new Map(categories.map((category) => [category.id, category]));

export function iconsOf(
  categories: readonly CatalogCategory[],
): ReadonlyMap<string, CategoryIcon> {
  const byId = byIds(categories);
  return new Map(categories.map((one) => [one.id, resolve(one, byId)]));
}

// An item's picture: its category's, or the neutral one in greyscale without
// one.
export function iconAt(
  icons: ReadonlyMap<string, CategoryIcon>,
  categoryId: string | null,
): { icon: CategoryIcon; muted: boolean } {
  // Stryker disable next-line StringLiteral: no category has either text as its ID
  const icon = icons.get(categoryId ?? "");
  return { icon: icon ?? neutralIcon, muted: !icon };
}

// `category` may be one not saved yet, with the parent chosen for it.
export function defaultIconOf(
  category: Inherits,
  categories: readonly CatalogCategory[],
): CategoryIcon {
  const { parentId, startingIcon } = category;
  return resolve({ parentId, startingIcon }, byIds(categories));
}
