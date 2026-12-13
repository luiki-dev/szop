// Purpose: the entry point of the shared package: everything that both the API
// and the web application import from @szop/shared.
// Logic: none; it only re-exports the other files.
// Exports: the schemas, types and rules of all the files in this folder.

export { healthSchema, type Health } from "./health.ts";
export { apiErrorSchema, type ApiError } from "./api-error.ts";
export {
  catalogCategorySchema,
  catalogProductSchema,
  catalogUnitSchema,
  catalogSchema,
  orderCategories,
  type Catalog,
  type CatalogCategory,
  type CatalogProduct,
  type CatalogUnit,
  type OrderedCategory,
} from "./catalog.ts";
export { compareNames, sameNameKey } from "./names.ts";
export { uuidv7 } from "./uuid.ts";
export {
  listNameSchema,
  listSchema,
  listsResponseSchema,
  createListSchema,
  updateListSchema,
  listWithItemsSchema,
  deleteListsSchema,
  type List,
  type ListWithItems,
  type UpdateList,
  type CreateList,
  type DeleteLists,
} from "./lists.ts";
export {
  itemLimits,
  itemNameSchema,
  itemNoteSchema,
  listItemSchema,
  createItemSchema,
  updateItemSchema,
  type ListItem,
  type CreateItem,
  type UpdateItem,
} from "./items.ts";
export {
  parseAmount,
  formatQuantity,
  formatPrice,
  formatAmountInput,
  lineTotal,
  type ParsedAmount,
} from "./amounts.ts";
export { itemCards, haulItems, type ItemCard } from "./item-order.ts";
export {
  displayNameSchema,
  passwordLimits,
  registrationSchema,
  type Registration,
} from "./accounts.ts";
export {
  importSummarySchema,
  importListsSchema,
  importedSchema,
  discardListsSchema,
  discardedSchema,
  type ImportSummary,
  type ImportLists,
} from "./import.ts";
