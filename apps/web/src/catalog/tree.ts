// Purpose: turns the flat catalog from the API into a tree that can be shown.
// Logic: nests the categories and counts the products in each, subcategories
// included.
// Exports: `buildCatalogTree`, the type `CatalogNode`, `allCategoryIds` (to
// open everything), `pluralize` (a count with its word) and `priceLabel` (a
// product's price and unit), used by the catalog's page, tree and search and
// by the category picker, the add bar's suggestions and the catalog browser.

import {
  compareNames,
  formatPrice,
  type CurrencyCode,
  orderCategories,
  type Catalog,
  type CatalogCategory,
  type CatalogProduct,
} from "@szop/shared";

// One category of the tree with what the page shows under it. productCount
// is over the whole subtree, what the count pill says.
export interface CatalogNode {
  category: CatalogCategory;
  depth: number;
  products: CatalogProduct[];
  children: CatalogNode[];
  productCount: number;
}

// The tree the page shows: categories in the store's order (orderCategories),
// each with its own products sorted by name. A product with no category, or
// one the catalog lacks, is in the last group, "No category", which exists
// only when it has one.
export function buildCatalogTree(catalog: Catalog): CatalogNode[] {
  // A product with no category lands under the key null, which no category
  // looks up.
  const productsOf = new Map<string | null, CatalogProduct[]>();
  for (const product of catalog.products) {
    const group = productsOf.get(product.categoryId);
    if (group) group.push(product);
    else productsOf.set(product.categoryId, [product]);
  }

  // orderCategories is depth-first, so a category's parent is the last
  // category seen one level up.
  const roots: CatalogNode[] = [];
  // Stryker disable next-line ArrayDeclaration: each entry is set before it is read: a parent is always seen first
  const parents: CatalogNode[] = [];
  const all: { node: CatalogNode; parent: CatalogNode | undefined }[] = [];
  for (const { depth, ...category } of orderCategories(catalog.categories)) {
    const node: CatalogNode = {
      category,
      depth,
      products: (productsOf.get(category.id) ?? []).toSorted((a, b) =>
        compareNames(a.name, b.name),
      ),
      children: [],
      productCount: 0,
    };
    // A root (depth 0) reads parents[-1], which is undefined.
    const parent = parents[depth - 1];
    if (parent) parent.children.push(node);
    else roots.push(node);
    parents[depth] = node;
    all.push({ node, parent });
  }

  // Children come after their parent in `all`, so going backwards finishes
  // each subtree before it is added to its parent.
  for (const { node, parent } of all.toReversed()) {
    node.productCount += node.products.length;
    if (parent) parent.productCount += node.productCount;
  }

  // What no category took (no category, or one that is not in the catalog).
  const known = new Set(catalog.categories.map((category) => category.id));
  const loose = catalog.products
    .filter(
      (product) =>
        product.categoryId === null || !known.has(product.categoryId),
    )
    .toSorted((a, b) => compareNames(a.name, b.name));
  if (loose.length > 0) {
    roots.push({
      category: {
        id: "none",
        parentId: null,
        position: 0,
        name: "No category",
      },
      depth: 0,
      products: loose,
      children: [],
      productCount: loose.length,
    });
  }
  return roots;
}

// Every category ID in the nodes, at every level: "Expand all".
export function allCategoryIds(nodes: readonly CatalogNode[]): Set<string> {
  const ids = new Set<string>();
  const visit = (list: readonly CatalogNode[]) => {
    for (const node of list) {
      ids.add(node.category.id);
      visit(node.children);
    }
  };
  visit(nodes);
  return ids;
}

export function pluralize(count: number, one: string, many: string): string {
  return `${String(count)} ${count === 1 ? one : many}`;
}

// What a product shows at the right of its name: the price and the unit
// ("1.29 / l" with the currency's symbol), the price, the unit or "".
export function priceLabel(
  product: CatalogProduct,
  unitNames: ReadonlyMap<string, string>,
  currency: CurrencyCode,
): string {
  const unit =
    product.unitId === null ? undefined : unitNames.get(product.unitId);
  const price =
    product.price === null ? undefined : formatPrice(product.price, currency);
  return price !== undefined && unit !== undefined
    ? `${price} / ${unit}`
    : (price ?? unit ?? "");
}
