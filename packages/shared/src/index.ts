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
  catalogResponseSchema,
  productLimits,
  categoryLimits,
  unitLimits,
  createProductSchema,
  updateProductSchema,
  createCategorySchema,
  updateCategorySchema,
  orderCategoriesSchema,
  createUnitSchema,
  updateUnitSchema,
  orderCategories,
  withSavedOrder,
  levelPositions,
  categoryOrderLimits,
  categoryOrderSchema,
  categoryOrderPositionsSchema,
  categoryOrdersResponseSchema,
  createCategoryOrderSchema,
  updateCategoryOrderSchema,
  categoryPositionsSchema,
  type CategoryOrder,
  type CategoryOrderPositions,
  type CategoryOrdersResponse,
  type CreateCategoryOrder,
  type UpdateCategoryOrder,
  type CategoryPositions,
  type Catalog,
  type CreateCategory,
  type UpdateCategory,
  type OrderCategories,
  type CreateUnit,
  type UpdateUnit,
  type CatalogResponse,
  type CreateProduct,
  type UpdateProduct,
  type CatalogCategory,
  type CatalogProduct,
  type CatalogUnit,
  type OrderedCategory,
} from "./catalog.ts";
export {
  currencies,
  currencySchema,
  defaultCurrency,
  updateWorkspaceSchema,
  type CurrencyCode,
} from "./currencies.ts";
export {
  languages,
  languageSchema,
  matchLanguage,
  updateLanguageSchema,
  type Language,
} from "./languages.ts";
export { setMessages, type Message } from "./messages.ts";
export { compareNames, sameNameKey } from "./names.ts";
export { stepOf, increased } from "./step.ts";
export { uuidv7 } from "./uuid.ts";
export {
  listNameSchema,
  listSchema,
  listsResponseSchema,
  createListSchema,
  updateListSchema,
  listWithItemsSchema,
  deleteListsSchema,
  listIdsSchema,
  archiveListsSchema,
  setCategoryOrderSchema,
  categoryOrderRefSchema,
  type List,
  type ListWithItems,
  type UpdateList,
  type CreateList,
  type DeleteLists,
  type ListIds,
  type ArchiveLists,
  type SetCategoryOrder,
  type CategoryOrderRef,
} from "./lists.ts";
export {
  itemLimits,
  itemNameSchema,
  itemNoteSchema,
  listItemSchema,
  itemShape,
  itemFields,
  createItemSchema,
  updateItemSchema,
  createItemsSchema,
  increaseItemSchema,
  checkItemsSchema,
  unitText,
  type ListItem,
  type CreateItem,
  type UpdateItem,
  type CreateItems,
  type IncreaseItem,
  type CheckItems,
} from "./items.ts";
export {
  templateSchema,
  templateWithItemsSchema,
  templateItemSchema,
  createTemplateSchema,
  updateTemplateSchema,
  createTemplateItemSchema,
  createTemplateItemsSchema,
  templatesResponseSchema,
  updateTemplateItemSchema,
  deleteTemplatesSchema,
  templateLimits,
  type Template,
  type TemplateWithItems,
  type CreateTemplate,
  type UpdateTemplate,
} from "./templates.ts";
export {
  depthOf,
  heightOf,
  subtreeOf,
  moveRefusal,
  createRefusal,
} from "./tree.ts";
export { haulAmounts } from "./haul.ts";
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
  newPasswordSchema,
  registrationSchema,
  forgotPasswordSchema,
  resetLinkSchema,
  resetPasswordSchema,
  changePasswordSchema,
  deleteAccountSchema,
  updateAccountSchema,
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
