# Task 8 report: the web's data hooks

Status: DONE.

## What
- `apps/web/src/api/client.ts`: `createCategory`, `updateCategory`, `orderCategories` (PUT; `send` gained "PUT"), `deleteCategory` (404 ok), `getCategoryUsage`, `createUnit`, `updateUnit`, `deleteUnit` (404 ok), `checkItems`.
- `catalog/use-categories.ts`: `useSaveCategory`, `useReorderCategories(parentId)`, `useRemoveCategory`, `useCategoryUsage(id)`; one scope `categories`.
- `catalog/use-units.ts`: `useSaveUnit`, `useRemoveUnit`; units sorted with `compareNames`; delete invalidates `["lists"]`.
- `lists/items/use-check-items.ts`: `useCheckItems(listId)`.
- Tests beside each (22 cases). MSW handlers inline in the tests, as `use-products.test.tsx` does.

## RED
`npx vitest run src/catalog/use-categories.test.tsx src/catalog/use-units.test.tsx src/lists/items/use-check-items.test.tsx`
→ `Failed to resolve import "./use-check-items.ts"` (and the other two): `Test Files 3 failed (3), no tests`.

## GREEN
Same command: 22 tests pass (13 + 7 + 2) after one test fix (the order_stale test needs a catalog observer, `useCatalog`, for the refetch to run). Full web suite: 73 files, 1118 tests pass. `pnpm typecheck` and eslint on the touched files: clean.

## Calls (log 68 to 74)
Reorder failure toast reads "The order wasn't saved. …" (existing `showNotSaved` builds from a name); `order_stale` shows the server's message. No toast in `useCheckItems`, `useSaveCategory`, `useSaveUnit`.

## Concerns
None. Not tested: `useCategoryUsage` error path; `client.ts` functions are covered only through the hooks.
