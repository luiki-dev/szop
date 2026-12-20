# Categories, units and amounts (PH-27 + PH-51 + PH-21)

The spec of one implementation for three roadmap phases: own categories in the order of your store, own units, and the money in the haul. The rules for this file are in [`CLAUDE.md`](CLAUDE.md).

## Contents

- [1. For the owner](#1-for-the-owner)
- [2. Design](#2-design)
- [3. Plan and progress](#3-plan-and-progress)
- [4. Log](#4-log)

## 1. For the owner

### 1.1 Goal

Your lists follow your walk through the store: you make your own categories, put them in the order of the aisles, and every list re-sorts. You add the units you buy in and give them to your products. While shopping, the haul tells you what is in the basket, what the whole list costs and what is still to go.

### 1.2 Scope

1. **In:**
   1. [PH-27](../roadmap.md#ph-27-categories): creating, renaming, moving, reordering (drag, keyboard, menu) and deleting categories, in a category mode of the catalog.
   2. [PH-51](../roadmap.md#ph-51-units): a Units page to add, rename and delete units and set their step.
   3. [PH-21](../roadmap.md#ph-21-shop-in-a-store): the amounts in the haul, the count of items without a price, "Put all back" with "Undo".
   4. The import question names lost own categories and units, too.
   5. The parts for these phases of [OP-041](https://github.com/luiki-dev/szop/issues/100) (category moves, units) and [OP-051](https://github.com/luiki-dev/szop/issues/103) (undoing "Put all back"), the whole of [OP-171](https://github.com/luiki-dev/szop/issues/522) (marking the optional fields of every form), and the bug [#515](https://github.com/luiki-dev/szop/issues/515).
2. **Out:** saved orders of the categories ([PH-54](../roadmap.md#ph-54-categories-order-schemes)), the currency (stays €, moved to [PH-30](../roadmap.md#ph-30-settings-and-account-deletion)), copying a guest's own categories and units into an account (PH-28 with OP-172), the app-wide keyboard standard ([PH-52](../roadmap.md#ph-52-keyboard-navigation-on-desktop)), icons ([PH-53](../roadmap.md#ph-53-categories-and-products-icons)), template items losing their category (PH-28).

### 1.3 Key decisions

The numbers in brackets are the decisions of the brainstorm, in `.sessions/brainstorm/2026-12-17-store-categories-units/`. The pictures are in [the mockup](2026-12-19-PH-27-categories-units-and-amounts/mockups/categories-units-and-amounts.html) ([artifact](https://claude.ai/artifact/F8FhnBcuq4b4n8WgYEdea7)).

| # | Decision | Why | Rejected |
|---|---|---|---|
| 1 | Categories are managed in a category mode of the Catalog page ("Edit categories"), where products fold away and the search hides; Done restores what was open (43, 44) | One place for the tree; the rows stay short enough to drag on a phone | A Categories page of its own; greying the products out |
| 2 | Reordering by a drag handle, by keyboard on the handle (Space, arrows, Space) and by "Move up" / "Move down" in the row's menu (14, 41, 42) | Desktop without a mouse, a phone for quick changes, one pointer for [WCAG 2.5.7](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements) | Keyboard left to PH-52; buttons without a drag |
| 3 | A drag stays within one parent; a category changes parent only through the form's "Parent" field (15) | A drop never lands a category somewhere unexpected | Dragging across levels |
| 4 | Names unique among the categories of one parent, ignoring case; a move to a parent with that name, or deeper than 5 levels, is refused (16, 37–39) | "Milk" under Dairy and under Plant-based is fine; two in one place is a mistake | Unique in the whole tree |
| 5 | Deleting a category deletes its subcategories, after a confirmation that counts what loses its category (b7) | The tree has no orphans; the user sees the cost before it happens | Moving subcategories up a level |
| 6 | Renaming a unit changes it everywhere; deleting one leaves its name on the items as a label, and the confirmation counts the products that lose it (17, 18) | A list made yesterday still says "2 pack" | Keeping the old name on renames |
| 7 | The haul's header shows what is in it "of" what the list costs; under the bar, the money to go; the bar follows the items (4, d1) | The three amounts you asked for, without a new line | The bar following the money |
| 8 | "3 items have no price" in the drawer's header, on the line of "of €36.54" (20, 46) | The amounts are honest about what they leave out | A line of its own |
| 9 | "Put all back" acts at once and offers "Undo" for 10 seconds (21) | Consistent with removing an item; no question in a store | A confirmation |
| 10 | "(optional)" after the label of each optional field, in every form; labels in one row keep the fields level (45) | Plain words, no legend, read aloud as written | Asterisk; bold; badge |

### 1.4 Refinements against the conversation

Not decided in the brainstorm; Claude's proposals, approved with part 1 or changed.

1. **A new category goes to the end of its level**, and so does a category moved to another parent; you then drag it into place (b1).
2. **Units are always in alphabetical order** (by the app's name order, as lists are), in the pickers and on the Units page; they cannot be reordered by hand, so a new or renamed unit takes its alphabetical place.
3. **A unit's name on a list after its deletion is plain text:** picking a unit for that item replaces it.
4. **"3 items have no price" counts the whole list,** since all three amounts leave those items out.
5. **Every change to the tree happens one at a time per workspace**, so two tabs moving categories at once can never make a loop ([CAT-1.5](../requirements/CAT-categories.md#cat-1)).
6. **The new category, unit and bulk-check addresses** are added to the API, and the database gets unique names for categories and units and the label on items (approved with this part, so not stops).
7. **Bug #515** is investigated in the first task that touches the web tests; the fix or a narrowed issue goes into part 4.

### 1.5 Acceptance criteria

1. **Whole:** [CAT-1.1 to 1.7](../requirements/CAT-categories.md#cat-1); [CAT-2.1 to 2.3](../requirements/CAT-categories.md#cat-2); [CAT-3.1, 3.2](../requirements/CAT-categories.md#cat-3); [UNT-1.2 to 1.8](../requirements/UNT-units.md#unt-1); [ITM-8.1 to 8.5](../requirements/ITM-list-items.md#itm-8); [LST-5.1, 5.2](../requirements/LST-shopping-lists.md#lst-5); [ACC-4.10](../requirements/ACC-accounts-and-guest-mode.md#acc-4); [LIM-1.5, 1.6](../requirements/LIM-limits.md#lim-1).
2. **In part:** [CAT-3.3](../requirements/CAT-categories.md#cat-3) (products and list items; template items in PH-28); [LIM-2.1, 2.2](../requirements/LIM-limits.md#lim-2) (category and unit names).
3. **Outside the requirements:** "(optional)" on optional fields in every form ([OP-171](https://github.com/luiki-dev/szop/issues/522)); bug [#515](https://github.com/luiki-dev/szop/issues/515).

### 1.6 How the owner validates

1. **Local, about 20 minutes:** in the catalog, "Edit categories"; add "Bakery" at the top level and a subcategory under it; drag Bakery above Dairy, then move it back with the keyboard and with "Move down"; move a category under another through "Parent" and try one too deep and one with a taken name; delete one and read the counts; on a list, see the items follow the new order. On Units, add "box" with a step of 6, rename it, give it to a product, delete it and see the item keep "box". On a list with prices, check some items: the haul shows the amounts and "N items have no price"; "Put all back", then "Undo".
2. **AWS:** the same short walk on a phone, with a long-press drag.
3. **Checked by hand:** [CAT-2.1](../requirements/CAT-categories.md#cat-2) (long-press drag and auto-scroll) on an iPhone, on AWS; [CAT-2.2](../requirements/CAT-categories.md#cat-2) with a screen reader (the announcements of a6, a7), local.

### 1.7 How it is built, time and risks

1. **Method and models:** 20 tasks in four groups: the server (1 to 7), the web's data and standard (8, 9), the screens (10 to 16), the end (17 to 20). Subagents on Sonnet 5.5; Opus 5.5 for the migration and the tree's rules (they change existing data and guard against loops) and for the drag task (touch, keyboard and screen reader together). The whole-branch review on Opus 5.5.
2. **Review level: `critical`,** because the data model changes and the tree needs concurrent writes to be safe.
3. **Mutation testing: yes,** one narrow run on the tree's rules, the amounts and the new server writes (task 20).
4. **Approved with this part, so not stops:** migration `0008`, the addresses of 2.3, and the small runtime dependency `@dnd-kit` (three packages, checked under Szop's Content Security Policy (CSP) unchanged, 35).
5. **Time:** 6 to 8 five-hour windows, over several days. When it runs late, "Move up" / "Move down" stay, and the touch auto-scroll is the first thing trimmed to dnd-kit's defaults.
6. **Weekly limit:** 🟠 tight. 44% is used on 2026-12-19 and this needs about 40 to 50%, so it may run out before the last tasks; the build then waits for the reset, with the state in part 4.
7. **Risks:** the long-press drag on iPhone competes with scrolling and text selection; dnd-kit's keyboard announcements must say the exact sentences of a6 and a7.
8. **Lenses:**
   1. Does it need building: the drag, its keyboard and its announcements come from dnd-kit, not own code.
   2. Cost: nothing on AWS.
   3. Data migration: the unique names are safe, since every category and unit is still a seed copy with unique names; units get their order from the seed.
   4. Future debt: the saved orders of PH-54 store positions per level, which this model already has; uncategorizing template items waits for PH-28.

## 2. Design

### 2.1 Data model

Migration `0008`, safe for the old version running beside it ([Drizzle](../development/tools/drizzle.md)): only additions.

1. A unique index `categories_workspace_id_parent_id_name_key` on `(workspace_id, coalesce(parent_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(name))`: the top level counts as one parent.
2. A unique index `units_workspace_id_name_key` on `(workspace_id, lower(name))`.
3. `list_items.unit_label`: text, nullable, check length 1 to 100. Written only when a unit is deleted (2.3) or an import finds no unit (2.3, Import).

### 2.2 Shared contracts (`packages/shared`)

- `categoryLimits = { name: 100, perWorkspace: 300, depth: 5 }`; `unitLimits = { name: 100, perWorkspace: 50 }`.
- `createCategorySchema = { id: uuid, name, parentId: uuid | null }`; `updateCategorySchema = { name?, parentId? }`, at least one; `orderCategoriesSchema = { parentId: uuid | null, ids: uuid[] }`, 1 to 300, distinct.
- `createUnitSchema = { id: uuid, name, step }`, step within `catalogUnitSchema`'s; `updateUnitSchema = { name?, step? }`, at least one.
- `listItemSchema` gains `unitLabel: string | null`; `createItemSchema` gains it optional (default null), so an Undo of a removal brings it back.
- `checkItemsSchema = { items: { id: uuid, checkedAt: string (ISO) | null }[] }`, 1 to 500, distinct IDs.
- `tree.ts`, pure and shared by the browser and the server:
  - `depthOf(id, categories): number` (top level 1); `heightOf(id, categories): number` (a leaf 1); `subtreeOf(id, categories): Set<string>` (itself included).
  - `moveRefusal(id, parentId, name, categories): "inside_itself" | "too_deep" | "name_taken" | null`: in that order; too deep when `depthOf(parent) + heightOf(id) > 5`, where a null parent (the top level) counts as depth 0; a name taken by another category under the new parent, by `sameNameKey` (trim, NFC, lower case; names are stored trimmed and in NFC, so it agrees with the index's `lower(name)`). A `parentId` equal to the current parent is no move: the category keeps its place.
  - `createRefusal(parentId, name, categories)`: the same without the first check, with `heightOf = 1`.
- `haulAmounts(items): { total, inHaul, toGo, noPrice }`: cents summed from `lineTotal` of each priced item (list and haul), `inHaul` over the checked ones, `toGo = total - inHaul`, `noPrice` the count of items without a price; `total` is null when no item has a price; then nothing about money shows, the no-price line included.
- `unitText(item, unitNames): string`: the unit's name, else `unitLabel`, else "".
- `api-error.ts`: the codes `too_deep`, `inside_itself`, `order_stale` (all 409).

### 2.3 API

Every new address needs a session and answers 401 [Unauthorized] without one. Each opens a transaction with `ownWorkspace` first, as the product writes do, so a guest without a workspace gets one. Every lookup stays within the caller's workspace; the primary keys hold `workspace_id`, so an ID of another workspace is 404 [Not Found] on a change and free on a create, as for products. The general request limit covers them.

**The lock:** every category write (create, change, order, delete) and every unit create first locks the workspace's row (`for no key update`, the pattern of `checkProductQuota`), then reads the workspace's categories and checks with the rules of `tree.ts`. Two writes of one workspace therefore run one after the other, and a check never sees a tree another write is changing ([OP-041](https://github.com/luiki-dev/szop/issues/100)). Unit renames and deletes take no lock: units have no tree, and the index catches a name taken at the same moment.

| Address | Does | Answers |
|---|---|---|
| `POST /api/catalog/categories` | creates at the end of its level (position = the level's largest + 1, or 0); quota 300; `createRefusal`; a repeated ID answers the stored category | 201 [Created], 200 [OK], 404 for a foreign parent, 409 `quota_exceeded`, `too_deep`, `name_taken` |
| `PATCH /api/catalog/categories/:id` | renames and moves; a new parent puts it at the end there; `moveRefusal` | 200, 404, 409 `inside_itself`, `too_deep`, `name_taken` |
| `PUT /api/catalog/categories/order` | writes positions 0 to n−1 in the order of `ids`, which must be exactly the parent's current children | 204 [No Content], 404 for a foreign parent, 409 `order_stale` |
| `DELETE /api/catalog/categories/:id` | deletes it and its subtree (the existing cascade); products and items lose the category (set null) | 204, 404 |
| `GET /api/catalog/categories/:id/usage` | the number of the workspace's list items in the subtree, checked or not | 200 with `{ items }`, 404 |
| `POST /api/catalog/units` | creates the unit; quota 50; a repeated ID answers the stored unit | 201, 200, 409 `quota_exceeded`, `name_taken` |
| `PATCH /api/catalog/units/:id` | changes the name or the step | 200, 404, 409 `name_taken` |
| `DELETE /api/catalog/units/:id` | in one transaction: `unit_label = units.name` on the workspace's items with that unit, then deletes it (products and items lose the unit by the existing set null); templates do not exist yet | 204, 404 |
| `PATCH /api/lists/:listId/items` | sets `checked_at` of each item given, in one `UPDATE`; IDs not on the list are 404 and nothing changes; body limit 256 KiB and 401 before the body is read, as for the batch | 200 with `{ items }`, 404 |

- **Messages:** "Dairy & eggs already has a category named Milk." and "There is already a top-level category named Milk." (the stored names); "Categories can be nested at most 5 levels deep."; "A category can't go inside itself or its subcategories."; "You've reached the limit of 300 categories. Remove some to make room."; "A unit named kg already exists."; "You have 50 units, the most a workspace can hold. Delete one to add another."; for `order_stale` "The categories changed meanwhile. Try again."
- **Name taken:** 23505 on the new indexes ends the transaction and becomes `name_taken` outside it (`isNameTaken` learns the two constraint names); the rules of `tree.ts` refuse it first in most cases, the index is the net.
- **Item unit:** an item's `PATCH` or create with a non-null `unitId` writes `unit_label = null`; a null or absent `unitId` keeps the label. So a label goes away only when a unit is picked, accepted: clearing it would need a control nobody asked for.
- **Quotas:** `checkCategoryQuota` and `checkUnitQuota` beside `checkProductQuota`, counting after the insert with `n > max` as it does; `Limits` gains `categories: 300` and `units: 50`, which `CounterName` excludes.
- **Import:** a guest's item whose unit finds no match in the account gets `unit_label` = the guest unit's name (`GuestItem` and its query gain the unit's name), or keeps its own label when it already had one. `ImportSummary` gains `ownCategoryCount` and `ownUnitCount`, counted with the heuristic of `ownProductCount` (`created_at` different from the workspace's, or `updated_at` different from `created_at`; so every category and unit write sets `updated_at`, and a create writes `created_at` with `clock_timestamp()`, as `insertProduct` does).

### 2.4 Web: shared pieces

1. **`useCategories` / `useUnits`** (`catalog/use-categories.ts`, `catalog/use-units.ts`): mutations after the pattern of `use-products.ts`. Create and change wait for the answer and write the cache; units stay sorted by `compareNames` in the cache too, so a new or renamed unit lands in its alphabetical place; order and move-up/down write the cache at once and put it back on a failure; all category writes share one mutation scope (`scope: { id: "categories" }`), so they reach the server one after another and a quick drop after an add never sends a stale order; with the toast "Not saved. Check your connection and try again."; the category delete waits for the server's answer and then drops the subtree (log 132). `useCategoryUsage(id)` fetches the count when the delete dialog opens.
2. **`useCheckItems(listId)`** (`lists/items/use-check-items.ts`): sends `PATCH …/items`; used by "Put all back" (every `checkedAt: null`) and its Undo (each item's former `checkedAt`).
3. **`FormField`** gains `optional?: boolean`, which adds " (optional)" to the label in the muted text color; a required control gets `aria-required="true"`. **`FieldRow`** (`components/ui/form-field.tsx`): a row of fields whose labels share the tallest one's height and sit on their fields (grid with `align-items: end` on the label line). Both go on `/design` and into section 6 of `visual-design.md`.
4. **`CategoryPicker`** (`lists/items/category-picker.tsx`) gains `topLevel?: boolean` ("Top level" first) and `disabledIds?: Set<string>` with the label "This category"; the item editor's use is unchanged.
5. **dnd-kit:** `@dnd-kit/core` 6.3.1, `@dnd-kit/sortable` 10.0.0, `@dnd-kit/utilities` 3.2.2 in `apps/web`. One `DndContext` per open level with `SortableContext`, `MouseSensor` (mouse, log 149), `TouchSensor` with a 250 ms delay and 5 px tolerance (long-press), `KeyboardSensor` with `sortableKeyboardCoordinates`; `restrictToParentElement`-like behavior by one context per level. `accessibility.announcements` and `screenReaderInstructions` give the sentences of 2.5.
6. **Routes:** `/units` is new and lazy, after the pattern of `/catalog`; the menu's "Setup" gets "Units" after "Catalog".

### 2.5 What the user sees

The mockup's pictures are the reference; the numbers are its pictures. This adds what they cannot show.

1. **Category mode (a1 to a9).** "Edit categories" in the catalog's title row, disabled offline. In the mode: the tinted bar "Editing categories" with Done (rounded bottom corners on a desktop, 18 px); the tools row with "Expand all" and "Collapse all" (and "Saved orders" only from PH-54: not built now) in place of the search and the counts; subcategories show, products do not, "No category" is hidden; "Add product" becomes "Add category". The mode is plain state and adds no history entry: it keeps its own set of open categories, and the catalog's open categories and search in `useEntryState` stay untouched under it, so Done, Back (which leaves the page) or any link ends the mode and the catalog shows them as before.
   1. The row: handle, name (wraps), the count pill as today (the products of its whole subtree), ⋮. "Move up" and "Move down" send the level's whole new order through `PUT …/order`, as a drop does. The menu: Edit, Add subcategory, Move up, Move down (disabled at the ends), Delete. After a move the focus stays on ⋮; nothing else is said, the save is silent.
   2. Drag (a4, a5): a long-press on the handle on touch, a press with the mouse; the dragged row lifts, a dashed slot shows where it lands; the list scrolls near the edges; Esc cancels. A drop sends the level's new order; on a failure the row returns and the toast shows.
   3. Keyboard (a6, a7): Space on the focused handle picks up, ↑ ↓ move, Space drops, Esc cancels. Announcements: "Picked up Yogurt, position 3 of 5 in Dairy & eggs. Use the arrow keys to move, Space to drop, Escape to cancel.", "Yogurt moved to position 2 of 5", "Yogurt dropped at position 2 of 5", "Moving cancelled, Yogurt is back at position 3". At the top level, "in the top level".
   4. Empty (a9): "No categories yet" / "Create categories in the order you walk through your store, and your lists will follow it."
2. **Category form (b1 to b8).** `FormWindow` with Name (focus) and Parent ("Top level" by default; "Add subcategory" fills it). Parent opens the picker of 2.4 point 4, the category itself and its subtree disabled. Refusals of `tree.ts` show under their field before sending and again on Save; the server's 409 shows the same way; the quota's message stands in the red box above the buttons. After saving, the parent opens, the page scrolls to the row and shades it for 2 s. "Delete category" (at the far left on a desktop) opens the dialog: "Its 5 subcategories go with it. 31 catalog products and 6 items on your lists will have no category. This can't be undone.", each clause only when its count is above 0 (b8: just "This can't be undone."). The product count comes from the catalog in the cache, the items from the usage address; while it loads, the dialog's text waits behind a skeleton line and Delete is disabled.
3. **Units page (c1 to c6).** Title "Units"; rows with the name, "step 0.5" and "61 products"; a tap opens "Edit unit"; "Add unit" pinned at the bottom on a phone, at the right of the title on a desktop. The form: Name, Step (starts at 1, `inputmode="decimal"`, parsed by `parseAmount`, refused at 0, below 0 or not a number). Delete: "61 catalog products will have no unit. Items on your lists keep “pack” as their label. This can't be undone." or "No catalog product uses it. …". Empty: "No units yet. Add the units you buy in, such as kg or pack."
4. **Haul (d1 to d6).** Folded: "The haul · €28.47" on a phone. Open header: "The haul", "€28.47", "of €36.54"; when `noPrice` > 0, "3 items have no price" (or "1 item has no price") on the line of "of €36.54", left-aligned under "The haul". Under the bar: "8 of 11 items" and "€8.07 to go". With `total` null, no money anywhere, as today. Chips show the line total. "Put all back" at the end of the drawer, disabled offline: the drawer closes, the items return, the toast "8 items put back" with "Undo" for 10 s; the count and the items Undo restores are those of the moment of the tap.
5. **Item unit.** Every place that shows an item's unit uses `unitText`; the edit form's unit picker shows the label as its current text until another unit is picked. When the unit picked was deleted meanwhile (the save answers 404 and the item still exists in the refetched list), the form stays open, the unit field shows the label, and under it: "This unit was deleted. Pick another or save without one."
6. **Optional labels.** Edit item: Quantity, Unit, Price, Category and Note are "(optional)"; the product form: Unit, Price and Category. Login, register, resend, category and unit forms have no optional field and stay unmarked.
7. **Not drawn.**
   1. Loading of the Units page: the catalog's skeleton rows.
   2. Offline: "Edit categories", "Add unit", the row menus' writes and "Put all back" are disabled; going offline inside the category mode keeps the mode, disables the handles, "Add category" and the menus' writes, and Done still works; a form saved offline keeps the window with the offline message.
   3. A long unit name wraps on the Units page and is cut with "…" in pickers.

### 2.6 Tests

As [`testing.md`](../development/testing.md) says: `tree.ts` and `haulAmounts` as unit tests, with fast-check properties for the tree (any sequence of creates, moves and deletes accepted by the rules leaves a tree with no loop, depth ≤ 5 and names unique per parent); the API against PostgreSQL, with concurrent moves; the screens with MSW; three E2E files for the walks of 1.6, each on a phone and a desktop size, with axe on the new forms and dialogs.

### 2.7 Living docs

[`architecture.md`](../architecture/architecture.md) (the data model, the tree lock, the label on items), [`threat-model.md`](../architecture/threat-model.md) (the new addresses), [`visual-design.md`](../architecture/visual-design.md) (category mode, the drag handle and slot, optional labels and `FieldRow`, the haul's amounts), [`stack-overview.md`](../architecture/stack-overview.md) (dnd-kit and why), a tool page `docs/development/tools/dnd-kit.md`, [`vite.md`](../development/tools/vite.md) (the `/units` chunk), [`NFR-4.13`](../requirements/NFR-non-functional-requirements.md#nfr-4) (the second address with 256 KiB), and the glossary (CSP is there; "category mode" if used as a term).

## 3. Plan and progress

✅ Part 1 approved by the owner on 2026-12-19. 🚧 The build is running.

### 3.1 Review Focus

1. Two tabs move A under B and B under A at the same moment: one wins, the other gets `inside_itself`, and no loop exists (task 4).
2. A category of height 3 is moved under a parent at depth 3: refused as too deep, also when the parent grows deeper in another tab first (task 4).
3. A drag's order is sent while another tab added a sibling: `order_stale`, the row returns, and a reload shows the true order (tasks 5 and 13).
4. A unit is deleted while an item editor with that unit is open in another tab: the save keeps the label, not a dangling ID (tasks 6 and 15).
5. "Put all back", then the toast's "Undo" after another item was checked meanwhile: only the 8 return to the haul, with their old times, and the new one stays (tasks 7 and 17).

### 3.2 Rules for every task

1. An implementer reads `CLAUDE.md` and parts 2 and 3 of this spec first, and runs `graphify query` before exploring code. A UI task also reads sections 6 and 7 of `visual-design.md` and looks at the mockup's pictures it names.
2. Every step list below ends with the same two steps, not repeated: the touched package's `typecheck`, `lint` and tests pass; commit and push, with the boxes ticked and part 4 updated.
3. Test names start with the criterion's ID where one applies.

### 3.3 Tasks

### Task 1: the shared contracts and the tree's rules

- **Files:** Create `packages/shared/src/tree.ts`, `packages/shared/src/haul.ts`. Modify `packages/shared/src/{catalog,items,api-error,index}.ts`, the fixtures with an item literal (`apps/web/src/test/`, `apps/api/src/test/`). Test `packages/shared/src/{tree,haul,catalog,items}.test.ts`.
- **Interfaces:** produces everything in 2.2.
- **Steps:**
  - [x] `tree.test.ts`: `depthOf` 1 at the top; `heightOf` 1 for a leaf, 3 for a chain of three; `moveRefusal` gives `inside_itself` for itself and for a grandchild, `too_deep` for height 3 under depth 3, `name_taken` for "MILK" beside "Milk" under the same parent and null under another, null for moving to its own parent with its own name.
  - [x] A fast-check property: any sequence of creates, moves and deletes, each applied only when its refusal is null, leaves no loop, depth ≤ 5 and names unique per parent.
  - [x] `haul.test.ts`, ITM-8.1 to 8.5: three priced items, one checked, and one without a price give total, inHaul, toGo and noPrice 1; no prices give total null; a line total of 0.333 kg × €1.00 rounds once per line.
  - [x] `items.test.ts`: `checkItemsSchema` refuses 0, 501 and a repeated ID; `unitLabel` of 101 characters fails.
- **Method and model:** subagent, Opus 5.5: the tree's rules guard against loops.
- **Read:** 2.2; [ITM-8](../requirements/ITM-list-items.md#itm-8); the fast-check part of [`testing.md`](../development/testing.md).
- **Decided before the start:** `listItemSchema.unitLabel` is required in answers; until task 2 adds the column, the API's item reading answers `unitLabel: null`, so every package stays green (task 2 replaces it with the column). `categoryLimits` and `unitLimits` go in `catalog.ts` beside the existing catalog limits.
- **Record:** 2e33f20..(this commit); Opus 5.5; review on Opus 5.5 approved, no fix round, 4 minors (log 18 to 21, three fixed by the coordinator); log 12 to 17. For task 2: replace the placeholder `unitLabel: null` in `toItem` (`apps/api/src/items/repository.ts`) with the column, and an absent `unitLabel` on create reaches the column as null (log 17).

### Task 2: the migration

- **Files:** Create `apps/api/drizzle/0008_*.sql` and its snapshot. Modify `apps/api/src/db/schema.ts`, `catalog/repository.ts` (`readCatalog`). Test `db/migration-data.test.ts`, `catalog/repository.test.ts`.
- **Interfaces:** produces 2.1; `readCatalog` answers units sorted by `compareNames` (in code, not SQL, so the server's order is the browser's).
- **Steps:**
  - [x] `migration-data.test.ts`: from `0007`, "MILK" beside "Milk" under one parent fails with 23505, under another parent or at the top level beside a child "Milk" does not; two top-level "Milk" fail; "KG" beside "kg" fails; items read back with a null label.
  - [x] UNT-1.8: `repository.test.ts`: a copied catalog reads its units as g, kg, l, ml, pack, pcs.
- **Method and model:** subagent, Opus 5.5: it changes existing users' data.
- **Read:** 2.1; 2.3 "Item unit" for the column's meaning only; [UNT-1](../requirements/UNT-units.md#unt-1).8; log 17; [Drizzle](../development/tools/drizzle.md) (migrations safe beside the old version).
- **Decided before the start:** the column is read into `toItem` and written on create (null when absent) in this task; the label rules of 2.3 (clearing on a picked unit, writing on unit delete, import) stay with tasks 6 and 7.
- **Record:** 4e54e8a..844dd9b; Opus 5.5; review on Opus 5.5 approved, one fix round by the implementer (the label check's test, log 25), not re-reviewed: a test-only change; log 22 to 27; `db:generate` confirmed empty by the coordinator.

### Task 3: creating and renaming categories

- **Files:** Create `apps/api/src/catalog/categories.ts` (routes and repository for categories). Modify `catalog/repository.ts` (`isNameTaken`), `limits/{limits,quotas}.ts`, `app.ts`. Test `catalog/categories.test.ts`, `limits/quotas.test.ts`.
- **Interfaces:** consumes tasks 1 and 2; produces `POST` and the rename of `PATCH /api/catalog/categories…`, `lockWorkspace(tx, workspaceId)`, `checkCategoryQuota`, `Limits.categories`.
- **Steps:**
  - [x] CAT-1.1: 201 at the top and under a category, at the end of its level; the same ID again 200 and one row; a guest without a workspace gets one.
  - [x] CAT-1.7: a taken name under the parent 409 with "Dairy & eggs already has a category named Milk."; at the top level "There is already a top-level category named Milk."; the same name elsewhere 201.
  - [x] LIM-1.5: a sixth level 409 `too_deep`; the 301st category 409 with the message of 2.3; two creates at once at the limit leave exactly 300.
  - [x] CAT-1.2: a rename 200; to its own name in another case 200; a foreign category 404; no session 401.
- **Method and model:** subagent, Sonnet 5.5.
- **Read:** 2.2 (`tree.ts`, limits, schemas, error codes); 2.3 intro, "The lock", the `POST` and `PATCH` rows, "Messages", "Name taken", "Quotas" and the `updated_at` rule in "Import"; [CAT-1](../requirements/CAT-categories.md#cat-1).1, 1.2, 1.7; [LIM-1](../requirements/LIM-limits.md#lim-1).5; [LIM-2](../requirements/LIM-limits.md#lim-2).1, 2.2.
- **Decided before the start:** this task's `PATCH` takes the whole `updateCategorySchema` but acts on `name` only; a `parentId` equal to the current parent is accepted; until task 4, a different one answers 400 [Bad Request] `invalid_input`, and task 4 replaces that with the move. `lockWorkspace` lives in `catalog/categories.ts` and is exported for task 6.
- **Record:** cd9d911..(this commit); Sonnet 5.5; review on Sonnet 5.5 needed fixes (Important: IDs compared case-sensitively, so an upper-case repeated ID answered 500), one fix round by the implementer, re-review addressed all but a comment's wrap, which the coordinator fixed; tests were written with the code, not first (report); log 28 to 39. For task 4: `PATCH` answers 400 `invalid_input` for a different `parentId`: replace it with the move. For task 6: `createUnitSchema` already lowercases its ID; lowercase the unit `:id` param as `categories.ts` does.

### Task 4: moving categories

- **Files:** Modify `apps/api/src/catalog/categories.ts`. Test `catalog/categories.test.ts`.
- **Interfaces:** produces the move of `PATCH`.
- **Steps:**
  - [x] CAT-1.3: a move to another parent lands at the end there; to the top level with `parentId: null`.
  - [x] CAT-1.4: under itself or a descendant 409 `inside_itself`; LIM-1.5: a subtree that would pass level 5 409 `too_deep`; CAT-1.7: a taken name at the new parent 409.
  - [x] CAT-1.5: A under B and B under A sent at once, 20 times: one 200 and one 409 each time, and the tree has no loop (a recursive query finds none).
  - [x] Review Focus 2: a parent made deeper in another transaction while the move waits for the lock: the move is refused.
- **Method and model:** subagent, Opus 5.5: concurrency.
- **Read:** 2.2 (`moveRefusal`); 2.3 "The lock", the `PATCH` row, "Messages"; [CAT-1](../requirements/CAT-categories.md#cat-1).3, 1.4, 1.5, 1.7; [LIM-1](../requirements/LIM-limits.md#lim-1).5; 3.1 points 1 and 2.
- **Decided before the start:** a rename and a move in one `PATCH` are checked together by `moveRefusal` with the new name; the concurrent test uses two separate connections (two transactions), not one pool's sequential queries.
- **Record:** 00185fc..(this commit); Opus 5.5; tests first (9 red, then green); review on Opus 5.5 approved, two minors fixed by the implementer (lock-wait test scoped to its database; a move-only 23505 answers 409), not re-reviewed: minors, and the lock-removal check still fails both concurrency tests; log 40 to 46. For task 5: a move leaves a gap in the old level's positions (log 41); the order route renumbers 0 to n−1.

### Task 5: ordering, deleting and the usage count

- **Files:** Modify `apps/api/src/catalog/categories.ts`. Test `catalog/categories.test.ts`.
- **Interfaces:** produces `PUT …/order`, `DELETE`, `GET …/usage`.
- **Steps:**
  - [x] CAT-2.1: an order of five writes positions 0 to 4, and `GET /api/catalog` answers that order; a list of a missing, extra or foreign ID 409 `order_stale`, nothing changed.
  - [x] CAT-3.1, 3.3: deleting removes the subtree; its products and items keep their rows with a null category; CAT-3.2: `usage` counts the user's items in the subtree, checked or not, and not another user's.
- **Method and model:** subagent, Sonnet 5.5.
- **Read:** 2.3 "The lock", the `PUT …/order`, `DELETE` and `GET …/usage` rows; [CAT-2](../requirements/CAT-categories.md#cat-2).1; [CAT-3](../requirements/CAT-categories.md#cat-3).1 to 3.3; 3.1 point 3; log 40.
- **Decided before the start:** `PUT …/order` and `DELETE` take `lockWorkspace` like the other category writes; `usage` reads without it. The `:id` params are lowercased as in task 3's fix.
- **Record:** 2da6f79..f4924d4 (and this commit); Sonnet 5.5; tests first (9 red, then green), api 837/837; review on Sonnet 5.5 approved with no fix round; log 47 to 50, point 49 (no test proves the lock on order and delete) left for `/finish-phase`. For task 7: deleting a category nulls `category_id` on products and items through the foreign keys, no code in the route.

### Task 6: the units API

- **Files:** Create `apps/api/src/catalog/units.ts`. Modify `limits/{limits,quotas}.ts`, `items/repository.ts` (the label rule of 2.3). Test `catalog/units.test.ts`, `items/routes.test.ts`.
- **Interfaces:** produces the unit addresses of 2.3, `checkUnitQuota`, `Limits.units`.
- **Steps:**
  - [x] UNT-1.2: create, rename, step change; the same ID again 200; UNT-1.7: "KG" beside "kg" 409 "A unit named kg already exists."; LIM-1.6: the 51st 409.
  - [x] UNT-1.3, 1.4: deleting "pack" sets the label "pack" on its items in every list, also checked ones, and null unit on products and items; a renamed unit is shown renamed on items (no label written).
  - [x] Item unit: a `PATCH` with a unit clears the label; with `unitId: null` or none keeps it; Review Focus 4: a `PATCH` with the deleted unit's ID 404 and the label stays.
- **Method and model:** subagent, Sonnet 5.5.
- **Read:** 2.3: "The lock", the unit rows, "Messages", the label rule; [UNT-1](../requirements/UNT-units.md#unt-1).2, 1.3, 1.4, 1.7; [LIM-1](../requirements/LIM-limits.md#lim-1).6; Review Focus 4; task 3's Record.
- **Decided before the start:** unit writes take `lockWorkspace` as category writes do; the unit `:id` param is lowercased as `categories.ts` does it; `checkUnitQuota` follows `checkCategoryQuota` (the duplication between the quota checks waits for the whole-branch review); a unit delete writes the label and nulls the unit in one transaction.
- **Record:** 5db74a0..6508e3b (and this commit); Sonnet 5.5; tests first (16 red, then green), api 853/853; review on Sonnet 5.5 approved; one fix round (the unit delete locks the unit row first, proved by a lock-wait test that fails without it; a test moved; a header rewrapped), not re-reviewed: minors, the fix carries its own failing-without-it test; log 51 to 57, point 53 (no test proves the lock on a unit create) left for `/finish-phase`. Deviation from Decided: only the create takes `lockWorkspace`; the delete takes the unit's row lock instead, which is what keeps Review Focus 4 under concurrency. For task 7: a unit's 409 names the stored unit through a read in the transaction; the 23505 net names the asked one.

### Task 7: checking many items, and the import

- **Files:** Modify `apps/api/src/items/routes.ts`, `items/repository.ts`, `import/{repository,matching}.ts`, `packages/shared/src/import.ts`, `docs/requirements/NFR-non-functional-requirements.md` (NFR-4.13's exception). Test `items/routes.test.ts`, `import/routes.test.ts`.
- **Interfaces:** produces `PATCH /api/lists/:listId/items`, `ImportSummary.ownCategoryCount`, `ownUnitCount`.
- **Steps:**
  - [x] LST-5.1: eight checked items set to null come back unchecked; LST-5.2: sent again with their former times, they are checked with those times; one ID of another list 404 and nothing changed; 500 items in 60 KB pass.
  - [x] Import: a guest item with the unit "box" the account lacks arrives with `unitLabel` "box"; a fresh guest copy gives counts 0; one added and one renamed category give 2; one added unit gives 1.
- **Method and model:** subagent, Sonnet 5.5.
- **Read:** 2.2 (`checkItemsSchema`); 2.3: the `PATCH /api/lists/:listId/items` row and "Import"; [LST-5](../requirements/LST-shopping-lists.md#lst-5).1, 5.2; [NFR-4](../requirements/NFR-non-functional-requirements.md#nfr-4).13; Review Focus 5 (the API's part: only the IDs sent change); task 6's Record.
- **Decided before the start:** the batch's 256 KiB limit and the 401 before the body follow the existing items batch route; an ID that is on another list, or unknown, gives 404 with nothing changed (one `UPDATE` in a transaction, row count checked). Import counts follow `ownProductCount`'s heuristic; check whether task 3 and task 6 writes set `updated_at` and `clock_timestamp()` as 2.3 "Import" requires, and fix it here when they do not.
- **Record:** 1a283df..2fb48aa (and this commit); Sonnet 5.5; tests first (7 red, then green), api 860/860; review on Sonnet 5.5 approved; one fix round of tests and tidying (413 test, matched-unit label test, one `unit()` call, a cast removed), not re-reviewed: test-only and trivial; log 58 to 67; the seed-category heuristic accepted (log 62). The 413 test alone does not prove 256 KiB (the default limit also refuses); with the 60 KB test passing, the limit is bracketed above 16 KiB. The writes of tasks 3 and 6 already set `updated_at` and `clock_timestamp()`. For task 8: `PATCH …/items` answers 200 `{ items }`; `ImportSummary` has `ownCategoryCount` and `ownUnitCount`, and the web's fixtures already carry them.

### Task 8: the web's data hooks

- **Files:** Create `apps/web/src/catalog/{use-categories,use-units}.ts`, `apps/web/src/lists/items/use-check-items.ts`. Modify `apps/web/src/api/client.ts`. Test beside each.
- **Interfaces:** consumes tasks 3 to 7; produces 2.4 points 1 and 2: `useSaveCategory`, `useReorderCategories(parentId)`, `useRemoveCategory`, `useCategoryUsage(id)`, `useSaveUnit`, `useRemoveUnit`, `useCheckItems(listId)`.
- **Steps:**
  - [x] A reorder is in the cache before the answer, and back as it was after a failure, with the toast; `order_stale` refetches the catalog.
  - [x] `name_taken`, `too_deep` and `inside_itself` reach the caller without a toast.
  - [x] Deleting a unit refetches the lists' items, so the labels show.
  - [x] UNT-1.8: a created "box" lands before "g" in the cache (g, kg, pcs becomes box, g, kg, pcs); "pcs" renamed to "each" moves before "g".
- **Method and model:** subagent, Sonnet 5.5.
- **Read:** 2.4 points 1 and 2; 2.3 (the addresses' answers and error codes, "Messages"); [UNT-1](../requirements/UNT-units.md#unt-1).8; 3.1 points 3 and 5 (the hooks' part); the Records of tasks 3 to 7; `apps/web/src/catalog/use-products.ts` as the pattern.
- **Decided before the start:** units sort in the cache with `compareNames` from `packages/shared` (as `readCatalog` does); MSW handlers for the new addresses go where the existing catalog handlers live; the hooks carry no UI text beyond the reorder failure's toast, whose wording follows `use-products.ts`.
- **Record:** fba0846..ece94a6 (and this commit); Sonnet 5.5; tests first, web 1118 passing; review on Sonnet 5.5 needed fixes (🟠 no test of the category writes' shared `scope`), one fix round, scoped re-review on Sonnet 5.5 addressed all (the scope test fails without `scope`); log 68 to 82, point 80 (three copies of `refetchIfLast`/`networkMode`) left for `/finish-phase`; the report file pushed by mistake and untracked (log 75). For later tasks: a failed reorder toasts "The order wasn't saved…" from `showNotSaved`; `order_stale` shows the server's message and refetches; `useCheckItems` is not optimistic and shows no toast, so task 16 reports its failure; a removed category or unit invalidates `["lists"]`.

### Task 9: the optional labels, the field row and bug #515

- **Files:** Modify `apps/web/src/components/ui/form-field.tsx`, `catalog/product-fields.tsx`, `lists/items/edit-item.tsx`, the `/design` page, `docs/architecture/visual-design.md` (section 6, "Forms and focus"). Test `form-field.test.tsx`, the existing form tests.
- **Interfaces:** produces `FormField.optional`, `FieldRow` (2.4 point 3).
- **Steps:**
  - [x] The fields of 2.5 point 6 read "(optional)" by their accessible name; required controls have `aria-required`.
  - [x] An E2E check at 360 px: in the edit item's row of Quantity and Unit, both inputs have the same top.
  - [x] Bug #515: run the web suite three times under load (`--maxWorkers` at the core count, with a CPU hog); find the shared state or timer behind the failure and fix it, or narrow the issue and file what was found; the result in 4.3.
- **Method and model:** subagent, Sonnet 5.5.
- **Read:** 2.4 point 3; 2.5 point 6; `visual-design.md` section 6, [Forms and focus](../architecture/visual-design.md#forms-and-focus); [ITM-8](../requirements/ITM-list-items.md#itm-8) where it names the edit form; bug [#515](https://github.com/luiki-dev/szop/issues/515) ("Two web tests fail under load and pass alone"); log 32 (the flaky items route test, an API test, not this bug).
- **Decided before the start:** " (optional)" is part of the label's text, so the accessible name carries it; the `/design` page shows one optional field and one `FieldRow`. Bug #515 is time-boxed to the three loaded runs and one hypothesis tested: when it is not found, comment on the issue with the runs' results and leave it open; a found fix gets its own `fix(web)` commit.
- **Record:** 62be26d..3d9b302 (and this commit); Sonnet 5.5; tests first; review on Sonnet 5.5 approved; one fix round (the E2E now also checks 280 px, where it failed without `FieldRow` on the desktop projects; Category's name asserted by role; `FormField` tidied), not re-reviewed: test changes and a class tidy; web 1126 of 1127, the one failure #515's catalog-page test without load (log 92, commented on the issue); #515 ⏳ partly fixed (ACC-3.11 in 7547c60), the issue stays open. The coordinator fixed the E2E typecheck, broken since task 3's `Limits` (d7dc597): every later task runs `pnpm typecheck` at the root, not one package. For later tasks: `aria-required` sits on the name inputs, not in `FormField`; `OptionalMark` is exported for fields outside `FormField`.

### Task 10: the category mode

- **Files:** Modify `apps/web/src/catalog/{catalog-page,catalog-view,catalog-tree}.tsx`. Create `catalog/category-row.tsx`. Test `catalog-page.test.tsx`. Pictures a1, a2, a8, a9.
- **Interfaces:** consumes task 8; produces the mode of 2.5 point 1, the row without drag (task 13 adds it).
- **Steps:**
  - [x] Entering hides the search, the counts, the products and "No category", shows the bar, the tools and "Add category"; Done restores the open categories and the search; Back from the mode does too.
  - [x] "Edit categories" is disabled offline; the empty state of a9 shows with no categories.
- **Method and model:** subagent, Sonnet 5.5.
- **Read:** 2.5 point 1 (its intro and 1.4) and point 7.2 (offline); the mockup `2026-12-19-PH-27-categories-units-and-amounts/mockups/categories-units-and-amounts.html`, pictures a1, a2, a8, a9; `visual-design.md` sections 6 and 7; [CAT-1](../requirements/CAT-categories.md#cat-1) where it names the catalog's editing; the Records of tasks 8 and 9.
- **Decided before the start:** the mode is page state in `catalog-page.tsx`, not a route, so Back leaves the mode through the same restore as Done (2.5 point 1); the row's ⋮ menu and "Add category" are rendered but wired in task 11 (a menu button without items is not shown yet); run `pnpm typecheck` at the root.
- **Record:** b8ad516..4d91b3d (and b5ed4bc, this commit); Sonnet 5.5; tests first; review on Sonnet 5.5: spec ❌, two Important (the mode bar drawn by the page against "The page frame", log 94's premise wrong; the focus lost on entering and leaving), one fix round: `useHeaderMode(label)` in the shell tints the title row and hides ☰, `PhoneHeader` gains a slot, focus goes to Done and back; scoped re-review on Sonnet 5.5 approved, three minors (log 99 to 101). Web suite 1136 passing, root typecheck and lint clean; `frame.spec.ts` and the catalog E2E 38 passed (coordinator), none of them enter the mode. For later tasks: the page puts its controls in the title row through `useHeaderSlot`/`useHeaderMode`, never its own bar; `ExpandCollapse` serves both toolbars; `CategoryRow` still repeats some of the tree's row classes (log 97).

### Task 11: the row menu and the category form

- **Files:** Create `apps/web/src/catalog/category-form.tsx`. Modify `catalog/category-row.tsx`, `lists/items/category-picker.tsx`. Test beside each. Pictures a3, b1 to b6.
- **Interfaces:** consumes tasks 8 to 10; produces `CategoryForm { category?, parentId?, onOpenChange }`, 2.4 point 4.
- **Steps:**
  - [x] CAT-1.1 and 1.3 through the form; "Add subcategory" fills Parent; the picker disables the category and its subtree with "This category".
  - [x] CAT-1.4, 1.7, LIM-1.5: each refusal under its field before sending, the server's 409 the same way; the quota's box above the buttons.
  - [x] CAT-2.3: "Move up" and "Move down" move by one, are disabled at the ends, and leave the focus on ⋮.
  - [x] After saving, the parent is open and the row shaded.
- **Method and model:** subagent, Sonnet 5.5.
- **Read:** 2.4 point 4; 2.5 point 1.1 (the row and its menu), point 2 (the form, b1 to b8) and point 7.2 (offline); the mockup's pictures a3, b1 to b6; [CAT-1.1, 1.3, 1.4, 1.7](../requirements/CAT-categories.md#cat-1), [CAT-2.3](../requirements/CAT-categories.md#cat-2), [LIM-1.5](../requirements/LIM-limits.md#lim-1); `visual-design.md` sections 6 and 7; log 100 and 101; the Records of tasks 8 to 10.
- **Decided before the start:** "Add category" in the title row (bottom bar on a phone) opens `CategoryForm` with no parent; the row's ⋮ menu's writes are disabled offline (2.5 point 7.2); fix log 100 here: leaving the mode while offline puts the focus on the page's heading (`tabIndex={-1}`) when Edit categories is disabled, with a test; correct `header-slot.ts`'s Purpose line to name `useHeaderMode` (log 101); run `pnpm typecheck` at the root; never `git add -f` under .sessions.
- **Record:** 0ba57f2..d542ff6 (and this commit); Sonnet 5.5; tests first; review on Sonnet 5.5 approved, no fix round; three minors (log 109 to 111). Web suite 1158 passing, root typecheck and lint clean. Log 100 and 101 fixed here. For later tasks: the online hook is `shell/use-online.ts`; `refusal()` is exported from `product-form.tsx`; `CategoryPicker` has the Parent mode; the row menu has no Delete yet (task 12); the refusal texts are part 2.3's (log 109).

### Task 12: deleting a category

- **Files:** Create `apps/web/src/catalog/delete-category.tsx`. Test beside it. Pictures b7, b8.
- **Steps:**
  - [x] CAT-3.2: the counts of b7 for 5 subcategories, 31 products, 6 items; each clause gone at 0; b8's sentence alone; Delete disabled while the usage loads.
  - [x] CAT-3.1: confirming removes the subtree from the tree.
- **Method and model:** subagent, Haiku 5.5: a dialog after an existing pattern.
- **Read:** 2.5 point 1.1 (the menu's Delete), point 2 (b7, b8) and point 7.2 (offline); the mockup's pictures b7, b8; [CAT-3.1, 3.2](../requirements/CAT-categories.md#cat-3); `visual-design.md` section 6; log 110 and 111; the Records of tasks 8 and 11.
- **Decided before the start:** add Delete as the last item of the row's ⋮ menu (`category-row.tsx`), disabled offline like the other writes, opening this dialog; the usage comes from `GET /api/catalog/categories/:id/usage` through task 8's hook; follow the existing delete-confirmation dialog of the lists or products; fix log 110 (reset `moved` after each menu close, with a test) and log 111 (give `main` `tabIndex={-1}` or point `finalFocus` at the page's heading, with a test); run `pnpm typecheck` at the root; never `git add -f` under .sessions.
- **Record:** 4db56d4..91b24b5 (and this commit); Haiku 5.5; tests first; review on Sonnet 5.5: spec ❌, two Important (a failed delete vanished the rows and lost the focus; no Delete in the form, missing from the coordinator's brief), one fix round: the delete waits for the answer, the dialog stays open on a failure, "Delete category" in the form; scoped re-review on Sonnet 5.5 approved, two minors (log 130, 131). Log 110 and 111 fixed. Web suite 1176 passing, root typecheck clean. For later tasks: the hook is `useRemoveCategory`, not optimistic; the focus-test flake of log 120 goes with bug #515 to `/finish-phase`.
- **Record:** 4db56d4..this commit; Haiku 5.5, run alone as the implementer. Tests first: the dialog's file failed to load (no module yet), the log 110 row test failed on the moved flag, and the menu-list and subtree page tests failed; 55 passing in the three catalog files after the code. Web suite 1168 passing; `pnpm typecheck` at the root passed; eslint and prettier clean on the touched files. Log 110 and 111 fixed (log 118, 119); log 112 to 120 for the calls, deviations and findings. Fix round 1 (review): the removal waits for the answer; the form's Delete category opens the same dialog (log 121 to 129). For later tasks: the row menu has Delete last, after a separator; `CategoryActions` has `onDelete`; the dialog is `DeleteCategoryDialog` with `category`, `catalog`, `opener` and `onOpenChange`, mounted by the page.


### Task 13: dragging and the keyboard

- **Files:** Modify `apps/web/package.json`, `catalog/category-row.tsx`, `catalog/catalog-tree.tsx`. Create `catalog/sortable-level.tsx`. Test `sortable-level.test.tsx`, `e2e/tests/categories.spec.ts` (the drag part). Pictures a4 to a7.
- **Interfaces:** consumes tasks 8 and 10; 2.4 point 5.
- **Steps:**
  - [x] CAT-2.2: Space, ↓, Space on Yogurt's handle sends the new order; Esc after ↓ sends nothing; the four announcements of 2.5 point 1.3, with the numbers.
  - [x] CAT-2.1: a mouse drag in E2E reorders, and the list page shows the new order; a drag never leaves its level.
  - [x] Review Focus 3: a 409 on drop puts the row back and shows the toast; an add followed at once by a drop sends them in order.
  - [x] The E2E CSP guard sees no violation during a drag.
- **Method and model:** subagent, Opus 5.5: touch, keyboard and screen reader together.
- **Read:** 2.4 point 5; 2.5 point 1.1 (Move up and Move down share the order call), points 1.2 and 1.3 and point 7.2 (offline); the Review Focus's point 3; the mockup's pictures a4 to a7; [CAT-2.1, 2.2](../requirements/CAT-categories.md#cat-2); `visual-design.md` sections 6 and 7; `testing.md` on E2E and the CSP guard; the Records of tasks 8, 10 and 11.
- **Decided before the start:** the three dnd-kit packages at the pinned versions are approved with part 1, so not a stop; the handles are disabled offline and while the order of their level is saving (2.5 point 7.2); a drop and Move up/down send the level's whole order through task 8's order hook, which shares the categories scope, so an add followed at once by a drop runs in order; a failed drop puts the row back from the cache and shows the toast; run `pnpm typecheck` at the root and the new E2E on the desktop and pixel projects; never `git add -f` under .sessions.
- **Record:** b7c0c9f..57dcd73 (and this commit); Opus 5.5; tests first; review on Sonnet 5.5: spec ✅, one Important (the handle, slot and lifted row outside `components/ui/`), one fix round: `components/ui/drag.tsx`, saving keyed on the level through `orderKey(parentId)`, a disabled handle cannot drag, `no-callout` on the handle; scoped re-review on Sonnet 5.5 approved (log 147). Web suite 1185 passing; the categories and design E2E pass on desktop-chromium and pixel; root typecheck clean. Open: the touch long press is a phone hand check (log 139); the screenshot baselines are an owner step (log 148). For later tasks: the order hook's key is `["catalog","order",parentId]`; drag elements are in `components/ui/drag.tsx`.

### Task 14: the Units page

- **Files:** Create `apps/web/src/units/{units-page,unit-form,delete-unit}.tsx`. Modify `routes.tsx`, `shell/menu.tsx`. Test beside each. Pictures c1 to c6.
- **Steps:**
  - [x] UNT-1.2, 1.5: add, rename, change the step; the step's refusals; UNT-1.7: a taken name under the field; LIM-1.6: the 50 message.
  - [x] UNT-1.6: the delete dialog with "61 catalog products" and with none.
  - [x] UNT-1.8: the page and the item editor's and product form's pickers list the units alphabetically.
  - [x] The menu's "Units" after "Catalog"; the route is its own chunk.
- **Method and model:** subagent, Sonnet 5.5.
- **Read:** 2.4 points 1 and 6; 2.5 point 3 (c1 to c6) and point 7 (offline, loading, long names); the mockup's pictures c1 to c6; [UNT-1.2, 1.5 to 1.8](../requirements/UNT-units.md#unt-1), [LIM-1.6](../requirements/LIM-limits.md#lim-1); `visual-design.md` sections 6 and 7; the Records of tasks 8, 9 and 12.
- **Decided before the start:** follow the category form and delete dialog of tasks 11 and 12 (refusals under the field before sending, the delete waits for the answer, the dialog stays open on a failure); the page's title-row control goes through `useHeaderSlot`, never a bar of its own; "Add unit" and the row writes disabled offline; the refusal texts are the server's of task 6; run `pnpm typecheck` at the root; never `git add -f` under .sessions.
- **Record:** ea465f7..c5223dc (and this commit); Sonnet 5.5; tests first; review on Sonnet 5.5: spec ❌, one Important (the unit delete was optimistic, against Decided), four minors; one fix round: the delete waits for the answer and drops the unit on success, a step above 9999 has its own message, the counts memoized, the order kept by the server and hooks only; scoped re-review on Sonnet 5.5 approved, minors only (log 160 to 162). Web suite 1222 passing; root typecheck clean. Open: no browser look at the page yet (log 154, task 18). For later tasks: `useRemoveUnit` is no longer optimistic; the units come sorted from the server and the hooks, `UnitField` does not sort.

### Task 15: the unit label on items

- **Files:** Modify every place that renders an item's unit (`lists/items/{item-row,item-cards,haul,edit-item,add-bar}.tsx` and `find-duplicate.ts`). Test the existing tests beside them.
- **Steps:**
  - [x] Review Focus 4: a save answering 404 for a deleted unit keeps the form open with the message of 2.5 point 5.
  - [x] UNT-1.3: an item with `unitId` null and `unitLabel` "pack" shows "2 pack" in its card, the haul and the duplicate question (a chip shows the name and line total, 2.5 point 4); the editor shows "pack" until another unit is picked, which then clears it.
- **Method and model:** subagent, Haiku 5.5: one helper in known places.
- **Read:** 2.3, the label rule; 2.5 point 5; the Review Focus's point 4; [UNT-1.3](../requirements/UNT-units.md#unt-1); the Records of tasks 6 and 14.
- **Decided before the start:** one shared helper renders an item's unit (the unit's name when `unitId` is set, else `unitLabel`), used in every file the task names; picking another unit in the editor clears the label, as the API of task 6 does; run `pnpm typecheck` at the root; never `git add -f` under .sessions.
- **Record:** 1bf3fc7..2b17533 (and this commit); Haiku 5.5; tests first; review on Sonnet 5.5: spec ❌, two Important (a save keeping the item's own unit closed on a 404; the unit message on any 404), four minors; one fix round: every editor save waits for the answer, a 404 refetches the list and shows the unit message only when the item is still there, the catalog price only after a successful save; scoped re-review on Sonnet 5.5 approved, minors only (log 178 to 181). Web suite 1229 passing; root typecheck clean. Fix round 2 (d6fb1f7..bf431fd, Sonnet 5.5, log 183 to 186, the owner's rule on long calls, log 182): a save without a unit ID closes at once, one with a unit ID waits with Save busy, Cancel disabled and Esc and ✕ blocked; the waits of tasks 11, 12 and 14 already comply; scoped re-review approved, minors (log 187); the Esc and ✕ fix carries its own failing-first test and was not re-reviewed. For later tasks: the editor's save closes at once only when it sends no unit ID; `unitText` renders an item's unit everywhere.

### Task 16: the haul's amounts and "Put all back"

- **Files:** Modify `apps/web/src/lists/items/haul.tsx`. Test `haul.test.tsx`. Pictures d1 to d6.
- **Steps:**
  - [x] ITM-8.1 to 8.5: the header, the folded button, the line under the bar, the chips and the no-price line for 3 and for 1; no money with no prices.
  - [x] LST-5.1, 5.2: "Put all back" sends one request, the toast "8 items put back" offers "Undo" for 10 s, which sends their former times; disabled offline. Review Focus 5: an item checked between the two stays in the haul.
- **Method and model:** subagent, Sonnet 5.5.
- **Read:** 2.2 (`haulAmounts`); 2.4 point 2; 2.5 point 4 (d1 to d6) and point 7.2 (offline); Key decisions 7 and 9 and refinement 4 of part 1; the Review Focus's point 5; the mockup's pictures d1 to d6; [ITM-8.1 to 8.5](../requirements/ITM-list-items.md#itm-8), [LST-5.1, 5.2](../requirements/LST-shopping-lists.md#lst-5); `visual-design.md` sections 6 and 7, "Loading and transitions" and the save-state rules; log 182; the Records of tasks 7, 8 and 15.
- **Decided before the start:** the amounts come from `haulAmounts` of task 1, never summed again in the component; "Put all back" and its Undo can be undone, so by the save-state rule (log 182) they act at once and stay silent while in flight, speaking only through the error toast on a failure; both go through task 8's `useCheckItems`; the Undo sends only the 8 items' former times, so an item checked between the two stays in the haul; run `pnpm typecheck` at the root; never `git add -f` under .sessions.
- **Record:** bee4d74..004c670 (and this commit); Sonnet 5.5; tests first; review on Sonnet 5.5: spec ❌, two Important ("Put all back" and Undo not at once for the haul, against key decision 9 and log 182; no in-flight test), five minors; one fix round: `useCheckItems` optimistic with rollback of only the items sent, one mutation scope per list so an Undo goes after the first call, held-answer page tests, the no-price line on the "of" line as d3; scoped re-review on Sonnet 5.5 approved, minors only (log 196 to 198). Web suite 1246 passing; root typecheck clean. Deviation: "Put all back" sits under the scrolled rows (log 191). For later tasks: `useCheckItems` is optimistic; no browser look at d1 to d6 yet.

### Task 17: the import warning and the E2E walks

- **Files:** Modify `apps/web/src/import/import-page.tsx`. Create `e2e/tests/units.spec.ts`; extend `categories.spec.ts` and `items.spec.ts`. Test `import-page.test.tsx`.
- **Steps:**
  - [x] ACC-4.10: the line names the non-zero counts: "2 products, 1 category and 1 unit you added or changed in this browser will be lost."; nothing at all at 0.
  - [x] The three walks of 1.6, on a phone and a desktop size, with axe on the category form, the unit form and both delete dialogs.
- **Method and model:** subagent, Sonnet 5.5.
- **Read:** part 1 point 6 (the walks) and point 7.7 (the risks); the Review Focus's point 5; [ACC-4.10](../requirements/ACC-accounts-and-guest-mode.md#acc-4); `testing.md` on E2E, axe and the CSP guard; log 148; the Records of tasks 13, 14 and 16.
- **Decided before the start:** the e2e server's limits already allow 300 categories and 50 units (d7dc597); new screenshot baselines are an owner step through `e2e-baselines` (log 148), so the walks assert roles and text and take no new screenshots; run the new and extended specs on the desktop-chromium and pixel projects; never dispatch a workflow; run `pnpm typecheck` at the root; never `git add -f` under .sessions.

### Task 18: the screenshots and the design page

- **Files:** `e2e/tests/screenshots.spec.ts` and its pictures, the `/design` page.
- **Steps:**
  - [x] Screenshots of the category mode, the Units page and the open haul, light and dark, looked at against the mockup.
- **Method and model:** native, Opus 5.5: judging against the mockup.
- **Record:** 87272a1..d75ab3e (and this commit); native, Opus 5.5; five pictures added and one changed (log 210), looked at locally against a2, c1, c6, d3 and d6 and not committed; the look found a visitor's units in seed order, fixed with a failing-first route test (log 211); two differences from the mockup kept (log 212, 213); `/design` needed nothing new. No review: a native task's work goes to the whole-branch review. For later tasks: the baselines of the five new pictures and the changed one are the owner's `e2e-baselines` step (log 148).

### Task 19: the living docs

- **Files:** the documents of 2.7; `docs/requirements/*` and the index for the delivered criteria.
- **Steps:**
  - [x] Each document of 2.7 says what this spec changed; each delivered criterion is ✅ with its test named.
- **Method and model:** native, Opus 5.5: it needs what every earlier task settled.
- **Read:** part 2.7; the Records of tasks 1 to 18; `.claude/rules/docs-style.md`; the requirement files of CAT, UNT, ITM, LST, LIM and ACC and the index.
- **Decided before the start:** a criterion is ✅ only with a test that names it; one delivered only in part stays as it is and the gap goes to 4.3.
- **Record:** d24e717..d9317de (and this commit); native, Opus 5.5; the documents of 2.7 updated (`architecture.md`, `threat-model.md`, `visual-design.md`, `stack-overview.md`, the new `tools/dnd-kit.md`, `vite.md`, the glossary; NFR-4.13 and `testing.md` were done in earlier tasks); 33 criteria ✅, CAT-3.3 stays 🚧 (log 214); three tests named and three added so each ✅ has a test (log 215, 216); requirement lines and the index recounted. For later tasks: OP-041's PH-27 and PH-51 parts are ticked at `/finish-phase` (log 214).

### Task 20: the mutation run

- **Files:** `packages/shared/src/{tree,haul}.ts`; `apps/api/src/catalog/{categories,units}.ts`; `apps/api/src/limits/quotas.ts`; `apps/web/src/catalog/sortable-level.tsx`. They fall under [CAT](../requirements/CAT-categories.md), [UNT](../requirements/UNT-units.md), [ITM](../requirements/ITM-list-items.md), [LIM](../requirements/LIM-limits.md) and [ADR 0071](../decisions/0071-list-items-phase-details.md).
- **Steps:**
  - [x] Every survivor is triaged as [`CLAUDE.md`](CLAUDE.md#the-build) says, the result in 4.3.
- **Method and model:** native, Opus 5.5: judging survivors needs the decisions.
- **Read:** `docs/specs/CLAUDE.md`, the build's triage of survivors; [StrykerJS](../development/tools/stryker.md); the Records of tasks 1 to 7 and 13.
- **Decided before the start:** one `pnpm test:mutation --mutate` run over the six files, with PostgreSQL up; a survivor is killed by a test, marked equivalent with a `Stryker disable` reason, or ⏳ deferred with a reason in 4.3.
- **Record:** dd8c50b..5d523bc (and this commit); native, Opus 5.5; the score went from 87.50 to 100 in all six files over three reruns (log 218); a `refactor` commit removed unreachable branches (log 219); the kills and the 26 accepted mutants are in log 220 and the code; nothing deferred.

## 4. Log

Sections 4.1 to 4.3 are in [the log file](2026-12-19-PH-27-categories-units-and-amounts/2026-12-19-PH-27-categories-units-and-amounts.log.md).

### 4.4 Questions waiting for the owner

None.

### 4.5 The state

The build is done and the PR is open; next: the owner's validation. (Limit stops at 16:46Z and at 19:57Z; resumed at 18:02Z and at 23:02Z.)

### 4.6 Summary

**Delivered.** The three phases as part 1 describes them: own categories in a category mode of the catalog, created, renamed, moved, reordered by drag, keyboard and menu, and deleted with their counts ([PH-27](../roadmap.md#ph-27-categories)); a Units page to add, rename and delete units with their step, an item keeping a deleted unit's name ([PH-51](../roadmap.md#ph-51-units)); the haul's amounts, "N items have no price" and "Put all back" with "Undo" ([PH-21](../roadmap.md#ph-21-shop-in-a-store)). Also "(optional)" on every form's optional fields ([OP-171](https://github.com/luiki-dev/szop/issues/522)) and the import naming lost own categories and units. All criteria of 1.5 are ✅, each with a test named by its ID, except [CAT-3.3](../requirements/CAT-categories.md#cat-3), which stays 🚧 for the template items of PH-28. The decisions and the rejected options are in [ADR 0093](../decisions/0093-categories-units-and-amounts-phase-details.md).

**Decided alone,** what you may notice (the rest is in 4.1):

1. The Edit item form waits for the server's answer before it closes, so a unit deleted meanwhile is said in the form (4.1 points 163 and 169, after your remark on long calls).
2. A new or moved category is revealed like a saved product: its parents open, the page scrolls to it and it is shaded (point 104).
3. A category without subcategories shows in the mode with its handle, name and pill, but no chevron (point 93).
4. The form's refusal texts are part 2.3's, the same as the server's, not the mockup's b3 to b5: b3 no longer names the category (point 109).
5. The haul's drawer shows its title once and the "no price" line without the ⓘ of d3 (point 212).
6. Units keep their alphabetical place everywhere, and the Units page reads "step 0.5 · 61 products" in lower case (points 151, 152).

**Deviations,** the ones that matter (the rest is in 4.2):

1. On a desktop, "Edit categories" sits in the header beside Add product, and on a phone above the tree, since the shell owns the title row (4.2 point 94).
2. The category delete waits for the server instead of removing at once, as b7 asks (point 132).
3. The drag uses a mouse sensor and a touch sensor (250 ms long press) instead of one pointer sensor, which would drag at a finger's touch (point 149).
4. "Put all back" stays under the drawer's scrolled rows, always in view, not at their end (point 191).

**Significant code changes:**

1. `apps/api/drizzle/0008_nebulous_nebula.sql`: the item's unit label, the unique names of categories and units, the label's length.
2. `packages/shared/src/tree.ts`: the tree's rules (depth, loops, sibling names), run by the form and the server.
3. `apps/api/src/catalog/categories.ts`: the category routes behind the workspace lock, with `order_stale`.
4. `apps/api/src/catalog/units.ts`: the unit routes; a delete writes the name into the items' label under a row lock.
5. `apps/api/src/items/repository.ts` and `routes.ts`: `PATCH /lists/:listId/items`, checking up to 500 items in one `UPDATE`.
6. `packages/shared/src/haul.ts` and `apps/web/src/lists/items/haul.tsx`: the amounts, "Put all back" and its Undo.
7. `apps/web/src/catalog/sortable-level.tsx`: the drag, one dnd-kit context per level, with its announcements.
8. `apps/web/src/catalog/catalog-page.tsx`, `category-row.tsx`, `category-form.tsx`, `delete-category.tsx`: the category mode.
9. `apps/web/src/units/`: the Units page, its form and its delete.
10. `apps/web/src/components/ui/form-field.tsx`: "(optional)", `FieldRow` and the field hint.

**Findings:** all in 4.3 with what was done. The whole-branch review found nothing critical, one important problem (the Undo after an item removed meanwhile, fixed) and five minor ones (three fixed, two dropped with reasons, points 221 to 227). Of the build's own, the open ones were fixed, dropped with a reason or filed (points 228 to 234): bug [#547](https://github.com/luiki-dev/szop/issues/547) (the message after saving an item removed meanwhile), and bug [#515](https://github.com/luiki-dev/szop/issues/515) stays open with its new sightings. After the PR opened, the CI pictures showed the Quantity stepper overflowing into Unit and hiding +: fixed (point 235).

**Checks on the final code:** `pnpm check` passes; E2E 370 passed, 59 skipped, 0 failed (on `3e5e558`). Mutation testing of the six files with logic: 87.50 at first, 100 in all six after the triage, the rest accepted in the code with reasons (points 218 to 220).

**Checked by hand:** nothing yet; `/demo-check` runs the checks of 1.6 with those the diff calls for.

**For you:**

1. The hand checks the tests cannot do: the long-press drag on a phone (point 139), the focus after a move and after a delete in a real browser (points 108, 131), and [CAT-2.2](../requirements/CAT-categories.md#cat-2) with a screen reader.
2. Run `e2e-baselines` again, on the fixed stepper: 10 new pictures, 31 renewed, mostly by the new Units entry in the menu (points 148, 235).
3. Move the mockup's artifact to `projects/szop/2026-12-19-PH-27-categories-units-and-amounts/`.
4. Look at points 4 and 5 of "Decided alone": both keep the code's texts over the mockup's.

**Weekly limit:** the phase used 32% of a week (`scripts/token-usage.py`); the week stood at 72% at the end, with its reset on 2026-12-27.
