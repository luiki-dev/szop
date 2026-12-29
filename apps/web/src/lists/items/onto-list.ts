// Purpose: takes a product's category, unit and price from one catalog to
// another: from mine to a list, and from a list's item back to mine.
// Logic: on somebody else's list the category and the unit are found by name,
// never by ID, for starting catalogs share their IDs; on my own they stay. A
// price goes along only in the same currency.
// Exports: `ontoList` and `intoCatalog`.

import {
  categoryMatcher,
  unitMatcher,
  type Catalog,
  type CatalogProduct,
  type CatalogResponse,
  type ListWithItems,
} from "@szop/shared";

type Values = Pick<CatalogProduct, "categoryId" | "unitId" | "price">;
// `catalog` is the list's owner's, or null when the list is mine.
export type ListCatalog = Pick<ListWithItems, "catalog" | "currency">;
type Names = Pick<Catalog, "categories" | "units">;

const found = (values: Values, from: Names, to: Names, price: boolean) => ({
  categoryId: categoryMatcher(
    from.categories,
    to.categories,
  )(values.categoryId),
  unitId: unitMatcher(from.units, to.units)(values.unitId),
  price: price ? values.price : null,
});

export function ontoList(
  product: Values,
  own: CatalogResponse,
  list: ListCatalog,
): Values {
  const same = own.currency === list.currency;
  if (list.catalog) return found(product, own, list.catalog, same);
  const { categoryId, unitId, price } = product;
  return { categoryId, unitId, price: same ? price : null };
}

export function intoCatalog(
  item: Values,
  own: CatalogResponse,
  list: ListCatalog,
): Values {
  const same = own.currency === list.currency;
  if (list.catalog) return found(item, list.catalog, own, same);
  const { categoryId, unitId, price } = item;
  return { categoryId, unitId, price: same ? price : null };
}
