# Log: archive, categories orders and templates (PH-25 + PH-54 + PH-28)

Sections 4.1 to 4.3 of [the spec](../2026-12-20-PH-25-archive-orders-templates.md).

## 4.1 Decided alone

1. ✖️ Templates as rows of `lists` with a kind, proposed to save code, were turned down by the owner at the approval: templates have tables of their own, `templates` and `template_items` (key decision 17). The cost: item code exists twice on the server, and the editor's hooks are separate from the list's.
2. List rows gain `itemCount` and `checkedCount` from `GET /api/lists`: today's rows carry no counts, and the mockup, the Templates page and "From template" need them (spec 1.4 point 2).
3. A saved order's unknown categories rank after the known ones of their level, by `1_000_000 + position`, then the name (spec 2.2).
4. The spec's critical review (a builder's questions on Sonnet 5.5, a restatement of parts 1 and 2 on Opus 5.5) settled, before the approval: archived lists count against the 200 lists; bulk archive skips templates and never re-stamps a date; `DELETE` reads; check routes refuse a template with 404; a copy's repeated ID copies nothing twice; `updateList` compares with `IS DISTINCT FROM`; `errors.ts` passes a route's own code; the import keeps archived lists archived, numbers a clashing template name, and asks a guest with only own products; bulk ids 1 to 100 as delete; one list scope for every item change with `othersWait` keyed on the item; the Server dialog gains Redis (spec 1.4 points 3 to 8, 2.2 to 2.5).
5. A category moved to another parent keeps its saved rank among its new siblings: storing the parent with each saved position would cost a column and a comparison for a case the user rarely meets; if wrong, the moved category sits at an odd place until the order is saved again.
6. `createListSchema`'s "at most one of `sourceListId`, `templateId`" is a `refine` on the object, so the schema is no longer a plain object (no `.extend` or `.omit` on it). `archiveListsSchema` compares each `archivedAt` with the clock at parse time, with no tolerance for a skewed client clock; a client sends a past time, so a small skew only matters for "now".
7. `items.ts` exports `itemShape` (a list item's fields) and `itemFields` (the editable fields), so `templates.ts` builds `templateItemSchema` and `updateTemplateItemSchema` from the same fields; `createTemplateItemSchema` is `createItemSchema.omit({ checkedAt })`.
15. `template_items` gets the index `template_items_workspace_id_template_id_idx`, which 2.1 does not name, as `list_items` has `list_items_workspace_id_list_id_idx`: a template's items are always read by their template.
16. `updateList` reads the list back through `findList` after its update, so the answer carries the counts: one more query per change, on a small table.
21. a copy's new item IDs end at now (`uuidv7(Date.now() - n + i)`), where the import's start at now: read by ID, the copy keeps the source's order, and an item the user adds right after the copy still sorts last.
22. `POST /api/lists` inserts the list first and copies only when it was created; the source is read in the same transaction by a query limited to the workspace, archived or not (the `"read"` of 2.3), not through `requireListAccess`, which would read the workspace a second time. A missing or foreign source answers 404 and rolls the new list back; a repeated ID answers the stored list even when the source is gone since.
23. `ClientError(status, code, message)` in `errors.ts` is 2.2's pass-through: the handler keeps its code for any 4xx; `list_archived` and the copy's 404 use it.
24. `PATCH /api/lists/:id` with an unknown or foreign `categoryOrderId` answers 404, the foreign key's 23503 caught in `updateList`, instead of a 500; 2.3's table names 200 and 404.
25. `PATCH { archived: true }` on an archived list is a write, so 409 `list_archived`; `updateList` also archives with `coalesce(archived_at, now())`, so a date is never re-stamped even past the guard.
26. `requireListAccess`'s mode is a required parameter, so every caller chooses `"read"` or `"write"`.
27. the item routes keep checking access before their write's transaction, as today: a list archived between the check and the write takes that one write. Moving the check into each transaction would touch every route for a window of milliseconds; if wrong, an item changes on a list archived at the same instant.
32. `GET /api/templates` answers `{ templates }` (`templatesResponseSchema`), without the lists' `hasWorkspace`, and 401 [Unauthorized] without a session, as 2.3 says of every address; a user with no workspace gets an empty list and no workspace is made. Task 11 and 12 read this shape.
33. `Limits` gains `templates` (default `templateLimits.perWorkspace`, 100), so `LIMITS` and the tests can lower it as they do `lists`; a template's items use `itemsPerList`, the same 500 ([LIM-1.2](../../requirements/LIM-limits.md#lim-1)).
34. `GET /api/templates/:id` answers `categoryOrder: null`, as `GET /api/lists/:id` does until the saved orders come in task 5.
35. A deleted unit leaves its template items with `unit_id` null and the unit's name in `unit_label`, as on list items: the unit route writes the name onto `template_items` too, before the delete, and 4.3 point 19 asks for "without a unit", which this satisfies. **Problem if wrong:** a template item loses the text of a deleted unit.
42. `GET /api/catalog/orders` answers `{ orders }` (`categoryOrdersResponseSchema`), as `GET /api/templates` answers `{ templates }`; the schema is added to `packages/shared/src/catalog.ts`. Tasks 11 and 13 read this shape.
43. `Limits` gains `categoryOrders` (default `categoryOrderLimits.perWorkspace`, 100) and `checkCategoryOrderQuota` is added, as for templates (point 33), so the tests can lower it.
44. `POST /api/lists/category-order` reads `setCategoryOrderSchema` (`{ ids, categoryOrderId: uuid | null }`), added to `packages/shared/src/lists.ts`: 2.2 named the body but task 1 left the schema out. With no workspace the call is 204 for a null order and 404 for any other.
45. `PATCH /api/catalog/orders/:id` always sets `updated_at`, also for `overwrite` alone, so the order shows it was saved over.
46. The summary of `packages/shared/src/catalog.ts` now names the saved orders (4.3 point 14, ✅ fixed in this commit).
55. Task 6: `POST /api/import` answers `imported` = the lists copied plus the templates copied. 2.2 leaves `importedSchema` as it was, and a template-only import would otherwise answer 0. If wrong: the import page (task 14) words its result from a sum where it wanted lists only.
56. Task 6: the refusals over the templates' and products' limits use the quota checks' own messages (the limit named, without "Nothing was imported"), a template's items are refused with a message like the lists' and are held to `limits.itemsPerList`, as the templates routes do. [ACC-4.5](../../requirements/ACC-accounts-and-guest-mode.md#acc-4) asks only that the limit be said. If wrong: a message reworded in task 14's text.
57. Task 6: a renamed template's base name is cut so the name with " N" stays within 100 characters, since the `templates_name_check` would otherwise refuse the insert with a 500.

## 4.2 Deviations

8. `categoryOrderRefSchema` (`{ id, name, positions }`), which 2.2 gives inline for `listWithItemsSchema.categoryOrder`, is a named export of `lists.ts`, so `templateWithItemsSchema` reuses it ("as on a list").
9. An empty `listIds` is valid now, as 2.2 says, so `import.test.ts` (API) no longer expects a 400 for it; its helpers add `templateIds: []`. The import route still reads `listIds` only; with an empty choice it is task 6's to handle.
17. `category_order_positions` also has `created_at` and `updated_at`, which 2.1 does not list: every table has them ([ADR 0057](../../decisions/0057-guests-first-list-phase-details.md), decision 14) and `schema.test.ts` checks it. Its key `(workspace_id, order_id, category_id)` has no `id`, so the schema test's workspace-key check names that key for this table alone.
28. LST-3.4's "save as template" of an archived list is not tested in task 3: the template routes come in task 4, whose TPL-1.2 step covers an archived source.
29. `quotas.ts` is not changed: `checkListQuota` already counts every list, archived ones included (LIM-1.1), and a copy needs no item check, since its source holds at most the item limit.
36. `packages/shared/src/templates.ts` gains `createTemplateItemsSchema` (the batch, as `createItemsSchema` without the check) and `templatesResponseSchema`, which task 1 left out (2.2 names the item create schemas but not the batch or the list's answer).
37. `errors.ts` is not changed: `ClientError` already passes a route's own code through, and a taken name is answered by the templates routes from `isNameTaken`, which now knows `templates_workspace_id_name_key`. `quotas.ts` gains `checkTemplateQuota` and `checkTemplateItemQuota`, which 2.3 names and task 3 did not need.
47. The saved orders' routes have the session hook as `preHandler`, as the category routes do, so a bad body is 400 before a missing session is 401; the 401 test sends valid bodies.

## 4.3 Findings

10. Task 1, 🟠 Important: **Problem:** `categoryOrderSchema`, `createCategoryOrderSchema`, `updateCategoryOrderSchema`, `categoryPositionsSchema` and `categoryOrderLimits`, required by spec 2.2 and consumed by task 5, were missing, with no deviation logged. ✅ Fixed in 71dfda2b.
11. Task 1, ⚪ Minor: the Exports summary line of `packages/shared/src/items.ts` was not wrapped as the others. ✅ Fixed in 71dfda2b.
12. Task 1, ⚪ Minor: **Problem:** an empty `listIds`, valid since 4.2 point 9, reaches `readGuestLists` unguarded in `apps/api/src/import/routes.ts`. ⏳ Carried to task 6, which rewrites the route.
13. Task 1, ⚪ Minor: `levelPositions` scans the categories once per category (O(n²)). ✖️ Dropped: at most 300 categories, so the cost is negligible.
14. Task 1, ⚪ Minor: **Problem:** the summary of `packages/shared/src/catalog.ts` does not mention the saved orders' schemas, against [`file-summaries.md`](../../../.claude/rules/file-summaries.md). ⏳ Carried to task 5.
18. Task 2, ⚪ Minor: **Problem:** the "Hand-edited migrations" section of [`drizzle.md`](../../development/tools/drizzle.md) does not name `0009`'s four hand-written set-null keys, so a regeneration could drop them unnoticed by a reader. ⏳ Carried to task 16.
19. Task 2, ⚪ Minor: **Problem:** the set-null key from `template_items` to `units` has no test; only the category key is covered. ⏳ Carried to task 4, which tests the template items.
20. Task 2, ⚪ Minor: no index backs the reverse lookups of the new foreign keys (a deleted saved order or category). ✖️ Dropped: at most 100 saved orders, 300 categories and 200 lists per workspace, so the scans stay small.
30. Task 3, ⚪ Minor: **Problem:** the item routes check access before their write's transaction, so a list archived in the same instant can take one write (4.1 point 27). ✖️ Dropped: the item routes have always checked this way, the window is one request, and the next write answers 409 `list_archived` (2.5 point 8).
31. Task 3, ⚪ Minor: **Problem:** "Save as template" of an archived list ([LST-3.4](../../requirements/LST-shopping-lists.md#lst-3)) has no test, since the template routes come with task 4 (4.2 point 28). ⏳ Carried to task 4.
38. Task 4, 🟠 Important: **Problem:** a deleted unit left its template items with no unit text, where list items keep the unit's name in `unit_label`; 2.3 says the template items' keys work "as on `list_items`", and a list made from the template would lose the unit too. ✅ Fixed in 92b735f6 (4.1 point 35).
39. Task 4, ⚪ Minor: two comments, in `apps/api/src/limits/quotas.ts` and `apps/api/src/catalog/repository.ts`, wrapped against the house style. ✅ Fixed in 92b735f6.
40. Task 4, ⚪ Minor: the template quotas have no concurrency test. ✖️ Dropped: they follow the list quotas' pattern (checked after the inserts, in the same transaction), and their route tests cover the limit and the rollback.
41. Task 4's fix round, ⚪ Minor: **Problem:** 92b735f6 renumbered the log's points, so the references to them (in this log and in the spec's Records) pointed at other points. ✅ Fixed in the commit that records task 4: the numbers are restored.
48. Task 5, ⚪ Minor: **Problem:** the first save's test cannot tell a copy of the positions from zeros, since both fixture categories sit at position 0; a save that wrote zeros would pass. ⏳ To `/finish-phase`'s findings.
49. Task 5, ⚪ Minor: **Problem:** the no-workspace branch of `POST /api/lists/category-order` (4.1 point 44) has no test. ⏳ To `/finish-phase`'s findings.
50. Task 5, ⚪ Minor: **Problem:** `updated_at` set on an overwrite (4.1 point 45) has no test. ⏳ To `/finish-phase`'s findings.
51. Task 5, ⚪ Minor: **Problem:** a repeated ID at a full quota has no test. ⏳ To `/finish-phase`'s findings.
52. Task 5, ⚪ Minor: **Problem:** `setListsCategoryOrder` checks for archived lists and updates them in two statements outside a transaction, so a list archived in between gets the order. ✖️ Dropped: the same pattern and race as point 30, and the result (an order on an archived list) is harmless and kept on unarchive anyway.
53. Task 5, ⚪ Minor: `nameTaken` uses a raw `sql` `lower()` fragment. ✖️ Dropped: it matches `storedNameOf`, one of the exceptions in [Drizzle](../../development/tools/drizzle.md#queries-the-builder-not-raw-sql) for a case-folded unique index.
54. Task 5, ⚪ Minor: two summary lines, in `apps/api/src/lists/repository.ts` and `apps/api/src/limits/limits.ts`, run past the 80-column wrap. ⏳ To `/finish-phase`'s findings.
