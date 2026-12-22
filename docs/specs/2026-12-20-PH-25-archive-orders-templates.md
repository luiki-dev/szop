# Archive, categories orders and templates (PH-25 + PH-54 + PH-28)

The spec of one implementation for three roadmap phases: archiving and duplicating lists, saved orders of the categories given to lists, and templates that new lists start from; with them the menu's Server line, the global Handedness, the fade of dialogs and screens, and the blocked action button. The rules for this file are in [`CLAUDE.md`](CLAUDE.md).

## Contents

- [1. For the owner](#1-for-the-owner)
- [2. Design](#2-design)
- [3. Plan and progress](#3-plan-and-progress)
- [4. Log](#4-log)

## 1. For the owner

### 1.1 Goal

A finished list goes to the archive instead of the bin, stays there read-only, and comes back or is copied when it is needed again. Lists that recur live as templates, named and at hand, and a new list starts from one in a tap. Each list follows the walk of the store you shop in that day: you save the categories order under the store's name and give it to the list, and change it on the way.

### 1.2 Scope

1. **In:**
   1. [PH-25](../roadmap.md#ph-25-archive-and-duplicate): the Archive page, archiving and unarchiving one list or several, an archived list read-only, duplicating any list through "New list".
   2. [PH-54](../roadmap.md#ph-54-categories-order-schemes): saved orders in the category mode (save, save over, rename, delete, load into the current order with "Undo"), and a list's or template's "Categories order", one at a time or in bulk.
   3. [PH-28](../roadmap.md#ph-28-templates): the Templates page, the template editor, "Save as template", "From template" on "New list", the template's name on the lists made from it, templates in the guest import.
   4. Open points: [OP-047](https://github.com/luiki-dev/szop/issues/111) (duplicating, an archived list, templates against quotas), [OP-041](https://github.com/luiki-dev/szop/issues/100) (template items lose a deleted category), [OP-172](https://github.com/luiki-dev/szop/issues/525) (a guest's own products imported), [OP-176](https://github.com/luiki-dev/szop/issues/549) (fade), [OP-177](https://github.com/luiki-dev/szop/issues/550) (blocked action button); the bug [#551](https://github.com/luiki-dev/szop/issues/551).
   5. The menu: one "Server" line with a dialog in place of today's status lines; "Checkboxes" becomes the global "Handedness", which also orders the selection's actions, and leaves the list's ⋮.
2. **Out:** overwriting a template from a list; Handedness among the user settings ([OP-179](https://github.com/luiki-dev/szop/issues/555), for [PH-30](../roadmap.md#ph-30-settings-and-account-deletion)); sharing, which never covers templates ([PH-32](../roadmap.md#ph-32-sharing-lists)); keeping a guest's saved orders at login.

### 1.3 Key decisions

The numbers in brackets are the decisions of the brainstorm, in `.sessions/brainstorm/2026-12-20-archive-orders-templates/`. The pictures are in [the mockup](2026-12-20-PH-25-archive-orders-templates/mockups/archive-orders-templates.html) ([artifact](https://claude.ai/artifact/VLCrhaUaoHr9k9ybToiCRv)); "picture 2.3" is section 2's third picture.

| # | Decision | Why | Rejected |
|---|---|---|---|
| 1 | Archive is a page of its own under Lists in the menu, most recently archived first, with the archive date (7) | History and tidying both want it out of the way but at hand | A filter on the lists page |
| 2 | An archived list opens read-only as it was, with an "Archived" bar and Unarchive; its ⋮ offers only Duplicate, Save as template, Unarchive and Delete (2, 9, 33) | It is a record; what changes nothing on it still works | Editing an archived list |
| 3 | Archive, Order… and Delete act on a selection of lists; Unarchive and Delete in the archive; duplicate one list at a time (5, 8) | Bulk where it saves taps, as Delete today | Bulk duplicate |
| 4 | Duplicate and "From template" both go through "New list": a duplicate with the name filled in and selected, a template with the name left to you (10, 34) | One place to create a list; you name every list | A copy made at once named "Copy of …" |
| 5 | A copy takes the items' name, quantity, unit, note, category and price, and the list's settings with its categories order; never the checked state (11) | Starts clean for the next shop | Copying checks |
| 6 | Templates: a page under Setup, the editor is the list screen without checkboxes or shopping, names unique regardless of case, each row offers "New list" (12, 13, 29) | Recurring lists at hand, one editor to learn | Overwriting a template from a list |
| 7 | A list keeps the template's name as it was, shown as "from: …" in its header and row, after the template is renamed or deleted too (3, 6, 14, 35) | A reminder of where it came from, not a link | Showing nothing; a live link |
| 8 | A saved order is assigned to a list or template from its ⋮ (one item opening a dialog), and to several lists from the selection on the lists page; the header shows "order: …" (4, 15, 18, 39) | Switch store on the way | A submenu; a field in a form |
| 9 | Loading a saved order into the current order stays, with "Undo" (17) | It is how a saved order is edited | Editing a saved order in place |
| 10 | A guest's saved orders are lost at login and the question says so; imported lists and templates use the current order (19) | Saved orders point at the guest's categories, which do not come along | Matching them by name |
| 11 | A guest's added products are copied at login, the account's product wins a clash of names; own products alone ask the question; over 2,000 products imports nothing (16) | Typed by hand, not to be lost | Losing them as today |
| 12 | The menu's status becomes one "Server: ok / problem / down" line with a dot, opening a dialog with every detail and OK (23, 25) | The menu sheds the app's internals | Today's lines |
| 13 | "Checkboxes" becomes the global "Handedness" in the menu; it places the checkboxes and orders the selection's actions, the most used under the thumb (37, 38) | One choice for one hand | A setting per list |
| 14 | Dialogs, sheets, menus and screen changes fade in 200 ms, from one token; nothing moves under reduced motion (20, 32) | The jump is abrupt | 150 or 250 ms |
| 15 | A blocked action button looks disabled but stays focusable and still moves the focus to the error (21) | The owner's look, and the reason stays reachable | A real `disabled`; no change |
| 16 | Bug #551: an add after a remove waits for it, one queue of changes per list (22) | The room made by a remove lets the next add pass | Leaving it |
| 17 | Templates have tables of their own, `templates` and `template_items`, apart from lists (the owner, at the approval) | Two things that behave differently; code that must tell them apart in one table invites mistakes | Templates as lists of a kind "template" in the lists' table, which saved code |

### 1.4 Refinements against the conversation

Not decided in the brainstorm; Claude's proposals, approved with part 1 or changed.

1. **Templates in their own tables** (key decision 17, changed by the owner at the approval): templates get their own routes, item routes and hooks; the item fields' contract and the list screen's parts (header, item rows, add bar) are shared, so the editor still looks like a list.
2. **List rows show their counts,** "14 items · 3 checked", as the mockup draws them: today's rows do not have them, and the Templates page and the "From template" menu need the item count anyway.
3. **Archiving, from a list or the selection, and unarchiving from the archive's selection offer "Undo" for 10 seconds** (picture 2.3); undoing an unarchive puts the lists back in the archive with the dates they had, so they return to their places. Unarchiving inside an archived list needs no "Undo": the list stays open. Archiving from a list's ⋮ goes back to Lists. Delete asks first, as today, for lists, templates and saved orders; saving over a saved order asks too (picture 6.5).
4. **An archived list keeps its assigned categories order,** which cannot be changed until it is unarchived; its rows still follow that saved order, or the current order, as they change.
5. **Archived lists count against the 200 lists, as [LIM-1.1](../requirements/LIM-limits.md#lim-1) says, so archiving frees no room. A copy goes into the account's limits whole or not at all:** a duplicate or a list from a template at 200 lists adds nothing and shows the limit's message on "New list"; "Save as template" at 100 templates shows it in the dialog ([LIM-1.8](../requirements/LIM-limits.md#lim-1)).
6. **The Server dialog closes with OK or Esc;** a tap outside does nothing, as in every house alert dialog (picture 1.4 says a tap closes it).
7. **Categories the saved order did not know,** added after it was saved, go after the known ones of their level, in today's order; a category moved to another parent keeps its saved rank among its new siblings.
8. **The import:** a guest's archived lists come along archived, with their template's name; a guest template whose name the account already uses gets " 2" (or the next free number) added; a guest with only own saved orders is not asked, since nothing of theirs could be kept; and over any quota, products included, nothing is imported ([ACC-4.5](../requirements/ACC-accounts-and-guest-mode.md#acc-4)).
9. **New addresses and migration `0009`** (2.1, 2.3) are approved with this part, so they are not stops.

### 1.5 Acceptance criteria

1. **Whole:** [LST-2.2](../requirements/LST-shopping-lists.md#lst-2); [LST-3.1 to 3.4](../requirements/LST-shopping-lists.md#lst-3); [LST-4.1, 4.2](../requirements/LST-shopping-lists.md#lst-4); [LST-6.1](../requirements/LST-shopping-lists.md#lst-6); [TPL-1.1 to 1.5](../requirements/TPL-templates.md#tpl-1); [TPL-2.1, 2.2](../requirements/TPL-templates.md#tpl-2); [TPL-3.1 to 3.4](../requirements/TPL-templates.md#tpl-3); [CAT-4.1 to 4.6](../requirements/CAT-categories.md#cat-4); [ACC-4.1, 4.2, 4.7, 4.10, 4.11](../requirements/ACC-accounts-and-guest-mode.md#acc-4); [LIM-1.1 to 1.3, 1.8](../requirements/LIM-limits.md#lim-1); [APP-1.11](../requirements/APP-app-wide-behavior.md#app-1); [APR-2.1, 2.4](../requirements/APR-appearance.md#apr-2).
2. **In part:** [CAT-3.3](../requirements/CAT-categories.md#cat-3) (the template items; the rest since PH-27); [LIM-2.1](../requirements/LIM-limits.md#lim-2) (template names).
3. **Outside the requirements:** the fade ([OP-176](https://github.com/luiki-dev/szop/issues/549)); the blocked action button ([OP-177](https://github.com/luiki-dev/szop/issues/550)); bug [#551](https://github.com/luiki-dev/szop/issues/551).

### 1.6 How the owner validates

1. **Local, about 25 minutes:** select two lists and archive them, then "Undo"; archive one again, open it from Archive, see it read-only, unarchive it. Duplicate an archived list and check the copy is unchecked and active. Save a list as a template, open Templates, edit the template, start a "New list" from its row and see "from: …" on the list. In the category mode, save the current order as "Lidl", drag a category, save "Biedronka", load "Lidl" and "Undo"; give a list "Biedronka" from its ⋮ and three lists "Lidl" from the selection; delete "Lidl" and see the lists go back to the current order. Switch Handedness to Left and see the checkboxes and the selection's actions move. Open the Server dialog. Watch a dialog fade, then turn on reduced motion. As a guest, add a product and a template, log in to an existing account and import.
2. **AWS:** the same short walk on a phone: archive, duplicate, a list from a template, a categories order from the ⋮.
3. **Checked by hand:** [APR-2.4](../requirements/APR-appearance.md#apr-2) and the fade ([OP-176](https://github.com/luiki-dev/szop/issues/549)) on an Android phone, on AWS; the Server dialog and the blocked button with a screen reader, local.

### 1.7 How it is built, time and risks

1. **Method and models:** 18 tasks in four groups: the server (1 to 6), the web's shell and standard (7 to 9), the screens (10 to 15), the end (16 to 18). Subagents on Sonnet 5.5; Opus 5.5 for the migration (it changes the lists' table every screen reads) and for the guard of archived lists with the copies (they decide what a write may change). The whole-branch review on Opus 5.5.
2. **Review level: `critical`,** because the data model changes: four new tables (templates, their items, saved orders and their positions) and three new columns on lists.
3. **Mutation testing: yes,** one narrow run on the archive guard, the copies, the saved orders' order and the import of templates and products (task 18).
4. **Time:** 8 to 10 five-hour windows, over several days. When it runs late, the fade of screen changes is the first thing trimmed (dialogs, sheets and menus still fade), then the bulk "Order…".
5. **Weekly limit:** at this pace it runs out on 2026-12-21: 85% is used and the build needs about 50%. The build stops there with the state in part 4 and resumes as [Limits](CLAUDE.md#limits) says, after 12:00 the next day.
6. **Risks:** the item fields now live in two tables, so a later change to items must touch both; the one queue per list for bug #551 must not undo another item's change on a failure; the question before deleting a category must count template items too.
7. **Lenses:**
   1. Does it need building: templates share the item fields' contract and the list screen's parts; the fade uses Base UI's transition states and the browser's View Transitions, with no new dependency.
   2. Cost: nothing on AWS.
   3. Data migration: only additions; every existing list becomes an active list with no categories order.
   4. Future debt: Handedness moves to the user settings of [PH-30](../roadmap.md#ph-30-settings-and-account-deletion) ([OP-179](https://github.com/luiki-dev/szop/issues/555)); item code exists for lists and for templates.

## 2. Design

### 2.1 Data model

Migration `0009`, safe for the old version running beside it ([Drizzle](../development/tools/drizzle.md)): only additions, with defaults.

1. **`lists`** gains:
   1. `archived_at timestamptz`.
   2. `template_name text`, check length 1 to 100: the template's name at the copy.
   3. `category_order_id uuid`, a foreign key `(workspace_id, category_order_id)` to `category_orders` that sets only `category_order_id` to null on delete, written by hand in the SQL as the existing set-null keys on `(workspace_id, …)` are.
   4. The index `lists_workspace_id_created_at_idx` stays; the archive sorts in memory (at most 200 rows).
2. **`templates`** `(workspace_id, id, name, sort_by_category, category_order_id, created_at, updated_at)`: primary key `(workspace_id, id)`, the workspace's cascade, name length 1 to 100, unique index `templates_workspace_id_name_key` on `(workspace_id, lower(name))`, `category_order_id` as on lists. `id` comes from the browser, as for lists.
3. **`template_items`** `(workspace_id, id, template_id, name, quantity, unit_id, unit_label, price, category_id, note, created_at, updated_at)`: `list_items`' columns and checks without `checked_at`; cascade from the template; the set-null keys to units and categories as on `list_items`, so a deleted category leaves its template items uncategorized ([CAT-3.3](../requirements/CAT-categories.md#cat-3)).
4. **`category_orders`** `(workspace_id, id, name, created_at, updated_at)`: primary key `(workspace_id, id)`, the workspace's cascade, name length 1 to 100, unique index `category_orders_workspace_id_name_key` on `(workspace_id, lower(name))`. `id` comes from the browser, as for lists.
5. **`category_order_positions`** `(workspace_id, order_id, category_id, position)`: primary key `(workspace_id, order_id, category_id)`, cascade from the order and from the category (a deleted category leaves the saved order), `position >= 0`.

### 2.2 Shared contracts (`packages/shared`)

- `listSchema` gains `archivedAt: string (ISO) | null`, `templateName: string | null`, `categoryOrderId: uuid | null`, `itemCount`, `checkedCount` (integers ≥ 0).
- `listWithItemsSchema` gains `categoryOrder: { id, name, positions: Record<uuid, number> } | null`.
- `createListSchema` gains optional, at most one of: `sourceListId: uuid` (a duplicate), `templateId: uuid` (from a template).
- `templates.ts` (new): `templateSchema = { id, name, sortByCategory, categoryOrderId, itemCount, createdAt }`; `templateWithItemsSchema` adds `items` and `categoryOrder` as on a list; `templateItemSchema` is the list item's schema without `checkedAt` (both built from one shared fields schema); `createTemplateSchema = { id, name, sourceListId? }`; `updateTemplateSchema = { name?, sortByCategory?, categoryOrderId? }`; the item create and update schemas without the check; `deleteTemplatesSchema` as `deleteListsSchema`.
- `updateListSchema` gains `archived?: boolean` and `categoryOrderId?: uuid | null`.
- `listIdsSchema = { ids: uuid[] }`, 1 to 100, distinct, as `deleteListsSchema`: for `unarchive` and `category-order` (with `categoryOrderId: uuid | null`). `archiveListsSchema = { lists: { id: uuid, archivedAt?: ISO date-time, not in the future }[] }`, 1 to 100, distinct IDs.
- `templateLimits = { perWorkspace: 100 }`; `categoryOrderLimits = { name: 100, perWorkspace: 100 }`.
- `categoryOrderSchema = { id, name, listCount, templateCount }`; `createCategoryOrderSchema = { id: uuid, name }`; `updateCategoryOrderSchema = { name?, overwrite?: true }`, at least one; `categoryPositionsSchema = { positions: { id: uuid, position: int ≥ 0 }[] }`, 1 to 300 (the category limit), distinct IDs.
- `withSavedOrder(categories, positions: Record<string, number> | null): CatalogCategory[]` in `catalog.ts`: each category's `position` becomes its saved position when it has one, else `1_000_000 + position`; `orderCategories` then does the rest. `levelPositions(categories): { id, position }[]` renumbers each level 0 to n−1 in `orderCategories`' order: the body of "Load".
- `importSummarySchema` gains `templates: { id, name, itemCount }[]`, `ownOrderCount`; `importListsSchema` becomes `{ listIds: uuid[], templateIds: uuid[] }`, both may be empty (a guest with only own products imports them).
- `api-error.ts`: `list_archived` (409); `errors.ts` passes a route's own 4xx code through, as `order_stale` is sent today.

### 2.3 API

Every address needs a session (401 [Unauthorized] without one), except that `GET /api/templates` and `GET /api/catalog/orders` answer an empty list to a visitor without one, as `GET /api/lists` does (log point 246), and stays within the caller's workspace; a foreign or missing ID is 404 [Not Found], as today.

**The guard:** `requireListAccess` gains a mode. `"read"` (as today) for reads; `"write"` refuses an archived list with 409 `list_archived` "This list is archived. Unarchive it to change it."; every item route and `PATCH /api/lists/:id` use `"write"`, except a `PATCH` whose body is only `{ archived: false }`; `DELETE` uses `"read"`. `updateList`'s change test compares with `IS DISTINCT FROM`, so setting a field to null is written. `requireTemplateAccess(db, user, templateId)` (new, beside it) answers the template or 404.

**Two tables:** the list queries stay as they are; `checkListQuota` counts lists, archived ones included; `checkTemplateQuota` counts templates with `templateLimits`; `checkTemplateItemQuota` allows 500 items per template ([LIM-1.2](../requirements/LIM-limits.md#lim-1)); the question before deleting a category counts its template items too.

| Address | Does | Answers |
|---|---|---|
| `POST /api/lists` with `sourceListId` | copies the source list's items (fields of 1.3 point 5) with new IDs in the source's order, its `sort_by_category`, `category_order_id` and `template_name`; the source may be archived | 201, 404, 409 `quota_exceeded` |
| `POST /api/lists` with `templateId` | the same from the template's items, and `template_name` = the template's name | 201, 404, 409 `quota_exceeded` |
| `PATCH /api/lists/:id` `{ archived }` | sets `archived_at` = now or null | 200, 404 |
| `POST /api/lists/archive` | sets `archived_at` on many in one statement: the `archivedAt` given (the "Undo" of an unarchive sends the dates the lists had) or now; IDs not found and lists already archived are skipped, so a date is never re-stamped | 204 [No Content] |
| `POST /api/lists/unarchive` | sets `archived_at` to null on many; IDs not found and active lists are skipped | 204 |
| `POST /api/lists/category-order` | sets `category_order_id` on the lists given, all or nothing: refused when one is archived; IDs not found are skipped | 204, 404 for an unknown order, 409 `list_archived` |
| `GET /api/templates` | the templates by name, with their item counts | 200 |
| `POST /api/templates` | creates a template, empty or, with `sourceListId`, with the list's items (unchecked), sort and order; the source may be archived; a repeated ID answers the stored one | 201, 200, 404, 409 `quota_exceeded`, `name_taken` |
| `GET`, `PATCH`, `DELETE /api/templates/:id`; `POST /api/templates/delete` | as the same list addresses; `PATCH` sets the name, the sort and `category_order_id` | 200, 204, 404, 409 `name_taken` |
| `POST`, `PATCH`, `DELETE /api/templates/:id/items…` | add, add several, edit and remove template items, as the list item routes do, without checks or the haul | 201, 200, 204, 404, 409 `quota_exceeded` |
| `GET /api/catalog/orders` | the saved orders by name, with the counts of lists and templates using them | 200 |
| `POST /api/catalog/orders` | saves every category's current position under the name, under the tree lock (`lockWorkspace`), as `PATCH` with `overwrite` does; quota 100; a repeated ID answers the stored one | 201, 200, 409 `quota_exceeded`, `name_taken` |
| `PATCH /api/catalog/orders/:id` | renames, and with `overwrite` replaces its positions with the current ones | 200, 404, 409 `name_taken` |
| `DELETE /api/catalog/orders/:id` | deletes it; lists and templates fall back by the foreign key | 204, 404 |
| `PUT /api/catalog/categories/positions` (beside today's `PUT …/order` of one level, kept for dragging) | under the tree lock, writes every position; the IDs must be exactly the workspace's categories | 204, 409 `order_stale` |

- **Copies** run in one transaction, with the quota checked after the inserts as today, so a refused copy leaves nothing; a repeated ID that finds the list or template made (`created: false`) copies nothing again and checks no quota. The source list is read with `"read"`. `name_taken` comes from the unique index (23505 on `templates_workspace_id_name_key`), "A template with this name already exists."; a renamed template answers it too.
- **Messages:** "You've reached the limit of 100 templates. Delete some to make room."; "You've reached the limit of 100 saved orders. Delete some to make room."; "A saved order named Lidl already exists."
- **Import:** `readSummary` adds the guest's templates and `ownOrderCount` (all of the guest's saved orders); the import copies the ticked lists and the ticked templates with their items into their tables, with `category_order_id` null, checks the lists', templates' and items' quotas, and copies the guest's own products ([OP-172](https://github.com/luiki-dev/szop/issues/525)): those created or changed by the guest (the heuristic of `ownProductCount`) whose `lower(name)` the account lacks, with category and unit matched as items are; then `checkProductQuota`. A guest with own products and no lists or templates is asked too ([ACC-4.1](../requirements/ACC-accounts-and-guest-mode.md#acc-4)).

### 2.4 Web: shared pieces

1. **Bug #551:** every item change of a list (add, add several, edit, check, remove, the haul's increase) shares the scope `list-<id>` (the sort's scope today), so an add waits for the remove before it. `othersWait` and the failed add's cleanup key on the scope today (`use-items.ts`); they move to the item's ID in the mutation's variables, so the rollback still acts on the changed item only.
2. **The fade:** `--duration-fade: 200ms` in `index.css`; the Base UI parts of `alert-dialog`, `sheet`, `form-window` and `dropdown-menu` fade on `data-starting-style` / `data-ending-style` with it; a screen change runs in `document.startViewTransition` through React Router's `viewTransition` on links and `navigate`, with the same duration; all of it off under `prefers-reduced-motion: reduce`.
3. **The blocked button:** `Button` gains `blocked?: boolean`: `aria-disabled="true"` and the disabled look, focusable, its click still runs (the form moves the focus to the error). `FormWindow`'s and the forms' action buttons pass it while a field shows an error. Section 6 of `visual-design.md` changes with it.
4. **Handedness:** `checkbox-side.ts` and its control are renamed to handedness (stored value kept, so a saved choice survives); the control shows "Handedness", Left and Right, in the menu only. `SelectionBar` (`components/ui/selection-bar.tsx`, new): a full-width bar of equal actions given most used first, laid out reversed for Right.
5. **Hooks:** `useArchiveLists`, `useCategoryOrders` and its mutations, `useAssignOrder`, `useLoadOrder` in the lists' and catalog's folders, after the pattern of `use-lists.ts`; archive, unarchive and assign write the lists' cache at once and put it back on a failure; Load sends the new positions and Undo the previous ones; the Undo of an unarchive sends each list's `archivedAt` as the cache held it before.
6. **Routes:** `/archive` and `/templates` (lazy), `/templates/:id` (the editor), `/lists/new?from=<listId>` and `?template=<templateId>`. The editor has its own hooks, `useTemplate` and `useTemplateItems` (`apps/web/src/templates/`), and reuses the list screen's header, item rows and add bar; how `ListScreen` is split to share them is task 12's call.

### 2.5 What the user sees

The mockup's pictures are the reference. This adds what they cannot show.

1. **Menu (1.1 to 1.4).** Order: Lists, Archive; Setup: Catalog, Units, Templates; Developer; at the bottom the account, the Server line, the color scheme, Handedness. The Server line: "Server: ok" (green), "Server: problem" (amber: the API answers, the database or Redis does not), "Server: down" (red), "Server: checking…" (grey) before the first answer; a button whose dialog lists API, Database, Redis, Version with the commit, and Schema version, from the health answer the menu reads today; "down" also covers a device that is offline, as today.
2. **Lists and Archive (2.1 to 2.6).** Rows: "14 items · 3 checked" ("· 3 checked" only above 0), then "from: …" and "order: …" when they apply. The selection bar's actions by Handedness (picture 2.2); Duplicate is not among them, it stays in a list's ⋮. Archive: "2 lists archived" with "Undo"; the focus goes to the page title. Archive rows: the counts and the meta line as above, and the archive date, "Archived 18 Dec" (with the year when not this year). Empty archive: picture 2.6.
3. **Archived list (3.1, 3.2).** Read-only rows: a check mark or an empty place of its size; a tap does nothing; no add bar, no haul. Unarchive in the bar keeps the list open and editable, with the toast "List unarchived".
4. **New list (4.1 to 4.4).** "From template" shows only when a template exists; a pick closes the menu and puts the focus in Name; the line under it: "«Weekly»: 17 items, Categories order: Biedronka", as pictures 4.2 and 4.3 show. Duplicate: the source's name selected; the line "Copy of «Weekly shop 4 Dec»: 17 items, all unchecked, with its settings."; no template field. A refusal of the quota shows in the form's red box.
5. **Templates (5.1 to 5.6).** Rows sorted by `compareNames`, "42 items · order: Lidl", and a "New list" text button. "New template" asks for a name, then opens the editor. The editor: the list screen's parts without checkboxes and haul; its ⋮ (picture 5.5). Save as template (5.6): the toast "Template «Weekly» saved" with "Open".
6. **Categories order (6.1 to 6.6).** The dialog: radio group "Current order", then the saved orders by name; Apply; one list or several (no pick marked unless all share one, and Apply disabled until a pick); toast "Categories order set for 3 lists". The saved orders sheet in the category mode (6.4 to 6.6), with "Saved orders" in the tools row; Load: toast "Loaded «Lidl»" with "Undo" for 10 s; an Undo refused with `order_stale` (the categories changed meanwhile) says "The categories changed, so this can't be undone." and reads them again.
7. **Import (7.1).** Two groups, each with its "N of M ticked" and Select all / Deselect all; the line under them as picture 7.1 says.
8. **Not drawn.** Save as template's taken name shows in its dialog, under the field. Offline: Archive, Unarchive, Order…, Apply, Load, the saves and "Create list" are disabled, as other writes are. A list deleted or archived in another tab while open: the next write answers 404 or 409 `list_archived`, the toast says it, and the list is read again.

### 2.6 Tests

As [`testing.md`](../development/testing.md) says: `withSavedOrder` and `levelPositions` as unit tests, with a fast-check property (any saved positions and categories give a permutation of the categories in which every child follows its parent); the API against PostgreSQL, the guard on every write route; the screens with MSW; three E2E files (archive and duplicate, templates, categories orders) on a phone and a desktop size, with axe on the new dialogs and pages; the import E2E extended.

### 2.7 Living docs

[`architecture.md`](../architecture/architecture.md) (templates beside lists, the archive guard, saved orders), [`threat-model.md`](../architecture/threat-model.md) (the new addresses), [`visual-design.md`](../architecture/visual-design.md) (the fade token, the blocked button, `SelectionBar`, the Server line, the read-only rows), [`stack-overview.md`](../architecture/stack-overview.md) (View Transitions), [`vite.md`](../development/tools/vite.md) (the new chunks), the glossary ("saved order", "template" if missing).

## 3. Plan and progress

✅ Part 1 approved by the owner on 2026-12-21, with two changes made before the build: templates in tables of their own (key decision 17, 1.4 point 1) and the Undo of an unarchive keeping the archive dates (1.4 point 3).

### 3.1 Review Focus

1. A list made from a template, and a template saved from a list, copy the items; a later change to one leaves the other ([TPL-3.2](../requirements/TPL-templates.md#tpl-3)), and deleting a category uncategorizes both kinds of items (tasks 3 and 4).
2. Every item route and the list's `PATCH` refuse an archived list, and `{ archived: false }` alone passes (task 3).
3. A duplicate at 199 lists of a list with 500 items passes; at 200 it adds nothing, no list and no items (task 3).
4. A category deleted after an order was saved: loading the order still works and the category is gone from it; a category added later goes last on its level (tasks 1 and 5).
5. An add right after a remove on a full list passes; a failed change of one item leaves another item's change in place (task 9).

### 3.2 Rules for every task

1. An implementer reads `CLAUDE.md` and its task's section, and runs `graphify query` before exploring code. A UI task also reads sections 6 and 7 of `visual-design.md` and looks at the mockup's pictures it names.
2. Every step list ends with the same two steps, not repeated: the touched package's `typecheck`, `lint` and tests pass; commit and push, with the boxes ticked and part 4 updated.
3. Test names start with the criterion's ID where one applies.

### 3.3 Tasks

### Task 1: the shared contracts

- **Files:** Create `packages/shared/src/templates.ts`. Modify `packages/shared/src/{lists,items,catalog,import,api-error,index}.ts`, the fixtures with a list literal (`apps/web/src/test/`, `apps/api/src/test/`). Test `packages/shared/src/{lists,templates,catalog,import}.test.ts`.
- **Interfaces:** produces everything in 2.2; until task 2, the API answers the new list fields with their empty values so every package stays green.
- **Steps:**
  - [x] `catalog.test.ts`, CAT-4.2: `withSavedOrder` puts saved categories by their saved positions and unknown ones after, in today's order; a null leaves the order; `levelPositions` gives 0 to n−1 per level. A fast-check property: the result of `orderCategories(withSavedOrder(…))` is a permutation where each child follows its parent.
  - [x] `lists.test.ts`: `createListSchema` refuses both `sourceListId` and `templateId`; `listIdsSchema` refuses 0, 101 and a repeated ID; `archiveListsSchema` refuses a date in the future.
  - [x] `templates.test.ts`: `templateItemSchema` has the list item's fields without `checkedAt`; `updateTemplateSchema` refuses an empty body.
  - [x] `import.test.ts`: `importListsSchema` takes two empty arrays and templates alone.
- **Method and model:** subagent, Sonnet 5.5.
- **Read:** 3.2; 2.2; [CAT-4.2](../requirements/CAT-categories.md#cat-4).
- **Decided before the start:**
  1. To keep every package green, the task also touches the callers the new required fields break, and only to fill empty values: the API's list answers (`archivedAt: null`, `templateName: null`, `categoryOrderId: null`, `itemCount` and `checkedCount` 0 or counted if already at hand, `categoryOrder: null`), the import summary (`templates: []`, `ownOrderCount: 0`) and route (`templateIds` accepted and ignored), the web's import hook (`templateIds: []`). Tasks 2, 6 and 14 replace them.
  2. `errors.ts`' pass-through of a route's own 4xx code is task 3's; this task adds only `list_archived` to `api-error.ts`.
- **Record:** 5a9fa9aa..71dfda2b; Sonnet 5.5; one fix round (the saved orders' schemas were missing); ✅ approved. Findings: 4.3 points 10 to 14. Later tasks: the API's list answers carry placeholder values that task 2 replaces; task 5 corrects `catalog.ts`' summary (point 14); task 6 handles an empty `listIds` (point 12).

### Task 2: migration 0009: lists' new fields, templates and saved orders

- **Files:** Modify `apps/api/src/db/schema.ts`, `apps/api/src/lists/repository.ts`. Create `apps/api/drizzle/0009_*.sql` (generated, then the hand-written set-null keys). Test `apps/api/src/db/schema.test.ts`, `apps/api/src/db/migration-data.test.ts`, `apps/api/src/lists/repository.test.ts`.
- **Interfaces:** produces the tables of 2.1; `listLists` and `findList` answer the fields of 2.2 with the counts.
- **Steps:**
  - [x] Schema tests: template names unique regardless of case, beside a list of the same name; a deleted template takes its items; a deleted saved order nulls only `category_order_id` on lists and templates; a deleted category nulls its template items' category and removes its saved positions.
  - [x] A migration-data test: a list made before `0009` reads as active, without order or template name.
  - [x] Repository tests: `listLists` gives `itemCount` and `checkedCount`.
- **Method and model:** subagent, Opus 5.5: it changes the table every screen reads and adds four.
- **Read:** 3.2; 2.1, 2.2; the migration rules in [Drizzle](../development/tools/drizzle.md); the log's 4.1 points 2 and 7.
- **Decided before the start:**
  1. Task 1 left placeholder values in the API's list answers (its "Decided before the start", point 1): replace them with the columns and the counts; `categoryOrder` in `findList` stays `null` until task 5.
  2. `category_orders` is created before the foreign keys of `lists` and `templates` that point at it, in the same migration.
- **Record:** 8f15fb68..1c4e1069; Opus 5.5; no fix round; ✅ approved. Findings: 4.3 points 18 to 20. Later tasks: task 4 tests the template items' unit key (point 19); task 16 updates `drizzle.md` (point 18); `updateList` answers through `findList` (4.1 point 16).

### Task 3: archive, the guard and the copies

- **Files:** Modify `apps/api/src/access/workspace.ts`, `apps/api/src/lists/{repository,routes}.ts`, `apps/api/src/items/routes.ts`, `apps/api/src/limits/quotas.ts`, `apps/api/src/errors.ts`. Test the same files' tests.
- **Interfaces:** consumes task 2; produces the archive, copy and guard rows of 2.3.
- **Steps:**
  - [x] LST-3.3: each item route and the list's `PATCH` on an archived list answer 409 `list_archived` and change nothing; `{ archived: false }` passes; LST-3.4: delete, duplicate and save as template of an archived list pass.
  - [x] LST-3.1, LST-3.2: one and many archived and unarchived; foreign IDs skipped; an archive with `archivedAt` keeps the date given (the unarchive's "Undo").
  - [x] LST-4.1, LST-4.2, TPL-3.1, TPL-3.2: a duplicate and a list from a template copy the fields of 1.3 point 5, unchecked, in order, with settings and `template_name`; changing the copy leaves the source.
  - [x] LIM-1.1, LIM-1.8: at 200 lists a copy adds nothing; archived lists count; a repeated ID copies nothing twice; Review Focus 3.
  - [x] Setting `categoryOrderId` to null and unarchiving are written (`IS DISTINCT FROM`).
- **Method and model:** subagent, Opus 5.5: it decides what a write may change.
- **Read:** 3.2; 2.3 "The guard", "Two tables", the table's first five rows, "Copies"; 2.2 the last bullet (`api-error.ts`); [LST-3](../requirements/LST-shopping-lists.md#lst-3), [LST-4](../requirements/LST-shopping-lists.md#lst-4), [LIM-1](../requirements/LIM-limits.md#lim-1); the log's 4.1 point 16.
- **Decided before the start:**
  1. `errors.ts`' pass-through of a route's own 4xx code (2.2, last bullet) is this task's: task 1 added only the `list_archived` code.
  2. A copy from a template (`templateId`) needs the template tables only, which task 2 made; its route test inserts the template rows directly, since task 4 brings the template routes.
- **Record:** ca8ac7ac..f64d58b4; Opus 5.5; no fix round; ✅ approved. Findings: 4.3 points 30 and 31. Later tasks: task 4 tests "Save as template" of an archived list (point 31); an unknown `categoryOrderId` on a list's `PATCH` answers 404 (4.1 point 24).

### Task 4: templates on the server

- **Files:** Create `apps/api/src/templates/{repository,routes}.ts`, `apps/api/src/access/template.ts` (or beside `requireListAccess` in `workspace.ts`). Modify `apps/api/src/app.ts`, `apps/api/src/limits/quotas.ts`, `apps/api/src/errors.ts` (the name taken), `apps/api/src/catalog/categories.ts` (the delete question's count). Test `apps/api/src/templates/{repository,routes}.test.ts` and the others'.
- **Interfaces:** consumes tasks 1 to 3; produces the template rows of 2.3 for tasks 6, 11 and 12.
- **Steps:**
  - [x] TPL-1.1, TPL-1.2, LST-6.1: a template from scratch, and from an active or archived list (items unchecked, sort and order kept, no template name).
  - [x] TPL-1.5: "weekly" beside "Weekly" answers `name_taken`, on create and rename; a list may share a template's name.
  - [x] LIM-1.3: the 101st template is refused; LIM-1.2: the 501st item of a template is refused.
  - [x] TPL-2.1, CAT-3.3: items added, added several, edited and removed on a template; a deleted category leaves template items uncategorized and the delete question counts them.
  - [x] TPL-1.3, TPL-3.3: the templates by name with their counts; one and several deleted.
  - [x] Review Focus 1.
- **Method and model:** subagent, Sonnet 5.5.
- **Read:** 3.2; 2.1 points 2 and 3, 2.2 (`templates.ts`), 2.3 "The guard" (its last sentence), "Two tables", the template rows, "Copies"; [TPL](../requirements/TPL-templates.md); [LST-3.4](../requirements/LST-shopping-lists.md#lst-3); the log's 4.1 point 24 and 4.3 points 19 and 31.
- **Decided before the start:**
  1. Two tests carried over: "Save as template" from an archived list passes (4.3 point 31, in the first step), and a deleted unit leaves its template items without a unit (4.3 point 19, in the fourth step).
  2. A template's `PATCH` with an unknown or foreign `categoryOrderId` answers 404, as a list's does (4.1 point 24).
- **Record:** bce1e3bf..92b735f6; Sonnet 5.5; one fix round (a deleted unit's name on template items); ✅ approved. Findings: 4.3 points 38 to 41. Later tasks: task 5 fills `categoryOrder` in the template's answer too (4.1 point 34).

### Task 5: saved orders on the server

- **Files:** Create `apps/api/src/catalog/orders.ts`. Modify `apps/api/src/catalog/categories.ts` (positions), `apps/api/src/lists/{repository,routes}.ts` (`categoryOrder` in the list, `category-order`), `apps/api/src/app.ts`, `apps/api/src/limits/quotas.ts`. Test `apps/api/src/catalog/orders.test.ts` and the others.
- **Interfaces:** consumes tasks 1 and 2; produces the saved orders' rows of 2.3.
- **Steps:**
  - [x] CAT-4.1: save, save over (the positions replaced), rename, under `lockWorkspace`; CAT-4.5: the 101st refused, "lidl" beside "Lidl" refused.
  - [x] CAT-4.2: positions written only when the IDs are exactly the categories, else `order_stale`.
  - [x] CAT-4.3: one and many assigned; an archived one refused; the list answers `categoryOrder` with its positions.
  - [x] CAT-4.4: deleting returns the lists and templates to null; the counts in `GET`.
  - [x] Review Focus 4.
- **Method and model:** subagent, Sonnet 5.5.
- **Read:** 3.2; 2.1 points 2 to 5, 2.2 (the saved orders' schemas, `withSavedOrder`), 2.3 the saved orders' rows; [CAT-4](../requirements/CAT-categories.md#cat-4); the log's 4.1 points 19 and 34, 4.3 point 14.
- **Decided before the start:**
  1. `GET /api/lists/:id` and `GET /api/templates/:id` both answer `categoryOrder` with its positions, replacing the `null` left by tasks 2 and 4 (4.1 points 19 and 34).
  2. The summary of `packages/shared/src/catalog.ts` is corrected to name the saved orders' schemas (4.3 point 14).
  3. The log's points are never renumbered: a new point takes the next free number and goes under its section, wherever that leaves it.
- **Record:** ff2ce55b..86078eec; Sonnet 5.5; no fix round; ✅ approved. Findings: 4.3 points 48 to 54. Later tasks: the API answers `{ orders }` (4.1 point 42) and gains `setCategoryOrderSchema` (4.2 point 47), which task 13 uses.

### Task 6: the import of templates and products

- **Files:** Modify `apps/api/src/import/{repository,routes}.ts`. Test `apps/api/src/import/{import,routes}.test.ts`.
- **Interfaces:** consumes tasks 2 and 4; produces the summary and import of 2.3 "Import".
- **Steps:**
  - [x] ACC-4.1: own products alone ask, own saved orders alone do not; ACC-4.2, ACC-4.7: ticked lists and templates copied, unticked deleted; archived lists stay archived; a template's taken name gets " 2".
  - [x] ACC-4.11: added products copied, the account's product kept on a clash; over 2,000 nothing imported, lists and templates neither (ACC-4.5).
  - [x] CAT-4.6: the copies have no order; `ownOrderCount` counted.
- **Method and model:** subagent, Sonnet 5.5.
- **Read:** 3.2; 2.2 (import), 2.3 "Two tables", "Import", 1.4 point 8; [ACC-4](../requirements/ACC-accounts-and-guest-mode.md#acc-4); [OP-172](https://github.com/luiki-dev/szop/issues/525); the log's 4.2 point 9 and 4.3 point 12.
- **Decided before the start:**
  1. An empty `listIds` is valid (4.2 point 9) and imports no list: the import skips reading the guest's lists for it instead of passing an empty set to `readGuestLists` (4.3 point 12), with a test.
  2. The log's points are never renumbered; new ones start at 55.
- **Record:** a181903c..9319892f; Sonnet 5.5; no fix round; ✅ approved. Findings: 4.3 points 58 and 59. Later tasks: task 14 words its result from `imported`, which counts lists and templates (4.1 point 55).

### Task 7: the menu, the Server line and Handedness

- **Files:** Modify `apps/web/src/shell/{menu,api-status,checkbox-side,checkbox-side-control}.tsx`/`.ts` (renamed to `handedness`), `apps/web/src/lists/{list-screen,list-page}.tsx` (the ⋮ group removed), `apps/web/src/lists/items/{haul,item-row}.tsx` (the import renamed). Create `apps/web/src/components/ui/selection-bar.tsx`. Test the files' tests.
- **Interfaces:** produces `useHandedness()` and `SelectionBar({ actions })` for tasks 10 and 12.
- **Steps:**
  - [x] APP-1.11: the four states of the line and the dialog's rows; OK and Esc close and the focus returns.
  - [x] APR-2.1: "Handedness" in the menu, none in the list's ⋮; an old stored choice still applies.
  - [x] APR-2.4: `SelectionBar` lays actions reversed for Right.
  - [x] The menu's order of 2.5 point 1, with Archive and Templates.
- **Method and model:** subagent, Sonnet 5.5.
- **Read:** 3.2; 2.4 point 4, 2.5 point 1; pictures 1.1 to 1.4, 2.2; [APP-1](../requirements/APP-app-wide-behavior.md#app-1), [APR-2](../requirements/APR-appearance.md#apr-2).
- **Decided before the start:**
  1. Nothing beyond the section; the log's points are never renumbered, and new ones start at 60.
- **Record:** 01a4424f..409ee07e; Sonnet 5.5; one fix round (a token for the problem dot, the selection bar as picture 2.2, the live region); ✅ approved. Findings: 4.3 points 68 to 77. Later tasks: the menu links to `/archive` and `/templates` before tasks 10 and 12 build them; tasks 15 and 16 carry points 69, 73, 75 and 76.

### Task 8: the fade and the blocked button

- **Files:** Modify `apps/web/src/index.css`, `apps/web/src/components/ui/{alert-dialog,sheet,form-window,dropdown-menu,button}.tsx`, the forms using `FormWindow`, `apps/web/src/design/design-page.tsx`, links and `navigate` calls between screens. Test `button.test.tsx`, `form-window.test.tsx`.
- **Interfaces:** produces `Button`'s `blocked`.
- **Steps:**
  - [x] The blocked button: `aria-disabled`, focusable, the click moves the focus to the error; a test per form kind.
  - [x] The token and the transitions; a test that reduced motion sets no transition (by the computed class).
  - [x] `/design` shows both.
- **Method and model:** subagent, Sonnet 5.5.
- **Read:** 3.2; 2.4 points 2 and 3; section 8 of the mockup; [OP-176](https://github.com/luiki-dev/szop/issues/549), [OP-177](https://github.com/luiki-dev/szop/issues/550).
- **Decided before the start:**
  1. Nothing beyond the section; new log points start at 78.
- **Record:** 16953835..7cf1c028; Sonnet 5.5; no fix round; ✅ approved. Findings: 4.3 points 83 to 86. Later tasks: the screen-change fade is React's `<ViewTransition>` around the shell's `<Outlet />` (4.1 point 78); a form in a dialog or sheet passes `blocked` to its action button; task 15 regenerates the `/design` baselines too; task 16 carries points 83 and 84.

### Task 9: one queue of changes per list (bug #551)

- **Files:** Modify `apps/web/src/lists/use-items.ts`. Test `apps/web/src/lists/use-items.test.tsx`.
- **Steps:**
  - [x] LIM-3.1: a remove then an add on a full list: the add is sent after the remove's answer.
  - [x] A failed change of one item leaves another item's change on the screen (Review Focus 5).
- **Method and model:** subagent, Sonnet 5.5.
- **Read:** 3.2; 2.4 point 1; `use-items.ts` `othersWait` and the failed add's cleanup; [#551](https://github.com/luiki-dev/szop/issues/551).
- **Decided before the start:**
  1. Nothing beyond the section; new log points start at 87.
- **Record:** b9637b3a..236368aa; Sonnet 5.5; no fix round; ✅ approved. Findings: 4.3 points 90 to 92. Later tasks: a list's item changes and its sort run in one queue, and a mutation carries its item's ID in `meta` (4.1 points 87 and 88).

### Task 10: the lists page, the Archive and an archived list

- **Files:** Modify `apps/web/src/lists/{lists-page,list-screen,list-page,use-lists}.tsx`/`.ts`, `apps/web/src/routes.tsx`, `apps/web/src/lists/items/item-cards.tsx`. Create `apps/web/src/lists/archive-page.tsx`, `apps/web/src/lists/use-archive.ts`. Test their tests.
- **Interfaces:** consumes tasks 7 and 9.
- **Steps:**
  - [x] LST-2.2: the archive's order and dates; the empty archive.
  - [x] LST-3.1, LST-3.2: archive and unarchive from the selection and from the list, with "Undo"; undoing an unarchive sends the lists' earlier `archivedAt`, so they return to their places in Archive.
  - [x] LST-3.3: an archived list read-only (picture 3.1); its ⋮ (picture 3.2).
  - [x] The rows' counts and meta line (2.5 point 2).
- **Method and model:** subagent, Sonnet 5.5.
- **Read:** 3.2; 2.5 points 2, 3, 8; pictures 2.1 to 2.6, 3.1, 3.2; the log's 4.1 point 2.
- **Decided before the start:**
  1. The selection uses `SelectionBar` from `apps/web/src/components/ui/selection-bar.tsx` (task 7); the menu already links to `/archive`.
  2. New log points start at 93.
- **Record:** e5b07844..3c60c851 (a22613f1, fixes 99ec1ee8 and 3c60c851); Sonnet 5.5; two fix rounds; spec ✅, quality approved. Findings 104 to 113; left: thin assertions (point 112) to `/finish-phase`. Later tasks: `ListsView({ archived })` serves Lists and Archive (point 94); Archive from a list's ⋮ goes back to `/` with Undo, and Archive and Unarchive are disabled offline through `useOnline` (points 101, 102); task 11 adds Duplicate and Save as template to the archived list's ⋮ in `list-page.tsx` (point 98); task 13 draws the rows' "order: …" (point 97).

### Task 11: New list, duplicate and Save as template

- **Files:** Modify `apps/web/src/lists/{new-list-page,list-screen,list-page,use-lists}.tsx`/`.ts`. Create `apps/web/src/lists/save-template-dialog.tsx`, `apps/web/src/templates/use-templates.ts` (`useTemplates`, `useCreateTemplate`; task 12 adds the rest). Test their tests.
- **Steps:**
  - [x] LST-4.1: duplicate from an active and an archived list; the name selected; the line.
  - [x] TPL-3.1: "From template" (pictures 4.1 to 4.3), the focus to Name, hidden without templates.
  - [x] LST-6.1, TPL-1.5: Save as template with the name selected; a taken name's error; the toast with "Open".
  - [x] LIM-1.8: a copy refused by the quota shows the message.
- **Method and model:** subagent, Sonnet 5.5.
- **Read:** 2.5 points 4, 5 (Save as template) and 8; pictures 4.1 to 4.4, 5.6; the log's points 98, 101, 102.
- **Decided before the start:** (1) The ⋮ menus live in `apps/web/src/lists/list-page.tsx`; the archived list's ⋮ gains Duplicate and Save as template there (point 98). (2) New log points start at 114.
- **Record:** 222a0e7f..e7f12a8d (a36b7f52, fix e7f12a8d); Sonnet 5.5; one fix round; spec ✅, quality approved. Findings 124 to 128; left: the wording of 2.5 point 4 (point 127) to `/finish-phase`. Later tasks: New list is the form page of pictures 4.1 to 4.4 with the new `InfoLine` (`components/ui/info-line.tsx`); `useCategoryOrders` already exists in `apps/web/src/templates/use-templates.ts` (with `getCategoryOrders` in `api/client.ts`), and task 13 moves or reuses it rather than writing a second one; Save as template's "Open" goes to `/templates/<id>`, which task 12 builds; the e2e specs on `/lists/new` still look for "List name" and "Create" (task 15).

### Task 12: the Templates page and the editor

- **Files:** Create `apps/web/src/templates/{templates-page,template-page,new-template,use-template-items}.tsx`/`.ts`. Modify `apps/web/src/templates/use-templates.ts` (rename, delete, `useTemplate`). Modify `apps/web/src/lists/list-screen.tsx` (its parts shared), `apps/web/src/routes.tsx`. Test their tests.
- **Steps:**
  - [x] TPL-1.3: sorted by name, bulk delete asking first, "New list" opening picture 4.3; the empty page.
  - [x] TPL-1.1, TPL-2.1: a new template opens the editor; items edited without checkboxes or haul; its ⋮ (picture 5.5).
  - [x] TPL-3.4: "from: …" on a list's header and row, kept after the template is deleted.
- **Method and model:** subagent, Sonnet 5.5.
- **Read:** 2.4 point 6, 2.5 point 5; pictures 5.1 to 5.5; the log's points 114 to 123.
- **Decided before the start:** (1) `use-templates.ts` already has `useTemplates`, `useCreateTemplate` and `useCategoryOrders` (task 11); "Open" in Save as template's toast goes to `/templates/<id>`, the editor's route. (2) The template's "order: …" comes from `useCategoryOrders`, as in the New list picker. (3) New log points start at 129.
- **Record:** 450116a2..2069f816 (052d06bb, fix 2069f816); Sonnet 5.5; one fix round; spec ✅, quality approved. Findings 137 to 143; left: the copied list-page code in `template-page.tsx` (point 142) to `/finish-phase`. Later tasks: the editor reuses the list item hooks through the owner key `template/<id>` (point 129); a template's ⋮ still lacks "Categories order" (picture 5.5), now task 13's step; the active list's header already draws "order: …" (task 13 keeps it and adds the rows').

### Task 13: categories order on lists, and the saved orders sheet

- **Files:** Create `apps/web/src/lists/categories-order-dialog.tsx`, `apps/web/src/catalog/{saved-orders,use-category-orders}.tsx`/`.ts`. Modify `apps/web/src/lists/{list-screen,list-page,lists-page}.tsx`, `apps/web/src/templates/{template-page,use-templates}.tsx`/`.ts`, `apps/web/src/catalog/catalog-page.tsx`, the item order's call (`withSavedOrder`). Test their tests.
- **Steps:**
  - [x] CAT-4.3: the dialog from the ⋮ (one) and the selection (many); the list re-sorts; the header's "order: …"; the rows' "order: …" on Lists and Archive (log point 97).
  - [x] CAT-4.3 on a template: "Categories order" in the template's ⋮ (picture 5.5, log point 134), the same dialog for one template.
  - [x] CAT-4.1, CAT-4.4: save as, save over and delete with their questions and counts; a taken name with "Save over it instead".
  - [x] CAT-4.2: Load with "Undo"; offline disabled.
- **Method and model:** subagent, Sonnet 5.5.
- **Read:** 2.4 point 5, 2.5 points 6 and 8; pictures 5.5, 6.1 to 6.6; the log's points 97, 129, 134.
- **Decided before the start:** (1) `useCategoryOrders` and `getCategoryOrders` already exist (task 11, in `apps/web/src/templates/use-templates.ts` and `api/client.ts`): move the hook into `apps/web/src/catalog/use-category-orders.ts` and point its callers there, rather than writing a second one. (2) The active list's header already shows "order: …" (task 12); keep it and add the rows' (point 97). (3) A template's order is set through the template's own update route from task 4; the editor's owner key is `template/<id>` (point 129). (4) New log points start at 144.
- **Record:** 4584247b..040a888a (96a1d5fb API, 040a888a web); Sonnet 5.5; no fix round; spec ✅, quality approved. The implementer stopped once on a gap: Load needs a saved order's positions, so the coordinator ruled the new `GET /api/catalog/orders/:id` (point 144), workspace-scoped and tested for a foreign workspace. Findings 153 to 157, all minor. Later tasks: `pnpm typecheck` fails in `e2e/start-server.ts`, whose limits lack `templates` and `categoryOrders` (task 15); the new `RadioGroup` and `max-h-options` are house elements (points 145, 147).

### Task 14: the import page

- **Files:** Modify `apps/web/src/import/{import-page,use-import}.tsx`/`.ts`, `apps/web/src/import/use-import-redirect.ts`. Test their tests.
- **Steps:**
  - [x] ACC-4.7: two groups with their counts and Select all.
  - [x] ACC-4.10, ACC-4.11: the line names products copied and what is lost; own products alone show only the line.
- **Method and model:** subagent, Sonnet 5.5.
- **Read:** 2.5 point 7; picture 7.1; the log's point 55.
- **Decided before the start:** (1) The import answer's `imported` counts lists plus templates (point 55). (2) New log points start at 158.
- **Record:** fa7696d3..6cadd8f7 (e9d7b0c8, fix 6cadd8f7); Sonnet 5.5; one fix round; spec ✅, quality approved after the round. Calls alone in points 158 to 162; `importLists(listIds, templateIds)` matches task 6's `importListsSchema`. Findings 163 to 168. Later tasks: the import page's texts changed (the discard dialog names lists, templates and products; the import failure reads "The import failed. Nothing has changed."), so task 15's import walk uses them.

### Task 15: the end-to-end walks

- **Files:** Create `e2e/tests/{archive,templates,categories-orders}.spec.ts`. Modify `e2e/tests/import.spec.ts`.
- **Steps:**
  - [x] The walks of 1.6 point 1, on a phone and a desktop size, with axe on the new dialogs and pages.
- **Method and model:** subagent, Sonnet 5.5.
- **Read:** 1.6, 2.6; [`testing.md`](../development/testing.md) E2E part; the log's points 69, 73, 76.
- **Decided before the start:**
  1. Carried from task 7: regenerate the Playwright screenshot baselines (4.3 point 69); rename the shell test without APP-1.4 and prove the Database row (point 73); add the `status-warning` pair to `design.spec.ts`'s contrast pairs (point 76).
  2. From task 13: `pnpm typecheck` fails in `e2e/start-server.ts`, whose limits object lacks `templates` and `categoryOrders`; add them.
  3. From task 11: New list is now a form page, so the existing E2E specs that open `/lists/new` and look for "List name" and "Create" need the new labels.
  4. Run the whole E2E suite, not only the new files, since tasks 10 to 14 changed the Lists, list, new list and import pages.
  5. New log points start at 169.
- **Record:** 731ffcbe..7fc1cd11 (2df35a30 the `status-warning` fix, 7fc1cd11 the walks); Sonnet 5.5; no fix round: the review's two Important findings come from earlier tasks' code, so they go to the added task 15a with the minors (findings 181 to 186). Spec ✅. The screenshot baselines were not regenerated: the local runs passed and `gh workflow run` is the owner's; if CI's pictures differ, the owner runs `e2e-baselines` (4.4). The full E2E suite was not re-run after the last flake fixes: task 15a runs it.

### Task 15a: the first-screen budget, Back's scroll and the review's minors

Added during the build after task 15's review (findings 181 to 186).

- **Files:** Modify `apps/web/src/` where the causes are; `e2e/tests/{shell,archive,templates,categories-orders}.spec.ts`.
- **Steps:**
  - [x] NFR-3.1: `pnpm build` passes the first-screen budget of 200 KB, without raising it: move what the first screen does not need out of its chunk (finding 181). If no cut reaches 200 KB, stop with BLOCKED and the measured sizes: moving the budget is the owner's call.
  - [x] APP-1.10: Back lands on the scroll position it left; `shell.spec.ts`'s Back-scroll test passes on 5 runs in a row, with task 8's transition kept (finding 182).
  - [x] "Save as template" opened from a list's ⋮ focuses its name field; a unit or E2E test asserts it (finding 183).
  - [x] A rename typed during a list's first fetch is saved, or not: confirm it with a test; fix it if it loses the name (finding 186).
  - [x] The walks assert outcomes: after "Load Lidl" the categories' order changed; the Handedness item moved left; no selector bound to `[data-order]` or a `div` text (finding 184).
  - [x] The whole E2E suite and `pnpm build` pass.
- **Method and model:** subagent, Sonnet 5.5.
- **Read:** NFR-3.1 and APP-1.10 in `docs/requirements/`; the log's points 178, 180 and 181 to 186; `task-15-review.md` in `.sessions/sdd/2026-12-20-PH-25-archive-orders-templates/`.
- **Decided before the start:** (1) The budget stays 200 KB (NFR-3.1); raising it is a stop. (2) Task 8's view transition stays; the fix makes it work with scroll restoration. (3) New log points start at 187.
- **Record:** fec7f031..0fcca681 (bb37c181 the lazy pages, d7d9c224 the walks and focus fix, d0cc577a and 878a2c23 round 1, 7bd2cbc3 round 2; spec commits 9d30f0c7, 1bd297be, 0fcca681); Sonnet 5.5, round 2 on Opus 5.5 for root-cause debugging of the view transition; two fix rounds; spec ✅, quality approved after round 2. First screen 195.6 KB of 200 KB, budget unchanged. Full E2E 390 passed, 0 failed (the implementer's run). Findings 197 to 203; points 187 to 196, 204, 205. Later tasks: the secondary pages and dialogs load on demand behind `RouteError`; the fade runs only on a change of screen (point 204), which the docs of task 16 must say; the click lost in the fade's first frame stays ⏳ to `/finish-phase` (point 196).

### Task 16: the living docs

- **Files:** the documents of 2.7; `docs/requirements/` statuses.
- **Steps:**
  - [x] Each document of 2.7 updated.
- **Method and model:** native: it needs the whole build's decisions.
- **Read:** 2.7; 4.1 and 4.2 of the log (read by the subagent, not the coordinator).
- **Decided before the start:**
  1. Carried: `drizzle.md` names migration 0009's hand-written set-null keys (4.3 point 18); `setup.md` and `demo-environment.md` describe the Server line (point 75); `SelectionBar` joins visual-design.md section 6.
  2. From tasks 13 and 15a: `vite.md` names the on-demand chunks and the first-screen size (195.6 KB of 200 KB); visual-design.md section 6 has `RadioGroup`, `max-h-options` and `RouteError` if missing; wherever the fade is described, it runs only on a change of screen (point 204).
  3. Run as a subagent on Sonnet 5.5, not natively (point 206).
  4. New log points start at 207.
- **Record:** 6bb9927e..1bed0415 (420eda57, 8d413886; fix 51115ae4, 1bed0415); Sonnet 5.5 as a subagent (point 206); one fix round; spec ✅, quality approved after the round. Points 207 to 210; findings 211 to 214. Left 🚧 on purpose: APR-2.4 waits for the Android hand check; CAT-3 and APP-1 are not finalized.

### Task 17: the Handedness open point

- **Files:** none in the repo.
- **Steps:**
  - [x] Check that [OP-179](https://github.com/luiki-dev/szop/issues/555) still says what was built; correct it if not.
- **Method and model:** native: one `gh` call.
- **Read:** 1.2 point 2.
- **Decided before the start:**
- **Record:** No commit; the coordinator, natively. [OP-179](https://github.com/luiki-dev/szop/issues/555) still says what was built: "Handedness" in the app menu (`apps/web/src/shell/menu.tsx`), kept per device in `localStorage` (`apps/web/src/shell/handedness.ts`). No change to the issue.

### Task 18: mutation run

- **Files:** mutate `apps/api/src/access/workspace.ts`, `apps/api/src/lists/{repository,routes}.ts`, `apps/api/src/catalog/orders.ts`, `apps/api/src/import/repository.ts`, `packages/shared/src/catalog.ts` (`withSavedOrder`, `levelPositions`); areas [LST](../requirements/LST-shopping-lists.md), [TPL](../requirements/TPL-templates.md), [CAT](../requirements/CAT-categories.md), [ACC](../requirements/ACC-accounts-and-guest-mode.md), [LIM](../requirements/LIM-limits.md).
- **Steps:**
  - [x] `pnpm exec stryker run --mutate <files>`; each survivor triaged as [`testing.md`](../development/testing.md#mutation-testing) says.
- **Method and model:** subagent, Sonnet 5.5.
- **Read:** this section; [`testing.md`](../development/testing.md#mutation-testing), the mutation testing part; the requirements of the areas it names, by ID as a survivor needs them.
- **Decided before the start:** (1) Run on the files the section names only; a survivor's expected value comes from the requirement, the spec or an ADR, never from what the code returns. (2) A survivor no source decides gets the requirements' answer, written under 4.1; only one where the answer changes what the user sees is asked. (3) New log points start at 215.
- **Record:** 5744aaf8..541cfd20 (93caabab, 9c04a478; round 1 b805347e; round 2 26c67830, 541cfd20); Sonnet 5.5, round 2 on a fresh Opus 5.5 agent (the dry-run failure needed debugging, point 224); two fix rounds; spec ✅ and quality approved after round 2. Scores: the five API files 100 %, `packages/shared/src/catalog.ts` 98.58 % (two survivors no source decides, point 215). Points 215 to 227; findings 228 to 229. For `/finish-phase`: point 227 (two web test failures seen once each, ⏳) and the Remove focus fix in 26c67830, which predates the branch.

## 4. Log

Sections 4.1 to 4.3 are in [the log](2026-12-20-PH-25-archive-orders-templates/2026-12-20-PH-25-archive-orders-templates.log.md).

### 4.4 Questions waiting for the owner

1. ✅ Decided by the owner on 2026-12-22: the import page follows picture 7.1 (log points 167 and 243).
2. ✅ Done: the owner ran `e2e-baselines` again after the fixes of log points 241 to 243 (run 51031275794), and its 9 changed pictures are committed.
3. **To do (owner):** check the screen-change fade by hand again after the fix of log point 249, on a desktop and on an Android phone.
4. **To do (owner):** press Enter on the greyed-out "Save" with Narrator off (log point 254).
5. ✅ Decided by the owner on 2026-12-22: the import question ends with a log-out, as ADR 0083 decided, and the texts say so (log point 255).
6. ✅ Done: the owner ran `e2e-baselines` after the fixes of log points 249 to 253 (run 51149147045), and its 10 changed pictures are committed.
7. **To do (owner):** run `e2e-baselines` once more: the new line of point 5 changes the 4 pictures of `/import` (`import` and `import-failed`, phone and desktop), so CI's e2e fails on them until then.

### 4.5 The state at a limit stop

- **2026-12-21, 01:22 CET:** the 5-hour window at 86%, too little for task 7 (web, several files) with its review. The last task done: task 6, recorded. The next step: dispatch task 7 from this commit, its Read and Decided already filled. The resume: 03:12 CET (the window resets at 03:10), by a one-shot task in the same session; if it did not survive, `/session-handoff resume feat/ph-25-archive-orders-templates`. ✅ Resumed at 03:12 CET; task 7 dispatched from 01a4424f. The weekly limit is at 94%: at this pace it runs out during the web tasks, and the build then stops again until its reset.
- **2026-12-21, about 07:45 CET:** the weekly limit ran out during task 11's review (the implementer's commit a36b7f52 was already pushed). The session stayed open and resumed by itself at 12:00 CET, the limit's reset; the review continued from where it stopped. 🟢 The weekly limit is new from 12:00.
- **2026-12-21, 15:05 CET:** the 5-hour window at 83%, too little for task 15a's second fix round (a debugging round on Opus 5.5) with its re-review. The last step done: task 15a's round 1 (d0cc577a, 878a2c23, 1bd297be), re-reviewed; the full E2E suite is still red because a value typed on New list in the first ~200 ms is lost (findings 197 to 203). The next step: round 2 on Opus 5.5 with systematic debugging, to keep task 8's fade and stop the lost input; if only removing the fade fixes it, that changes part 1 and goes to the owner. The resume: 17:02 CET (the window resets at 17:00), by a one-shot task in the same session; if it did not survive, `/session-handoff resume feat/ph-25-archive-orders-templates`. 🟢 The weekly limit is at 11%. ✅ Resumed at 17:02 CET; round 2 dispatched from 6465f760.

### 4.6 The summary

**Delivered.** The archive (page, archive and unarchive with "Undo", read-only archived lists, duplicate through "New list"); saved categories orders (save, save over, rename, delete, load with "Undo", give to lists and templates, one or in bulk); templates (page, editor, "Save as template", "From template", "from: …" on lists, the guest import of templates and own products); the menu's Server line and global Handedness; the 200 ms fade and the blocked action button; one queue of changes per list (bug #551). Migration 0009 added the tables.

**Decided alone** ([log 4.1](2026-12-20-PH-25-archive-orders-templates/2026-12-20-PH-25-archive-orders-templates.log.md)): archived lists count against the 200 and bulk archive skips templates (point 4); unknown categories rank after the known ones (point 3); a moved category keeps its rank (point 5); `POST /api/lists` inserts first and copies only when created, inside one transaction (point 22); `requireListAccess` takes a required `"read"` or `"write"` mode (point 26); the new `status-warning` token for the "problem" dot (point 65); `import` answers lists plus templates copied (point 55).

**Deviations** ([log 4.2](2026-12-20-PH-25-archive-orders-templates/2026-12-20-PH-25-archive-orders-templates.log.md)): `category_order_positions` has timestamps (point 17); `FormWindow` holds no buttons, so only the four forms pass `blocked` (point 81); the template's header and Select sit as the lists page's (point 135); the line "Categories order: …" follows the pictures, not 2.5 (point 127); rows lost "order: …" until task 13 (point 97).

**Significant changes:**

1. `apps/api/src/templates/` (routes, repository): templates in tables of their own, with quotas.
2. `apps/api/src/catalog/orders.ts`: saved orders, the rank of unknown categories, the workspace-scoped name check.
3. `apps/api/src/lists/repository.ts`: archive with a guard, copies, `setListsCategoryOrder` in one transaction.
4. `apps/api/src/import/repository.ts`: templates and own products in the guest import, whole or not at all.
5. `apps/api/src/db/schema.ts` and `apps/api/drizzle/meta/0009_snapshot.json`: migration 0009.
6. `apps/web/src/templates/template-page.tsx`: the editor, built on the list screen through an owner key `template/<id>`.
7. `apps/web/src/catalog/saved-orders.tsx` and `use-category-orders.ts`: the saved orders sheet and its cache.
8. `apps/web/src/lists/new-list-page.tsx`: "New list" with Duplicate and "From template".
9. `apps/web/src/shell/api-status.tsx`: the Server line and dialog, offline shown as "down".
10. `apps/web/src/shell/app-shell.tsx`: the fade through React's `<ViewTransition>` around the `Outlet`, only on a change of screen.

**Findings** (114 points of [log 4.3](2026-12-20-PH-25-archive-orders-templates/2026-12-20-PH-25-archive-orders-templates.log.md)): ✅ 89 fixed or already closed, ⏳ 11 deferred, ✖️ 14 dropped (equivalent mutants, taste, accepted); the 4 other ⏳ points (176, 177, 181, 182, the budget and Back's scroll) were fixed in task 15a. The ⏳ ones:

- ⏳ [#559](https://github.com/luiki-dev/szop/issues/559) OP-180: the template screen copies the list screen's code (point 142).
- ⏳ [#560](https://github.com/luiki-dev/szop/issues/560) OP-181: flaky web unit tests seen once each (points 180, 227).
- ⏳ [#561](https://github.com/luiki-dev/szop/issues/561) OP-182: the screenshot mask on `role=status` hides real content (point 214).
- ⏳ [#562](https://github.com/luiki-dev/szop/issues/562) OP-183: mutation survivors in the shared catalog schemas (point 223).
- ⏳ [#563](https://github.com/luiki-dev/szop/issues/563) bug: typing or tapping during a screen's cross-fade can be lost (point 196).
- ⏳ [#564](https://github.com/luiki-dev/szop/issues/564) bug: applying a categories order re-sorts only after a refetch (point 153).
- ⏳ The fade (85) waits for the owner's check; 167 and 185 are settled (point 243; 4.4, points 2 and 6).

After the PR opened, points 239 to 258 came from its CI, the new baselines, `/demo-check` and the owner's hand checks: ✅ 17 fixed or decided; ⏳ 254 (Enter with Narrator) waits for the owner; ⏳ 256 and 258 (flaky tests) are on [#560](https://github.com/luiki-dev/szop/issues/560). The 🟠 Important ones fixed: the held navigation after a login (239), the selection bar's centering (241), the error card for a visitor without a session (246), the first screen's load time (248), the fade in place (249).

The 🟠 Important ones fixed: schemas and limits of saved orders 71dfda2b (10); unit name on template items 92b735f6 (38); `status-warning`, selection bar and the mask's comment 409ee07e (68 to 70); archive offline and date tests 99ec1ee8 (105, 106); New list as pictures 4.1 to 4.4 e7f12a8d (124); Increase test 2069f816 (138); import wording 6cadd8f7 (163); lazy dialogs and chunk error d0cc577a (197); lost input at once 7bd2cbc3 (202); TPL-2.2 test 51115ae4 (211); stable Stryker dry run 26c67830 and b805347e (228, 229); the name check scoped to the workspace 624120f7 (230).

**Hand checks of 1.6** (the owner runs them with `/demo-check`): the local walk of about 25 minutes (archive and "Undo", read-only archived list, duplicate, template round trip, saved orders, Handedness, Server dialog, fade, guest import); the same short walk on AWS on a phone; [APR-2.4](../requirements/APR-appearance.md#apr-2) and the fade on an Android phone, and the Server dialog and the blocked button with a screen reader.

**Waiting for the owner** (4.4): ✅ the import page follows picture 7.1 (point 243); ✅ `e2e-baselines` ran again after the fixes of points 241 to 243; ✅ the import question ends with a log-out, and the texts say so (point 255); ⬜ run `e2e-baselines` for the 4 pictures of `/import`; ⬜ check the screen-change fade by hand after its fix (points 85 and 249); ⬜ press Enter on the greyed-out "Save" with Narrator off (point 254).

**Checks on the final head** (2026-12-22, after point 258): lint, format and types ✅ passed; the unit tests ✅ passed whole in one run (2667), with one or two web tests failing in the others (point 258); `pnpm test:e2e`: 395 passed, 60 skipped and ❌ 1 failed, the Firefox journey `categories.spec.ts:85` over its 30 s limit on a busy machine, which then passed three times of three with 4 workers ([#560](https://github.com/luiki-dev/szop/issues/560)).

**Weekly limit:** 🟢 on track, weekly use at 23%.
