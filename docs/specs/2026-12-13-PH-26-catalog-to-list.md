# From the catalog to the list (PH-26 + PH-23 + PH-24)

The spec of one implementation for three roadmap phases: own products, the smart add field and the catalog browser. The rules for this file are in [`CLAUDE.md`](CLAUDE.md).

## Contents

- [1. For the owner](#1-for-the-owner)
- [2. Design](#2-design)
- [3. Plan and progress](#3-plan-and-progress)
- [4. Log](#4-log)

## 1. For the owner

### 1.1 Goal

Typing whole names of things you buy often ends: the add field suggests them. Many products go from the catalog to a list in one visit. The catalog becomes yours: you add niche products and prices, and the prices tell you, while shopping, what a thing costs.

### 1.2 Scope

1. **In:**
   1. [PH-26](../roadmap.md#ph-26-catalog-and-units) without units: adding, editing and deleting products, prices, "Update catalog price".
   2. [PH-23](../roadmap.md#ph-23-smart-input): suggestions, the quantity step, the duplicate question, "Save to catalog", steps per unit, editing an item in the haul.
   3. [PH-24](../roadmap.md#ph-24-catalog-browser): the catalog browser of a list.
   4. The parts for these phases of [OP-041](https://github.com/luiki-dev/szop/issues/100), [OP-045](https://github.com/luiki-dev/szop/issues/112) and [OP-047](https://github.com/luiki-dev/szop/issues/111), the whole of [OP-170](https://github.com/luiki-dev/szop/issues/519), and the bugs [#305](https://github.com/luiki-dev/szop/issues/305), [#331](https://github.com/luiki-dev/szop/issues/331) and [#434](https://github.com/luiki-dev/szop/issues/434).
2. **Out:** own units ([PH-51](../roadmap.md#ph-51-units)), [PH-21](../roadmap.md#ph-21-shop-in-a-store), the currency, own categories, importing a guest's own products into an account.

### 1.3 Key decisions

The numbers in brackets are the decisions of the brainstorm, in `.sessions/brainstorm/2026-12-13-ph-26-catalog-to-list/`. The pictures are in [the mockup](2026-12-13-PH-26-catalog-to-list/mockups/catalog-to-list.html) ([artifact](https://claude.ai/artifact/1P36xQqjmzmGVUYDp19vgK)).

| # | Decision | Why | Rejected |
|---|---|---|---|
| 1 | Up to five suggestions from the first letter: products already on your lists first, by how many items have the name now, the best one nearest the field (5, 27, 28) | What you buy often is one tap or one ↑ away | The best one on top; a new table of purchases |
| 2 | A pick adds the product at once (unless the question of decision 4 comes first), then asks for an optional quantity; "Ask for quantity" turns the question off (6, 18, 19) | The item is safe even if you leave the question | A starting quantity of 1 |
| 3 | Enter adds the typed text; a name equal to a product's acts as picking it (7, 32) | What you typed is never replaced by a guess | Enter takes the best suggestion |
| 4 | A name already on the list or in the haul always asks: increase or add separately (8, 17, 34) | You decide, whatever the units; adding happens while shopping too. The browser marks such products instead, and they cannot be ticked | Asking only when the units match; ignoring the haul |
| 5 | Every unit has a step: kg 0.5, g 100, l 1, ml 100, others 1 (16) | − and + make sense for grams | A step per product; a starting value |
| 6 | Product names are unique, ignoring case; only the name is required (12, 20) | A name finds its product, so items need no link to one | A product reference on each item |
| 7 | "Update catalog price" in the item's edit, off until ticked (22, 23) | A one-off price does not change the catalog by accident | Always updating; hiding the checkbox |
| 8 | The browser stays open while you tick; one button adds all or nothing (3, 10) | Inspiration and fast adding, from several categories | Closing after each product |
| 9 | Leaving the browser or "Deselect all" asks first when more than 3 products are ticked; reloading or closing the tab does not ask (24, 29) | A slip costs a few taps at most | No question; always asking |
| 10 | A tap on an item in the open haul edits it; only ↶ puts it back (30) | The real price is known at the shelf, after the item is checked | Put back, edit, check again |

### 1.4 Refinements against the conversation

Not decided in the brainstorm; Claude's proposals, approved with part 1 or changed.

1. **The haul in the duplicate question** (your objection in the criteria review, picture 2.1a): "Increase to 3 l" changes the item in the haul and leaves it there; "Add separately" puts a new one on the list; with Milk in both places the question is about the one on the list.
2. **The order of suggestions never bought:** names that start with the text, then the other matches, alphabetically.
3. **A quantity typed and left** (a tap elsewhere instead of Enter) is saved when it is a number.
4. **Removing an item from the edit over the haul** returns to the haul, with the usual "Undo".
5. **The import question** gets one line, agreed in words and not drawn: "2 products you added or changed in this browser will be lost." A guest with own products and no lists gets no question, as today, so no warning either.
6. **Suggestions need the catalog.** When it did not load, the add field works as today: no suggestions, no offers.
7. **The catalog page becomes a separate download,** so the first screen stays within [NFR-3.1](../requirements/NFR-non-functional-requirements.md#nfr-3).

### 1.5 Acceptance criteria

1. **Whole:** [ITM-2.1, 2.2, 2.3, 2.5, 2.7, 2.8](../requirements/ITM-list-items.md#itm-2); [ITM-3.1, 3.2](../requirements/ITM-list-items.md#itm-3); [ITM-4.1, 4.2](../requirements/ITM-list-items.md#itm-4) (4.3 was dropped by the owner at the hand checks, 4.1 point 108); [ITM-5.1 to 5.6](../requirements/ITM-list-items.md#itm-5); [ITM-6.2, 6.4 to 6.6](../requirements/ITM-list-items.md#itm-6); [ORD-1.7](../requirements/ORD-list-display-and-ordering.md#ord-1); [PRD-1.1 to 1.7](../requirements/PRD-catalog.md#prd-1); [PRD-3.1](../requirements/PRD-catalog.md#prd-3); [LST-1.10](../requirements/LST-shopping-lists.md#lst-1); [ACC-4.10](../requirements/ACC-accounts-and-guest-mode.md#acc-4); [LIM-1.4](../requirements/LIM-limits.md#lim-1); [APP-1.10](../requirements/APP-app-wide-behavior.md#app-1).
2. **In part:** [LIM-1.8](../requirements/LIM-limits.md#lim-1) (adding from the catalog); [LIM-2.1, 2.2](../requirements/LIM-limits.md#lim-2) (product names).
3. **Outside the requirements:** the catalog's search field has a `name` (#331); Firefox's password manager leaves the add field alone (#434).

### 1.6 How the owner validates

1. **Local, about 20 minutes:** add a product with a price; find it in the add field; pick it with a quantity; add it again and increase; type an unknown name and save it to the catalog; tick five products in the browser, try to leave, add them; check one, open the haul, correct its price with "Update catalog price".
2. **AWS:** the same short walk on a phone.
3. **Checked by hand:** [LST-1.10](../requirements/LST-shopping-lists.md#lst-1) and [ITM-2.5](../requirements/ITM-list-items.md#itm-2) on an iPhone (the keyboard opens; "Done" shows), on AWS; #434 in Firefox with the password manager on, local.

### 1.7 How it is built, time and risks

1. **Method and models:** 22 tasks in four groups. Subagents on Sonnet 5.5; Opus 5.5 for the migration and for the add field's two hardest tasks (focus, keyboard and touch together). The whole-branch review on Opus 5.5.
2. **Review level: `critical`,** because the data model changes and the existing workspaces are migrated.
3. **Mutation testing: yes,** one narrow run on the new logic (task 22).
4. **Approved with this part, so not stops:** the migration (a price and a unique name for products, a step for units), four new API addresses for products, adding many and increasing.
5. **Time:** 7 to 8 five-hour windows, over several days. When it runs late, the "Ask for quantity" switch goes first (the quantity step itself stays), then the PR is opened with the browser moved to a PR of its own.
6. **Weekly limit:** 🟠 tight. 46% is used on 2026-12-13, and this needs 40 to 50%, so it may run out before the last tasks; the build then waits for the reset, with the state in part 4.
7. **Risks:** the keyboard on iPhone may not open after "Create", since the focus comes after the server's answer; the add field gets four things that can stand above it, and only one may show at a time.
8. **Lenses:**
   1. Does it need building: the suggestion list's keyboard and screen-reader behaviour comes from Base UI's `Autocomplete`, already installed, not from own code.
   2. Cost: nothing on AWS.
   3. Data migration: every existing unit gets its step; names are already unique, since every catalog is still a copy of the seed.
   4. Future debt: an item finds its product by name, so renaming a product breaks the connection with older items; accepted with decision 6.

## 2. Design

### 2.1 Data model

Migration `0007`, safe for the old version running beside it ([Drizzle](../development/tools/drizzle.md)): only additions.

1. `units.step`: integer, thousandths, not null, default 1000, check 1 to 9,999,000. Backfill in the same file: `kg` 500, `g` and `ml` 100000. The default stays, since the old version inserts units without a step.
2. `products.price`: integer, cents per unit, nullable, check 0 to 9,999,999.
3. A unique index `products_workspace_id_name_key` on `(workspace_id, lower(name))`.
4. `seed.yaml`: `units` becomes a list of `{ name, step }`, the step in units (0.5), read into thousandths. The unit IDs depend on the name only and do not change. Seed products have no price.

"The same name" is `sameNameKey` in the browser and `lower()` in the database; names are stored trimmed and in NFC. Both agree on letters such as Ż because the database has a UTF-8 locale (the local image and RDS default to `en_US.UTF-8`); a test holds it.

### 2.2 Shared contracts (`packages/shared`)

- `catalogUnitSchema` gains `step: number`; `catalogProductSchema` gains `price: number | null`.
- `catalogResponseSchema = catalogSchema.extend({ timesListed: z.record(z.string(), z.number().int()) })`: product ID to the number of items with its name on the user's lists, checked or not, only where above 0. `CatalogResponse` is its type.
- `productLimits = { name: 100, perWorkspace: 2000, price: itemLimits.price }`.
- `createProductSchema` (`id` UUID, `name`, `categoryId`, `unitId`, `price`, the last three nullable and defaulting to null), `updateProductSchema` (the same without `id`, all optional and without defaults, so a field left out stays as it is; at least one).
- `createItemsSchema = { items: CreateItem[] }`, 1 to 500, IDs distinct; `increaseItemSchema = { by }`, within `itemLimits.quantity`.
- `stepOf(unitId, units): number`, 1000 without a unit or with an unknown one; `increased(quantity, step): number` = `(quantity ?? step) + step`. It serves the duplicate question only; − and + in the edit form start an empty quantity from 0, as today.
- `api-error.ts`: the code `name_taken` (409).

### 2.3 API

Every address but `GET /api/catalog` needs a session and answers 401 [Unauthorized] without one; the browser then signs a guest in and retries, as for lists. Every lookup, also of a repeated ID, stays within the caller's workspace: an ID that exists only in another workspace is free here: a create makes the product in the caller's own workspace and shows nothing of the other, and a change or delete answers 404. The general request limit covers the new addresses.

| Address | Does | Answers |
|---|---|---|
| `GET /api/catalog` | as today, with `timesListed`; a visitor without a workspace gets the seed and `{}` | 200 [OK] |
| `POST /api/catalog/products` | creates; the workspace is made on first use (`ownWorkspace`), so a guest without a list can add one; a repeated ID answers the stored product | 201 [Created], 200 [OK], 404 [Not Found] for a foreign category or unit, 409 [Conflict] `name_taken` or `quota_exceeded` |
| `PATCH /api/catalog/products/:id` | changes the given fields; `ownWorkspace` first, so a guest can change a seed product | 200 [OK], 404, 409 `name_taken` |
| `DELETE /api/catalog/products/:id` | deletes; `ownWorkspace` first; a missing product is 404 | 204 [No Content], 404 |
| `POST /api/lists/:listId/items/batch` | inserts all or nothing, in one transaction; repeated IDs are kept as stored | 201 with `{ items }`, 404, 409 `quota_exceeded` |
| `POST /api/lists/:listId/items/:id/increase` | `quantity = least(coalesce(quantity, by) + by, max)` in one `UPDATE` | 200 with the item, 404 |

- **Messages:** "Milk is already in the catalog."; "You've reached the limit of 2,000 products. Remove some to make room."; for the batch "Nothing was added. This list has 498 items and the limit is 500. Untick some products here.", where 498 is the count before the insert: the count after it minus the rows really inserted, so a repeated batch is never refused for its own rows.
- **Quota:** `checkProductQuota(tx, workspaceId, max)` beside the other two, locking the workspace's row; `Limits` gains `products: 2000`, which `CounterName` excludes, as it does `lists`. `checkItemQuota`'s `message` becomes a function of the count, as in `checkListQuota`.
- **The batch** has its own insert: `insertItem` answers null for a foreign ID or category without failing, and the batch must throw to roll back.
- **An increase** is never sent again by itself after a lost answer; the list is read again instead.
- **A unique violation** (23505 on the name index) ends the transaction and is turned into `name_taken` outside it.
- **Import summary:** `ImportSummary` gains `ownProductCount`: the guest's products whose `created_at` differs from their workspace's (the seed copy is made in the workspace's transaction and keeps its `now()`, so a copied row has the same time; `insertProduct` writes `created_at` with `clock_timestamp()`, so a product made by the first write, in the transaction that makes the workspace, differs too) or whose `updated_at` differs from their `created_at`.

### 2.4 Web: shared pieces

1. **`useCatalog`** goes stale after one minute instead of never; product changes write the cache at once and refetch. Logging out removes it.
2. **`CatalogView`** (`catalog/catalog-view.tsx`): search, counts, expand and collapse, the tree; used by `/catalog` and the browser. It takes `renderProduct(product, level)` and a line for the right of the counts.
3. **`useEntryState(name, initial)`** (`shell/use-entry-state.ts`): state kept in `sessionStorage` under the history entry's key, as the scroll position is. `/catalog` keeps the search text and both sets of open categories in it (#305). Unreadable storage means plain state.
4. **`FormWindow`** (`components/ui/form-window.tsx`): the sheet on a phone, the centered dialog from `lg`, taken out of `EditItem` with its look and behaviour kept; the product form uses it. It takes `open`, `onOpenChange`, `title`, `finalFocus`, `picking` (the picker fills the dialog) and its content; the form draws the category picker itself, as `components/ui/` imports no feature code, and what is about items only (the focus after a removal) stays in `EditItem`. The fields both forms share come out into `catalog/product-fields.tsx` as four fields, name, unit, price and category, each taking the result of `register` and what it shows, so any form can lay them out; the quantity with − and +, and the line's total, are the item's and stay in `EditItem` (a product has no quantity). `FormField` and `fieldControl` (`components/ui/form-field.tsx`) are the label and error around any control.
5. **`useLeaveQuestion(active)`** (`shell/leave-question.tsx`): answers `{ asking, stay, leave, release }`. React Router allows one active blocker, so `AppShell` keeps the only one: it blocks while a save runs (and resets, as today) or while a page's question is active (and lets that page ask).
6. **Routes:** `/catalog` becomes a lazy chunk, its skeleton staying in the entry chunk; `/lists/:id/add` is new, lazy, and loads the list and the catalog.

### 2.5 What the user sees

The mockup's pictures are the reference; the numbers are its pictures. This adds what they cannot show.

1. **The add field (1.1 to 1.7).** A catalog button left of the field opens the browser. Above the field stands one thing at a time, the first that applies: the quota's refusal, the duplicate question, the suggestions, the "Save to catalog" offer.
   1. Suggestions: products whose name holds the text, ignoring case and accents (`findMatch`). Right of the name: "€1.29 / l", or the unit alone. On a phone the list behind is dimmed by the layer of [ITM-2.6](../requirements/ITM-list-items.md#itm-2), the only one: a tap on it closes the keyboard and, with it, the box. On a desktop nothing is dimmed. ↑ from the field reaches the lowest row. Esc closes the box and keeps the text. The highlight's border is drawn whole, also at the box's rounded corners.
   2. The quantity step: the field becomes "Quantity" of the named item, with its unit, empty, `inputmode="decimal"`, and a "Done" button. Enter or "Done" saves and returns to the add field; empty saves nothing; not a number shows the edit form's message and stays. Leaving saves a valid number.
   3. "Ask for quantity" in the ⋮ menu: `localStorage` key `szop-ask-quantity`, only the off state stored, after the pattern of `checkbox-side.ts`.
   4. The field's `name` is `item` and it carries the password managers' opt-out attributes (#434).
2. **The duplicate question (2.1 to 2.2).** "**Milk** is already on the list (2 l)." or "… already in the haul (2 l)."; without a quantity, no brackets. It comes before anything is added, also for a pick. "Add separately" and "Increase to 3 l", the main one last; after "Add separately" a picked product goes on to its quantity, a typed text and "Increase" return to the add field. After "Increase" the question stays for another 500 ms, in which its buttons do nothing, so a double press counts once and never lands behind it (4.1 point 108). ✕, Esc or changing the text closes it and keeps the text. Among several with the name, the one on the list wins over the haul, then the newest. When the increase would pass the largest quantity, only "Add separately" shows.
3. **"Save to catalog" (2.3, 2.4).** After adding a name the catalog lacks: "**Birthday candles** isn't in your catalog. Save to catalog" and ✕; it stands until the next letter. The form "Add product" opens with the name filled. Saving also puts the category, unit and price on the item, only those filled in, and only if it still exists, on the list or in the haul.
4. **Editing an item (2.5, 2.7, 2.8).** − and + use the step of the unit chosen in the form; − is disabled when the result would be 0 or less. "Update catalog price" stands under the price for an item whose name in the form is in the catalog. The line under it says "Same as in the catalog" (disabled) or "€1.29 / l → €1.49 / l" ("no price" for an empty one, the unit after it as after a price: "no price / kg → no price / g"); with an unreadable price it is disabled and the line stays empty, so the box always takes two lines (4.3 point 64). Back to the same values it disables and unticks, and on another product it unticks: the tick belongs to the product it was given for. Save sends the item and the product (its price and unit together, nothing else) separately; a failure of one shows its own "not saved" toast; the product's names it: "Milk's catalog price wasn't saved." A tap on a haul row opens the same window over the open haul; closing returns there with the focus on the row.
5. **The browser (3.x).** Title "Add to <list>" with ←. A row is a checkbox with its whole width tappable. "4 selected" and "Deselect all" show from the first tick; a closed category shows "2 selected". The bar's button is "Add items", disabled, at 0, then "Add 1 item", "Add 4 items". A product whose name is on the list or in the haul shows "On the list" or "In the haul" and cannot be ticked. Adding returns to the list. From 4 ticks, leaving (← , the phone's Back, any link) and "Deselect all" ask with the mockup's dialogs. Over the limit the red box stands above the button until a tick changes.
6. **`/catalog` (4.x).** "Add product" is pinned at the bottom on a phone and at the right of the header row on a desktop. A tap on a product opens "Edit product" with "Remove product". After saving, the product's categories open, the page scrolls to it, and it is shaded for about two seconds, then the shade fades out. "Add product" opens with the focus in Name (4.3 point 62) and starts with the category last saved until the page is left. The toast "Milk was removed from the catalog." offers "Undo" for 10 seconds, which creates it again with its ID; when the name or the quota was taken meanwhile, a toast shows the server's message. "No category" is the last group, only when it holds something; in a form it is `null`, never an ID.
7. **Not drawn.**
   1. Loading: the skeleton of the catalog, also in the browser.
   2. Offline: saving a product keeps the window open with "Not saved. Check your connection and try again."; adding from the browser keeps the ticks, with the same message.
   3. A long name wraps in rows and in the question; in the suggestions it is cut with "…".

### 2.6 Tests

As [`testing.md`](../development/testing.md) says: the rules of 2.2 as unit tests, the API against PostgreSQL, the screens with MSW, and three E2E files for the walks of 1.6, each on a phone and a desktop size.

### 2.7 Living docs

[`architecture.md`](../architecture/architecture.md) (the data model, the catalog's writes), [`threat-model.md`](../architecture/threat-model.md) (the new addresses), [`visual-design.md`](../architecture/visual-design.md) (the suggestion box, the panel above the add field, the selection bar, `FormWindow`; the haul's row now opens the edit), [`stack-overview.md`](../architecture/stack-overview.md) (the combobox pattern), [`vite.md`](../development/tools/vite.md) (the new chunks), and the glossary where a term is new.

## 3. Plan and progress

🚧 Reviewed (`critical`, 2026-12-13). ✅ Part 1 approved by the owner on 2026-12-14.

### 3.1 Review Focus

1. A visitor with no workspace changes or removes a seed product: the workspace is made first and the change lands in the copy (task 3).
2. A product is created twice by a retry: one row, and no `name_taken` for its own name (task 3).
3. The answer to a batch is lost and the user presses "Add" again: no doubles (tasks 9 and 19).
4. Enter during a composition (an accent, a Japanese keyboard) must not add or pick (task 14).
5. A user logs out and another logs in on the same browser: no product or price of the first one shows (task 4).

### 3.2 Rules for every task

1. An implementer reads `CLAUDE.md` and parts 2 and 3 of this spec first, and runs `graphify query` before exploring code. A UI task also reads sections 6 and 7 of `visual-design.md` and looks at the mockup's pictures it names.
2. Every step list below ends with the same two steps, not repeated: the touched package's `typecheck`, `lint` and tests pass; commit and push, with the boxes ticked and part 4 updated.
3. Test names start with the criterion's ID where one applies.

### 3.3 Tasks

### Task 1: the shared contracts

- **Files:** Modify `packages/shared/src/{catalog,items,api-error,index}.ts`, every test fixture with a unit or product literal (`apps/web/src/test/catalog.ts`, `apps/api/src/test/catalog.ts` first). Create `packages/shared/src/step.ts`. Test `packages/shared/src/{catalog,items,step}.test.ts`.
- **Interfaces:** produces everything in 2.2.
- **Steps:**
  - [x] `step.test.ts`: `stepOf(null, units)` is 1000; kg gives 500; an unknown ID gives 1000; `increased(300, 500)` is 800; `increased(null, 100000)` is 200000. Fails, then code, then passes.
  - [x] `catalog.test.ts`: a product with only an ID and a name parses with three nulls; a price of -1 and of 10,000,000 fail; an empty update fails; a name of 101 characters fails.
  - [x] `items.test.ts`: a batch of 0, of 501 and with a repeated ID fail; `by: 0` fails.
- **Method and model:** subagent, Sonnet 5.5.

### Task 2: the migration and the seed's steps

- **Files:** Create `apps/api/drizzle/0007_*.sql` and its snapshot. Modify `apps/api/src/db/schema.ts`, `catalog/{seed.ts,seed.yaml,repository.ts}`. Test `db/migration-data.test.ts`, `catalog/{seed,seed-load,repository}.test.ts`.
- **Interfaces:** consumes 2.2; produces the columns and the index of 2.1; `readCatalog` answers `step` and `price`.
- **Steps:**
  - [x] `migration-data.test.ts`: from the database as of `0006`, with units kg, g, l, ml, pcs, pack and one named "box": the steps become 500, 100000, 1000, 100000, 1000, 1000, 1000; products keep their rows with a null price; inserting "MILK" beside "Milk" then fails with 23505, in another workspace it does not, and "ŻUREK" beside "Żurek" does; an insert of a unit without a step still works.
  - [x] `seed.test.ts`: a step of 0.5 reads as 500; a unit without a step and a step of 0 are refused; the unit IDs equal the ones before the change.
  - [x] `repository.test.ts`: a copied catalog reads back with its steps and prices.
- **Method and model:** subagent, Opus 5.5: it changes existing users' data.

### Task 3: the products API

- **Files:** Modify `apps/api/src/catalog/{routes,repository}.ts`, `limits/{limits,quotas}.ts`, `app.ts`, `e2e/start-server.ts`, `apps/api/.env.example`. Test `catalog/routes.test.ts` (its "read-only" test on `/api/catalog` itself stays), `limits/quotas.test.ts`.
- **Interfaces:** consumes tasks 1 and 2; produces the catalog addresses of 2.3, `checkProductQuota`, `Limits.products`.
- **Steps:**
  - [x] `quotas.test.ts`: the product over the limit rolls back with the message of 2.3; two creates at once at the limit leave exactly the limit.
  - [x] `routes.test.ts`, create: 201 with the product; the same ID again 200 and one row; "MILK" beside "Milk" 409 `name_taken` with "Milk is already in the catalog." (the stored name); a foreign category 404; an ID of another user's product 404; no session 401; a user without a workspace gets one, with the product.
  - [x] Change and delete: only the given fields change (a price alone keeps the category and the unit); a user without a workspace changes a seed product; renaming to a taken name 409, to its own name in other case 200; another user's product 404; a deleted one 404 the second time, and it can be created again with the same ID.
  - [x] `PRD-3.1` and `PRD-1.2`: an item made from a product is unchanged after the product is changed and deleted.
  - [x] `timesListed`: two items "milk" and "Milk" on two lists, one checked, give 2; another user's items do not count; the seed answers `{}`.
- **Method and model:** subagent, Sonnet 5.5.

### Task 4: products in the browser's cache

- **Files:** Modify `apps/web/src/api/client.ts`, `catalog/use-catalog.ts`, `routes.tsx`, `shell/account-box.tsx`. Create `catalog/use-products.ts`. Test beside each.
- **Interfaces:** consumes task 3; produces `useSaveProduct()` (create or update; waits for the answer, writes the cache, throws `ApiRequestError`), `useRemoveProduct()` (removes at once, puts back on a failure), `useRestoreProduct()` (a create with every field), `findProduct(catalog, name): CatalogProduct | undefined` by `sameNameKey`.
- **Steps:**
  - [x] `use-products.test.tsx`: a created product is in the cache after the answer, before the refetch; a failed remove puts it back and shows the "not saved" toast; `name_taken` reaches the caller and shows no toast.
  - [x] `use-catalog.test.ts`: a mount within a minute does not fetch, after it does, and the old answer stays on screen meanwhile.
  - [x] `account-box.test.tsx`: after logging out the catalog is not in the cache, and the next login reads its own.
- **Method and model:** subagent, Sonnet 5.5.

### Task 5: the catalog view, its group and its memory

- **Files:** Create `apps/web/src/catalog/{catalog-view,catalog-skeleton}.tsx`, `shell/use-entry-state.ts`. Modify `catalog/{catalog-page.tsx,catalog-tree.tsx,tree.ts}`, `routes.tsx`. Test beside each.
- **Interfaces:** produces `CatalogView`, `useEntryState` (2.4); `buildCatalogTree` ends with a node `{ category: { id: "none", name: "No category" } }` when a product has no category or an unknown one; `priceLabel(product, unitNames)` → "€1.29 / l", "€1.29", "l" or "".
- **Steps:**
  - [x] `tree.test.ts`, PRD-1.6: the group is last, is found by the search, and is missing when empty.
  - [x] `use-entry-state.test.tsx`: Back restores the value, a new entry starts empty, a throwing storage still works.
  - [x] `catalog-page.test.tsx`, APP-1.10: expand, search, leave, Back: the same search and categories; the search field has a `name`.
  - [x] The build passes the NFR-3.1 budget with `/catalog` in its own chunk.
- **Method and model:** subagent, Sonnet 5.5.

### Task 6: the window and fields shared by the forms

- **Files:** Create `apps/web/src/components/ui/form-window.tsx`, `catalog/product-fields.tsx`. Modify `lists/items/edit-item.tsx`. Test: the existing `edit-item.test.tsx`, unchanged.
- **Interfaces:** produces `FormWindow` and the fields of 2.4, point 4.
- **Steps:**
  - [x] The existing tests, the focus ones included, pass before the move and, without a change to them, after it.
- **Method and model:** subagent, Sonnet 5.5.

### Task 7: adding, editing and removing on `/catalog`

- **Files:** Create `apps/web/src/catalog/product-form.tsx`. Modify `catalog/catalog-page.tsx`, `routes.tsx` (the header's action). Test beside each. Pictures 4.1 to 4.9.
- **Interfaces:** consumes tasks 4 to 6; produces `ProductForm { product?, initialName?, initialCategoryId?, onSaved(product), onOpenChange }`.
- **Steps:**
  - [x] `product-form.test.tsx`: PRD-1.1 with the name alone and with every field; an empty and a 101-character name are refused before sending (LIM-2.2); `name_taken` shows under the name and the window stays; the quota's message shows above Save; offline shows the message of 2.5 and keeps what was typed.
  - [x] `catalog-page.test.tsx`: PRD-1.2, PRD-1.3 with Undo putting back the same ID, and the server's message when the name was taken meanwhile; PRD-1.7, and Cancel not changing it; `Add "birthday"` after an empty search fills the name; the saved product's categories are open.
- **Method and model:** subagent, Sonnet 5.5.

### Task 8: the import's warning and the products' E2E

- **Files:** Modify `packages/shared/src/import.ts`, `apps/api/src/import/repository.ts`, `apps/web/src/import/import-page.tsx`. Create `e2e/tests/products.spec.ts`. Test beside each.
- **Interfaces:** produces `ImportSummary.ownProductCount`.
- **Steps:**
  - [x] `import/routes.test.ts`: a fresh copy gives 0; one added and one changed give 2; a removed one is not counted.
  - [x] `import-page.test.tsx`, ACC-4.10: the line of 1.4 for 1 and for 2, none for 0.
  - [x] `products.spec.ts`: a guest without a list adds a product with a price, edits it, removes it, undoes; axe finds nothing on the form.
- **Method and model:** subagent, Sonnet 5.5.

### Task 9: adding many and increasing, in the API

- **Files:** Modify `apps/api/src/items/{routes,repository}.ts`, `limits/quotas.ts`. Test `items/routes.test.ts`.
- **Interfaces:** produces the two item addresses of 2.3.
- **Steps:**
  - [x] Batch: three items come back in the order of their IDs; the same batch twice leaves three, also on a list that is full by then; LIM-1.8, over the limit nothing is stored and the message counts what was there; one foreign category, or one ID from another list, 404 and nothing stored; another user's list 404.
  - [x] ITM-4.3: two increases at once by 1000 of 2000 give 4000; from null by 100000 gives 200000; near the largest it stays at the largest; a checked item stays checked; another user's item 404.
- **Method and model:** subagent, Sonnet 5.5.

### Task 10: steps and "Update catalog price" in the item's edit

- **Files:** Modify `apps/web/src/lists/items/edit-item.tsx`, `catalog/product-fields.tsx`. Test `edit-item.test.tsx`. Picture 2.5.
- **Interfaces:** consumes `stepOf`, `findProduct`, `useSaveProduct`.
- **Steps:**
  - [x] ITM-6.5: kg 0.3, + gives 0.8; kg 0.5 has − disabled; g empty, + gives 100; after changing the unit to g, + adds 100; ↑ and ↓ do the same.
  - [x] ITM-6.4: no checkbox for an unknown name; disabled and "Same as in the catalog" at first; enabled by a price and by a unit; the old price back disables and unticks; after renaming to another product it compares with that one.
  - [x] ITM-6.2: unticked, no product request; ticked, the price and unit are sent; a failed product save shows its toast and keeps the item's change.
- **Method and model:** subagent, Sonnet 5.5.

### Task 11: editing from the haul

- **Files:** Modify `apps/web/src/lists/items/haul.tsx`, `lists/list-page.tsx`. Test `haul.test.tsx`. Pictures 2.7, 2.8.
- **Interfaces:** consumes `EditItem`, rendered inside the drawer so the windows nest.
- **Steps:**
  - [x] ITM-6.6 and ORD-1.7: a tap on a row opens the edit; saving keeps the item checked and the drawer open, the focus on the row; ↶ still puts back and opens nothing; a chip of the closed haul still puts back; removing returns to the drawer, with Undo; Esc closes only the edit.
- **Method and model:** subagent, Sonnet 5.5.

### Task 12: small changes around the add field

- **Files:** Create `apps/web/src/shell/ask-quantity.ts`. Modify `lists/{new-list-page,list-page}.tsx`, `lists/items/add-bar.tsx`. Test beside each. Picture 1.5.
- **Interfaces:** produces `useAskQuantity(): boolean`, `storeAskQuantity(on: boolean)`.
- **Steps:**
  - [x] LST-1.10: after "Create" the add field has the focus; opening, reloading and coming Back to a list do not move it.
  - [x] ITM-2.8: the menu's item is ticked at first, the off state survives a remount, a throwing storage keeps it for the visit.
  - [x] The field carries the attributes of 2.5, point 1.4.
- **Method and model:** subagent, Haiku 5.5: small and fully described.

### Task 13: which products to suggest

- **Files:** Create `apps/web/src/lists/items/suggest.ts`, `find-duplicate.ts` and their tests.
- **Interfaces:** produces `suggest(catalog: CatalogResponse, text: string): CatalogProduct[]`, at most five, best first; `findDuplicate(items: ListItem[], name: string): ListItem | undefined`.
- **Steps:**
  - [x] `suggest.test.ts`, ITM-2.7: for "mi", with Oat milk listed 3 times, Milk once, Minced meat and Almond milk never: Oat milk, Milk, Minced meat, Almond milk; equal counts go by the name; "zurek" finds "Żurek"; a blank text gives nothing; a sixth match is left out.
  - [x] `find-duplicate.test.ts`, ITM-4.1: "MILK " finds "Milk"; the unchecked one wins over a newer checked one; among unchecked ones the newest; a name in two Unicode forms is the same.
- **Method and model:** subagent, Sonnet 5.5.

### Task 14: the suggestion box and picking

- **Files:** Create `apps/web/src/lists/items/suggestions.tsx`. Modify `add-bar.tsx`, `lists/use-items.ts`. Test `add-bar.test.tsx`. Pictures 1.1 to 1.3, 1.7.
- **Interfaces:** consumes tasks 12 and 13; `useAddItem` takes a `CreateItem` without its ID instead of a name; produces the add field's one state, `AddBarPanel = { kind: "none" | "suggestions" | "question" | "offer" | "refusal", … }`, and its step `{ kind: "name" } | { kind: "quantity", item }`.
- **Steps:**
  - [x] ITM-2.1 and ITM-2.7: "m" shows five with the best last; ↑ highlights it; Esc keeps the text; no catalog, no box; roles and names as Base UI's `Autocomplete` gives them, with `inline`, `open` and `mode="none"` (the text never changes with the highlight, the filtering is `suggest`).
  - [x] ITM-2.2 and ITM-2.3: a tap, and ↑ with Enter, add with the category, unit and price and no quantity; Enter without a highlight adds the text; "MILK" adds the product Milk; Enter while composing does nothing.
  - [x] ITM-2.5: the quantity is focused and empty; "1,5" and Enter sends 1500 and the add field has the focus; empty sends nothing; "x" shows the message and stays; a blur with "2" saves; with "Ask for quantity" off the focus stays in the add field.
  - [x] A refused add (the quota) during the quantity step returns to the name, with the text and the message.
- **Method and model:** subagent, Opus 5.5: focus, the phone's keyboard and the haul's folding meet here.

### Task 15: the duplicate question

- **Files:** Create `apps/web/src/lists/items/bar-panel.tsx`. Modify `add-bar.tsx`, `lists/use-items.ts`, `api/client.ts`. Test `add-bar.test.tsx`. Pictures 2.1, 2.1a, 2.2, 2.6.
- **Interfaces:** consumes tasks 9, 13, 14; produces `useIncreaseItem(listId, itemId)`, `BarPanel { children, actions, onClose }`.
- **Steps:**
  - [x] ITM-4.1: the question for Enter, "Add" and a pick, for an item on the list and in the haul, each with its text; nothing is sent before a button; ✕, Esc and a new letter close it and keep the text.
  - [x] ITM-4.2: "Increase to 3 l" from 2 l; 200 g, 1 kg and 2 without a quantity; at the largest only "Add separately".
  - [x] "Increase" sends the step, shows the new quantity at once and empties the field; the question closes on the first press, and a second press that still reaches the button counts too (ITM-4.3); a failure restores the quantity with the toast. "Add separately" after a pick goes on to the quantity.
- **Method and model:** subagent, Opus 5.5: it shares the add field's state with task 14.

### Task 16: "Save to catalog"

- **Files:** Modify `apps/web/src/lists/items/add-bar.tsx`. Test `add-bar.test.tsx`. Pictures 2.3, 2.4.
- **Interfaces:** consumes `ProductForm`, `BarPanel`.
- **Steps:**
  - [x] ITM-3.1: the offer after an unknown name, none after a product, gone with the next letter and with ✕.
  - [x] ITM-3.2: nothing is sent until Save; then the product is created and the item gets the filled fields only; an item removed meanwhile is left alone; PRD-1.4, the new product is suggested next.
- **Method and model:** subagent, Sonnet 5.5.

### Task 17: the add field's E2E

- **Files:** Create `e2e/tests/smart-input.spec.ts`. Modify `e2e/tests/items.spec.ts` where the add field changed.
- **Steps:**
  - [x] On both sizes: create a list and type at once; pick with a quantity; add again and increase; save an unknown name and find it suggested; two tabs increase at once and both count; edit from the haul with "Update catalog price". axe finds nothing with the box, the question and the offer open.
- **Method and model:** subagent, Sonnet 5.5.

### Task 18: the leave question

- **Files:** Create `apps/web/src/shell/leave-question.tsx`. Modify `shell/app-shell.tsx`. Test `lists/list-page.test.tsx` (its blocker test), `leave-question.test.tsx`, `shell.test.tsx`.
- **Interfaces:** produces `useLeaveQuestion` (2.4, point 5).
- **Steps:**
  - [x] Inactive, a link leaves; active, a link and Back ask, `stay` stays and `leave` goes where the user was going; `release` then navigating does not ask; while a save runs nothing leaves and nothing asks, as today.
- **Method and model:** subagent, Sonnet 5.5.

### Task 19: the catalog browser

- **Files:** Create `apps/web/src/lists/browser/{browser-page,use-ticks}.tsx`. Modify `routes.tsx`, `lists/items/add-bar.tsx` (the button), `lists/use-items.ts`, `api/client.ts`. Test beside each. Pictures 3.x.
- **Interfaces:** consumes tasks 5, 9, 13, 18; produces `useAddItems(listId)`.
- **Steps:**
  - [x] ITM-5.1, 5.2: ticks from two categories survive a search and a collapse; the closed category and the search line count them; the request holds each with its category, unit and price.
  - [x] ITM-5.3: the IDs are made at the press with `uuidv7(start + i)`, so they grow in the order of ticking, unticked and ticked again goes last; a second press after a lost answer sends the same IDs; a changed tick makes new ones.
  - [x] ITM-5.4: a name on the list and one in the haul are marked and cannot be ticked.
  - [x] ITM-5.5, 5.6: 3 ticks leave and clear at once, 4 ask, with the dialogs of the mockup; adding never asks.
  - [x] LIM-1.8: the refusal shows, the ticks stay, a tick removes the message; offline as in 2.5, point 7.
  - [x] Adding goes back to the list, also when the address was opened directly; a missing list shows the list page's "not found".
- **Method and model:** subagent, Sonnet 5.5.

### Task 20: the browser's E2E

- **Files:** Create `e2e/tests/catalog-browser.spec.ts`. Modify `e2e/tests/quotas.spec.ts`.
- **Steps:**
  - [x] On both sizes: open from a list, tick five in two categories, Back asks, stay, add, the order on the list; over the quota nothing is added; the rows are 48 px tall; axe finds nothing.
- **Method and model:** subagent, Sonnet 5.5.

### Task 21: the design page, the screenshots and the living docs

- **Files:** Modify the documents of 2.7, the `/design` page, `e2e/tests/screenshots.spec.ts` and its pictures; `docs/requirements/*` and the index for the delivered criteria.
- **Steps:**
  - [x] The new house elements are on `/design` and in section 6; the screenshots of the changed screens are taken again and looked at against the mockup, light and dark.
- **Method and model:** native, Opus 5.5: it needs what every earlier task settled.

### Task 22: the mutation run

- **Files:** `packages/shared/src/step.ts`; `apps/api/src/{catalog/repository,items/repository,limits/quotas}.ts`; `apps/web/src/lists/items/{suggest,find-duplicate,add-bar}.ts*`; `apps/web/src/lists/browser/use-ticks.ts`. They fall under [ITM](../requirements/ITM-list-items.md), [PRD](../requirements/PRD-catalog.md), [LIM](../requirements/LIM-limits.md) and [ADR 0071](../decisions/0071-list-items-phase-details.md).
- **Steps:**
  - [x] Every survivor is triaged as [`CLAUDE.md`](AGENTS.md#the-build) says, the result in 4.3.
- **Method and model:** native, Opus 5.5: judging survivors needs the decisions.

## 4. Log

### 4.1 Decided alone

1. The roadmap heading "PH-26 Catalog and units" stays although units moved to PH-51: issue #55 and frozen documents link its anchor.
2. The import warning's criterion is ACC-4.10, not ACC-4.8 as in the review: that ID was taken.
3. Before task 1: ESLint now skips `.claude/worktrees/`. **Problem:** `pnpm lint` also walked a second session's worktree and ran out of memory, so no task could pass its checks. A small bug outside the scope.
4. Task 1 fills the neutral values (a step of 1000, no price) where the API reads the catalog and the seed, and task 2 replaces them: the shared types require both fields, and every commit has to pass the typecheck.
5. Task 1: expected: nothing on the step schema beyond "number". Did: `step` must be an integer of at least 1, and `price` an integer within `itemLimits.price`, in `catalogUnitSchema` and `catalogProductSchema`. Why: a step of 0 or a fraction of a thousandth would break `increased`, and a price must obey the same limits as an item's.
6. Task 1: expected: the batch limit named in 2.2 only as "1 to 500". Did: the upper bound is `itemLimits.perList`. Why: it is the one place the number 500 lives.
7. Decided by the owner on 2026-12-14, outside this spec's scope: the build stops for the 5-hour window at about 95%, not at 85 to 90%, and resumes 2 minutes after the reset, not 10. `CLAUDE.md`, `docs/specs/CLAUDE.md` and `working-with-claude.md` say so now. **To do** in `/finish-phase`: the phase's ADR refines [ADR 0087](../decisions/0087-autonomous-phases.md), decision 10, with both.
8. Task 2: expected: the backfill names the units `kg`, `g` and `ml`, without saying whether another case matches. Did: exact names only. Why: until now only the seed writes units, and it writes exactly these names, so nothing else can be a seed unit.
9. Task 2: expected: a step in the seed is a number in units, and 0 is refused. Did: it must also be a whole number of thousandths within `itemLimits.quantity`. Why: the column's check has the same range, and a bad seed must fail at startup, not when a workspace is created.
10. Task 3: expected: a foreign category or unit answers 404. Did: the insert and the update catch the foreign-key violation (23503) and give null, as `insertItem` and `updateItem` do, so a category deleted at the same instant is a 404 too. An unexpected 23503 (the workspace reference) is treated the same way, as items treat it. The transaction is aborted then, so a first-time workspace made in it is rolled back.
11. Task 3: expected: a repeated ID answers the stored product. Did: the lookup by ID comes first, before the category check and the insert, so a repeated ID whose name is now taken by another product, or whose category was deleted since, still answers 200. Two creates with the same ID at once are settled by `ON CONFLICT (workspace_id, id) DO NOTHING`, which waits for the first one to commit; a taken name raises 23505 on the name index, which only then becomes `name_taken`. Task 22 took the first lookup out: the insert skips a stored ID before it looks at the name or the category, so the same cases still answer 200 with one query less.
12. Task 4: expected: the brief names no variables for `useSaveProduct`. Did: it takes `{ create }` or `{ id, changes }`; `useRemoveProduct` takes the whole product (it needs the name for the toast and the product to put back). Why: one hook for both writes, and a removal that fails has everything to restore.
13. Task 4: expected: a failed save is handled like an item's. Did: `useSaveProduct` shows no toast at all, for any refusal; `useRestoreProduct` does show one. Why: the form that saves stays open and says the reason (`name_taken`, `quota_exceeded`, a connection failure); an undo has no form.
14. Task 4: `useCatalog` is stale after 60 seconds, and logging out removes every `catalog` query (also `["catalog", "search"]`, which the old test kept). Why: part 2.4 item 1; the cache of an account's own products must not reach the next guest.

15. Task 5: expected: `CatalogView` takes `renderProduct(product, level)`. Did: it is optional and brings its own `<li>` (indent from the exported `indentOf`); without it the tree draws its own row, now with the price and unit. Why: the existing tree tests and the page need no custom row.
16. Task 5: expected: the "No category" group has no stated place in the counts. Did: the line "N categories" does not count it, the products count does. Why: it is not a category the user can pick.
17. Task 5: expected: `useEntryState` keys by the entry only. Did: it also re-reads when the entry's key changes under a mounted page (a link to the same path), and `test/setup.ts` clears `sessionStorage` after each test. Why: a link to `/catalog` from `/catalog` must start empty; memory routers share the key "default".
18. Task 5: the search field is named `search`, and the sets of open categories are kept as arrays (the storage holds JSON).
19. Task 5: `shell.test.tsx` loads the catalog chunk before its timer test. Why: the lazy chunk's first load took longer than the test's fake 50 ms.
20. Task 6: expected: the shared fields are one block with the quantity (2.4, point 4). Did: four separate fields (name, unit, price, category) that know no form type, with the quantity, its stepping and the line's total left in `EditItem`, and the label-and-error block as `FormField` in `components/ui/`. Why: a product has no quantity (2.2), and the product form lays the fields out in its own order. Each field takes its `id` from the form: `edit-item.test.tsx`, which stays unchanged, pins `edit-quantity-error` and `edit-price-error`, so the product form passes its own fixed `product-*` IDs (one form is open per page, so none repeats). `edit-*` IDs are used only by `edit-item.tsx` and that test; no E2E test or CSS uses them.

21. Task 7: expected: "decide the smallest way" for the rows of /catalog to open a product. Did: `CatalogView` and `CatalogTree` take an optional `onOpenProduct`; the tree's own row then becomes a button (still with the highlight, price and unit), named "Milk, €1.29 / l" so a screen reader does not read "Milkl". Why: `renderProduct` gets neither highlight nor unit names. `CatalogView` also takes `onAddNamed` (the button `Add "birthday"`) and `revealed` (open the saved product's categories, scroll to it, shade it for 2 seconds).
22. Task 7 (changed in fix round 1): expected: the header's "Add product" action is a static element of the route table. Did: the shell gives the page a place in the desktop header row (`shell/header-slot.ts`, a context), and the loaded page draws its button there with a portal; the route has no `action`. On a phone the page draws its own pinned button. Why: the form's state lives in the page, in a lazy chunk, and the header is drawn by the shell. A window event, the first version, lost the press before the page listened and left a button that did nothing after a failed load; the portal puts the button there only when it works.
23. Task 7: expected: `ProductForm { product?, initialName?, initialCategoryId?, onSaved, onOpenChange }`. Did: also `onRemoved(product)`. Why: the page owns the Undo toast, the form owns the Remove product action.
24. Task 7: `amount` (the price's text rule) moved from `lists/items/item-form.ts` to `lib/amount-schema.ts`, so `catalog/` does not import `lists/`. The product form still imports `CategoryPicker` from `lists/items/`, as the brief names it.
25. Task 7: expected: Undo's failure toast says "not saved" with the connection text. Did: `useRestoreProduct` shows the server's message for `name_taken`. Why: PRD-1.3 and 2.5 point 6 ask for it; `showNotSaved` would blame the connection.
26. Task 7: the first product of a visitor without a session needed no code: `createProduct` already runs through `withSession`, which signs a guest in on a 401 and repeats the write, as for lists.
27. Task 7: the form's ID is made once per form (`useRef`), so a second Save after a lost answer sends the same ID.
28. Task 7, fix round 1, ruling: while a save is on its way every way of closing the product form does nothing (Cancel, ✕, Esc, the backdrop, the sheet's drag), and Cancel and Remove product are off, as in the delete dialog. Why: a closed window could not show a later refusal.
29. Task 7, fix round 1: the focus goes back, after Cancel, Save and Remove product, to the saved product's row, else the button or row that opened the form while it is in the page, else the edited product's row, else `main` (as `EditItem`'s `refocus`), with `blur()` and then `focus({ focusVisible: ringOnClose })`, also in the retry one frame later. `ringOnClose` is true only when the form was opened from the keyboard (the click's `detail` is 0, as in `item-row.tsx`), so a ring shows only then (#415). `onOpenProduct` and `onAddNamed` pass the pressed element.
30. Task 7, fix round 1, ruling: a product saved while a search is active clears the search when the search does not show it; when it shows it, the search stays and the product's categories are opened in the search's own open set, also the "No category" group.
31. Task 7, fix round 1: saving the same product again scrolls to it and shades it for two full seconds again (the shade is a new object each time, not an ID).
32. Task 7, fix round 1: `useRemoveProduct` and `useRestoreProduct` take the product's ID and use it as the mutation scope, as `useRestoreItem` does, so an Undo pressed while the delete is on its way sends its create after the delete is answered. `lastCategory` stays as it is, since categories cannot be removed in Szop; the "removed" toast stays after a failed delete, as for items.
33. Task 8: the warning line says "1 product you added or changed in this browser will be lost." for one (1.4 point 5 gives only the plural), under the sentences about the lists, in the same muted text. It shows nothing for 0.
34. Task 8: the E2E test of the focus ring is in `products.spec.ts` as its own case, after `items.spec.ts`; the whole suite ran once on the fresh build (277 passed, 44 skipped, no old test changed, no screenshot differs).

35. Task 8, fix round 1: `insertProduct` writes `created_at` with `clock_timestamp()`; the seed copy keeps `now()`. Nothing else reads a product's `created_at` or `updated_at` (checked by search), so no other code depended on them being equal.
36. Task 9: expected: the batch fits the app's body limit. Did: nothing; the route keeps the app's 16 KiB ([NFR-4.13](../requirements/NFR-non-functional-requirements.md#nfr-4), [ADR 0062](../decisions/0062-urgent-security-fixes.md), decision 2), and a larger batch answers 413 [Content Too Large] with nothing stored (a test holds it). Why: only the owner may loosen that limit, so a route limit of its own, tried in the first commit of the task, was removed; it is a question to the owner. Measured with real JSON (id, name, categoryId, unitId, quantity, price): 79 items of 20-character names fit in 16 KiB and 57 of 100-character names; 500 items take 103,011 bytes with 20-character names and 143,011 with 100-character names (the worst case, 4-byte characters in a 500-character note, is about 1.3 MB).
37. Task 9: expected: the answer's items in "a deterministic order of the stored positions or times". Did: the answer follows the request's order, and the list sorts by ID as before. Why: the list's order is the ID's order (`listItemsOf`), so a client that makes its IDs in the order it sends them sees the same order after a reload; the API does not reorder them.
38. Task 9: a batch that inserts no row (a repeat) skips the quota check, so a list above a lowered limit never refuses its own repeated batch. The refusal's count is the count after the insert minus the rows inserted.
39. Task 9: an ID of the batch that exists in another list of the caller's workspace answers 404 (the insert skips it, the read of the batch's IDs in this list finds one row too few); an ID that exists only in another workspace is free here, as in 2.3.
40. Task 10: expected: the toast of a failed product save shows although the form is closed. Did: the form calls `mutateAsync(...).catch(showNotSaved)`; the callbacks of `mutate(…, { onError })` are not called once the component is unmounted, and the promise is. `useSaveProduct` is unchanged, so its other callers get no toast.
41. Task 10: expected: a line for an empty price. Did: "no price" takes the unit after it as a price does ("no price / kg → no price / g"), and an unreadable price disables the box with no line. Why: 2.5 point 4 gave only "no price" and one example; a unit-only change must say what changes, and "Same as in the catalog" is untrue while the price cannot be read.
42. Task 11: expected: `Haul` keeps its `units` prop. Did: it takes `catalog` instead (its units come from it) and `onRemoved`; the list page shares one `onRemoved` between the list's edit and the haul's. Why: `EditItem` needs the whole catalog, and a second prop for the units would repeat it.
43. Task 11: expected: 2.5 point 4 does not say where the focus goes after a removal in the drawer. Did: `EditItem` gets an optional `fallbackFocus`; the drawer passes its row list (`tabIndex` -1, a ring only on a keyboard focus). Why: the add bar and the page lie behind the drawer, where the focus must not go.
44. Task 9b: expected: 256 KiB for the batch address only, with the session checked before the body is parsed (4.4 point 1, the owner's choice (a)). Did: `bodyLimit: 256 * 1024` on the batch route alone, which replaces what point 36 said was true until now; `sessionHook` moved from `preHandler` to `onRequest` for the whole items plugin (Fastify runs a plugin's hooks before a route's own hooks of the same kind), and the batch route has its own `onRequest` that answers 401 [Unauthorized] without a session, so no body is parsed. Why: an anonymous caller cannot make the server buffer, parse and validate 256 KiB. This is not "read nothing": a probe with real sockets showed that after the 401 Node drains and discards the whole unsent body (50 MB was taken, the connection stays keep-alive); the request limit (300 a minute) counts the request. Decided: no `connection: close` on that 401, because a user whose session expired could then see a connection error instead of the 401. Answers that change: on every items route with a body, a converted guest's session gets 401 [Unauthorized] `guest_converted` where a bad body gave 400 [Bad Request], 413 [Content Too Large] or 415 [Unsupported Media Type]; on the batch, a request with no session gets 401 in the same three cases; a 400, 413 or 415 can now carry a renewed `Set-Cookie`; when the session read fails, an invalid body gets 500 [Internal Server Error] instead of 400. A renewed cookie is still passed on, since the same hook sets it. The other items routes answer as before for a valid body. The phase's ADR notes the exception to ADR 0062, decision 2.

45. Task 12: expected: the focus after Create comes once the add field is drawn, and the bar waits for the list's name. Did, in the first build: a `created` key in the history entry's state, cleared by a replace navigation after the focus. Fix round 1 (the state is dropped, 4.3 point 28): an in-memory mark in `created-list.ts`. The New list page records the ID of the list it creates right before it navigates there; the list page focuses its add field once the bar is drawn and forgets the ID, and it also forgets the ID when it goes away without having focused. Why not the state: the clearing navigation was a second navigation, and it overrode a Back made at the same moment; and the browser keeps the state in the entry, so a reload needed the clearing too. The memory needs neither, and a reload empties it by design. The mark is read in a layout effect and only ever set there, so StrictMode's simulated unmount cannot lose it, and the leave's forget runs in the commit that removes the page.
46. Task 12: expected: the brief names the stored value of the off state only as "only the off state stored". Did: the value is `off`, and choosing on removes the key; any other stored value reads as on. Why: the default is on, so an unknown value falls back to it, as `checkbox-side.ts` does.
47. Task 12: expected: picture 1.5 places "Ask for quantity". Did: right after "Sort by category", in the same group, before the Checkboxes group. Why: the picture shows it there.
48. Task 12: expected: the lost-answer path gets its own test. Did: its existing test (NET-1.5) also asserts the focus, and the focus has its own test after Create. Why: the path's behaviour is the same; the assertion is one line, so a copy of the test would only repeat its setup.
49. Task 12: expected: the Back case navigates straight back. Did: it waits until the list's bar has left the page before going back. Why: the router reports the lists address while the list screen is still drawn, so the check would otherwise read the old screen's focus.
50. Task 13: expected: "equal counts go by the name" and a fixed last tie-break by ID. Did: `compareNames` sorts "milk" before "Milk", so only identical names tie; those go by the lower ID first. Why: the order must not depend on the input's, and the test uses two "Milk" products to prove it.
51. Task 14: expected: the bar keeps its form library. Did: `AddBar` holds its text and step as plain state, with the same shared schemas. Why: the move of the focus to the quantity and back must be drawn inside the same tap or key press (`flushSync`), or a phone closes its keyboard; the form library checks the text asynchronously, after the press.
52. Task 14: expected: no place is stated for the length of the category path. Did: the category and the one above it ("Milk › Plant-based"). Why: pictures 1.1 and 1.2 draw Oat milk so, without "Dairy & eggs".
53. Task 14: expected: the number of suggestions is spoken if Base UI offers it simply. Did: Base UI's `Autocomplete.Status` says "5 suggestions". Why: it is one element of the component already used, and no live region of our own.
54. Task 14: expected: nothing says what the mouse over a row does to Enter. Did: the row is shaded, but only the arrows choose it for Enter. Why: a pointer resting above the field would otherwise make Enter add a product the person did not choose.
55. Task 14: expected: picture 1.3 draws the list undimmed during the quantity step on a phone. Did: it stays dimmed. Why: the step counts as the field having the focus ([ITM-2.6](../requirements/ITM-list-items.md#itm-2)), and undimming for one step would flash.
56. Task 14, corrected in fix round 1: expected: no quantity is sent after a failed add. Did: when an add fails for any reason, `use-items.ts` drops the item's waiting updates, with one message, and `add-bar.tsx` ends the quantity step of that add. The quota's refusal drops all the item's waiting changes; after any other failure a waiting remove, and what follows it, is still sent. Why: the quantity may be given before the failure arrives, and it would then fail too, put the item back on the screen and show a second message; a remove still goes because the server may hold the item when only the answer was lost. Accepted cost: in that case the next load shows the item without its quantity. An Undo is an add too, so the same holds for it. A failed update works as before.
57. Task 15: expected: nothing says what Enter or "Add" does while the question is open. Did: nothing. Why: after a pick the field still holds "mil", so a second Enter would add "mil" behind the open question.
58. Task 15: expected: ✕ and Esc close the question and keep the text. Did: the suggestions for that text come back, and a second Esc closes them. Why: one Esc closes one thing, and after a wrong pick the other products are one tap away.
59. Task 15: expected: the question names the thing. Did: it shows the name of the item that is there, so "milk" when the item was typed so, even after picking the product Milk. Why: the question is about that item.
60. Task 15: expected: nothing says what happens to the question when the focus leaves the bar. Did: it stays until it is answered or closed, while the haul unfolds and the page is no longer dimmed. Why: it also opens from "Add" reached by Tab, where the field has no focus, and the refusal stays in the same way.
61. Task 15: expected: the question follows the item. Did: when the item goes while the focus is on one of the question's buttons, the focus returns to the add field. Why: the browser would drop it to the page's body, and the page would stay dimmed.
62. Task 15: expected: a name refused by the quota comes back with the refusal above the field. Did: adding that name again shows the question in the place of the refusal, when the name is already on the list. Why: the refusal comes first in 2.5, so the question would otherwise wait unseen behind it.
63. Task 15: expected: section 6 of `visual-design.md` gets `BarPanel` if it becomes a house element. Did: no row. Why: only the add bar uses it, and it is made of house elements (`Button`, `ActionRow`). Task 21 still describes the panel above the add field there, as 2.7 says.
64. Task 16: expected: 2.5 says the offer follows an add of an unknown name. Did: it shows after an add of a name with no product, "Add separately" included, and not after "Increase" nor while the catalog is unknown; it names the item as added. Why: with no catalog the add cannot tell a product from a new name.
65. Task 16: expected: nothing says when the offer goes. Did: it goes with the next letter, ✕, Esc in the field, the next add, a failed or refused add of its item, the item being removed or renamed, and the name having become a product. Why: each leaves it offering to save something that is no longer what is on the list.
66. Task 16: expected: after Save only the filled fields reach the item. Did: one `useUpdateItem` change with the product's category, unit and price that are not empty, sent only when the item is still in the cached list (on the list or in the haul), and nothing when no field is filled; the item's name stays as typed. Why: an empty field of the form must not overwrite what the person gave the item meanwhile.
67. Task 16: expected: the form opens as `catalog-page.tsx` does. Did: `ProductForm` is rendered beside the focus wrapper, not inside it, with the field as opener and the ring after the keyboard. Why: a synthetic event crosses a portal, so inside the wrapper or `BarPanel` the panel's mousedown `preventDefault` would reach the form's fields. While the form is open the field's blur and the wrapper's blur do not tell the page the bar was left, so the dimming and the haul's fold hold still.
68. Task 16: expected: Esc closes the form only. Did: on a phone the field keeps the focus under the sheet and the panel's button too, so Esc is ignored by the field and by the offer's panel while the form is open, and a close gives the focus to the field. Why: found in the browser, where Esc closed the form and took the offer with it.
69. Task 17: expected: each test is a user's path on a phone and a desktop size. Did: the journey (suggestions, quantity, the question, "Save to catalog") and the haul's edit run on both sizes with `setViewportSize`, as `items.spec.ts` does; the typing after Create and the two tabs run once. The three projects (Chromium, Firefox, the Pixel 7 phone) each run all of them; no WebKit project exists. Why: the sizes differ in layout, the typing and the two tabs do not.
70. Task 17: expected: "two tabs increase at once". Did: Milk is on the list at 2 l, both tabs ask and show "Increase to 3 l", then both press in one `Promise.all`; after a reload each tab shows 4 l. Why: with 2 l to start, a lost step would show as 3 l, which a start with no quantity (two steps for the first press) could hide.
71. Task 17: expected: the double click of 4.3 point 38 is tried. Did: a real double click and a quick double tap on "Increase to 3 l", on both sizes and both input kinds, with 4 items and with 20; no test was kept then, since the outcome depended on what stood behind the closed question (4.3 point 40); point 75 has the fix and its test.
72. Task 17: expected: `items.spec.ts` changes where the add field changed. Did: it does not change; task 14 already moved its adds to `addItem` and to names the catalog lacks, and no other check there depends on the new behaviour.
73. Task 17: expected: Esc in the field while the form is open, and the two adds with the first failing, are tested in `add-bar.test.tsx` (task 16's review). Did: four tests; each was seen failing on its broken rule (the field's `formOpen` check, the failed add taking only its own offer, and `findItem` before the update) and the code restored. The order "the update goes after the add" has its test but no broken-rule run: it rests on the item's mutation scope, which `use-items.test.tsx` covers. The comment at the offer's `onClose` now says the Esc comes from the panel's button.
74. Task 17, fix round 1: expected: the E2E specs wait for what they wrote. Did: `smart-input.spec.ts` starts a wait for the successful response of each write before the action (`written`) and awaits it before the second tab opens, before each reload and before the check that nothing "wasn't saved"; the haul test uses `addItem`, whose second Enter follows the first in the same browser task (the quantity field takes the focus inside the first Enter), so it has no gap; the two `toHaveCount(0)` checks of "wasn't saved" that passed at once are gone (the journey) or moved after the awaited responses (the haul). The journey does not await the item update after "Save" of the offer, since the form sends one only when the product brings a category, unit or price; the reload checks the product.
75. (Replaced by point 108.) Task 17, fix round 1, 4.3 points 38 and 40: expected: ITM-4.3 as approved, both presses of a double click count. Did: after "Increase" the field empties and the quantity shows at once, and the question stays up for `SETTLE_MS` = 500 ms after the last press, then closes; "Add separately" does nothing in that time (near the largest quantity it takes the place of "Increase" under the second press); the next letter, ✕, Esc and a new question close or replace it at once and clear the timer, which is also cleared when the bar goes away; the focus stays in the field. Both presses are separate requests through `useIncreaseItem`. Tests: six in `add-bar.test.tsx` (two presses count twice; the question stays and closes; typing closes at once; an earlier moment does not close a new question; "Add separately" adds nothing; the same near the largest quantity), each group seen failing with its rule broken; the E2E test of a double click (a double tap in the phone project) on a list of 20 items, on both sizes: two increases after the responses and a reload (4 l), no "Edit item" window, the field still focused. Why: the cheapest way to meet the criterion, with no change to the data path; 500 ms covers a double click and costs a half second of an open question. Part 3's text of task 15 stays as history.
76. Task 18: expected: the shell keeps the only blocker and the page's question reaches it. Did: `AppShell` provides `LeaveQuestionContext` (`want`, `saving`, the blocker) around the `<Outlet />`; the blocker's function reads a ref the page sets (in a layout effect, cleared when it unmounts or `active` turns off), so it is read at the moment of the navigation. A running save wins: it blocks as before, is noted in a ref and the shell resets at once; `asking` is false then. `want` and `saving` are stable (`useCallback`), so a new blocker object never re-runs the page's effect. The rule: `release()` holds until the page unmounts or `active` goes off and on again, and nothing else turns the question back on; a page calls it only after a successful add, right before it navigates, so a failed or offline add never releases. Fix round 1: the first build made `want` with the memo on the blocker, so a blocked-then-reset move after `release()` turned the question on again. Why: a context with a ref is the simplest form that works with a page in the outlet; the page needs the blocker's state, which only the shell's `useBlocker` has.
77. Task 18: expected: nothing says whether a change of only the search string or hash asks. Did: the question is asked only when the path changes (`currentLocation.pathname !== nextLocation.pathname`, both passed to the blocker's function); the save guard still blocks any navigation, as today. Why: 2.5 point 5 says leaving the browser (←, Back, any link) asks; the same page with another search or hash is not leaving it, and the browser has no state of its own in them.
78. Task 18: expected: an app redirect must not get stuck behind a question unseen. Did: checked what can navigate while the browser is open: `useImportRedirect` (a session that turns to an account with guest lists, once) and the login's redirect (a page the browser is not on). The import redirect would ask, and the question is drawn by the page, so it is seen; "Stay" cancels the redirect for good, as `acted` is set. Nothing else navigates by itself. Not changed: the browser is for a signed-in session, and the redirect is once per start.
79. Task 18: expected: what happens when `active` turns off while the question is asked. Did: the held move is dropped (`reset`), the person stays. Why: the page's reason to ask is gone and it cannot answer; staying loses nothing, and the next move goes through. When the page unmounts nothing stays held: `wanted` is cleared in the effect's cleanup, and the shell's blocker is deleted by React Router with the shell.
80. Task 18: expected: `leave` goes once. Did: a second call while the move is under way does nothing: React Router throws "Invalid blocker state transition: unblocked -> proceeding" on a second `proceed()` of the same held move, so a ref guards it until the blocker is not blocked again. `release()` clears `wanted` at once, so a `navigate` in the same tick does not ask. No `beforeunload`: the decisions table (9) says reloading and closing the tab do not ask.
81. Task 18, accepted: a save that starts while the question is already open does not stop "Leave". The question is modal, so no page can start a save under it, and the save finishes anyway.
82. Task 18, accepted: the import redirect can open the question, once per start (see point 78).
83. Task 19: expected: the 500-item cap has a rule. Did: more than 500 ticks (`itemLimits.perList`) shows "A list holds at most 500 items. Untick some products here." on the page and sends nothing, so the server's 400 [Bad Request] is never met. A batch over the route's 256 KiB body limit would come back as 413 [Content Too Large] and show the generic "The products weren't added" text. Measured with 500 items of 100-character names: 132 KiB in ASCII, 181 KiB in Polish letters, 230 KiB in CJK and 279 KiB in emoji, so only names almost wholly of emoji pass the limit. Not handled: a message for that is not worth the code.
84. Task 19: expected: what the catalog button does with typed text. Did: it is dropped, as nothing is saved before Add; the button is a link that opens `/lists/<id>/add` with location state `{fromList: true}`. Why: the state tells the page whether to go back in history (opened from the list) or replace the address with the list's (opened directly). Fix round 1: the link is first in the DOM, before the field, as it is drawn (`visual-design.md`: the DOM follows the order the eye sees); the first build put it last with `order-first`, which broke that rule. A Shift+Tab from the field now meets the link first, so seven add-bar tests count one step more, and the bar counts the link as part of itself: the focus passing between the link, the field and the question's buttons is not leaving.
85. Task 19: expected: where the page navigates after a successful add. Did: in an effect after `isSuccess`, calling `release()` first, not inside the mutation's `onSuccess`: the shell's blocker blocks every move while a mutation runs (`isMutating() > 0`), and `onSuccess` runs inside it. The answered items go into the cached list without doubles after the late refetch is cancelled, so the list shows them at once.
86. Task 19: expected: one batch of IDs per set of ticks. Did: `useTicks().items()` keeps `{key, ids}` in a ref; the key is the ticked IDs joined, new IDs are `uuidv7(Date.now() + i)` and are reused while the key is the same. Why: `uuidv7` has random low bits, so computing them again from `start` for a second press gives other IDs and a lost answer would add twice.
87. Task 19: expected: a name on the list and in the haul at once. Did: "On the list" wins over "In the haul" (an unchecked item is on the list); the map is by `sameNameKey`. A ticked product whose name is taken meanwhile, or that leaves the catalog, loses its tick during the render.
88. Task 19: expected: the counts. Did: the "N selected" pill sits on a closed category only (an open one shows its own ticks), and counts the ticks inside the tree as shown, so during a search it counts the matches only. The counts line reads "N selected" in place of the category and product counts when there are ticks (picture 3.2), and "M products · N selected" during a search, where N is all ticks (picture 3.3); the "Add N items" button and "Deselect all" count all ticks. Ticks live in page state, so a reload loses them silently, and leaving clears them. Search text and open categories follow `useEntryState`: Back to the page restores them, a new visit starts fresh.
89. Task 19: expected: the refusal and offline messages. Did: a `FormError` keyed by a counter, with no focus move, above the button, in the bottom bar on a phone and in the sticky bar under the tree on a desktop (fix round 1, point 91); it goes when the set of ticks changes, for any reason, or at the next press. The text is the server's for `quota_exceeded` and `too_many_requests`, "Not saved. Check your connection and try again." for `notSaved`, and "The products weren't added. Try again." otherwise.
90. Task 19: expected: the picture and the text may disagree. Did: the picture wins for looks and the text for behavior. Fix round 1 corrects the first build: the pictures do draw the match (3.3 shows `<mark>Ched</mark>dar`), so the rows highlight it with `Highlighted`, as the catalog page does. A row's right side shows `priceLabel`, so a product with no unit and no price shows nothing there.
91. Task 19, fix round 1: expected: the button at the bottom of the column from `lg` up (picture 3.6, 2.5 point 5). Did: the first build put it in the header slot, which the shell draws only when the route has no header of its own, and this route has one, so it never showed. Now a phone pins the bar (`BottomBar`) and a desktop sticks it under the tree, right-aligned, with the error above it (picture 3.5). Why not `BottomBar` for both: it centres on the window, so with the sidebar it would sit 128 px off the column. `BottomBar` takes `tall` and its spacer grows from 72 px to 176 px while the box shows (up to three lines), so the box does not cover the last rows.
92. Task 19, fix round 1: expected: a ticked row looks ticked. Did: the row uses the house `Checkbox`, which gained `end` (text read with the label, so the name is "Milk €1.29 / l" and not only "Milk"), `boxLast` (the square after the text, as the pictures draw it) and `busy` (`aria-disabled`, which keeps the focus where `disabled` would lose it). A ticked name is semibold, as the pictures' `.p.sel`.
93. Task 19, fix round 1: expected: a failed batch leaves the page right with the server. Did: after any failure of the batch the list is asked again (`refetchIfLast`). Names that were stored come back as "On the list" and lose their ticks; a deleted list answers 404 [Not Found] and the page shows the list page's not found. The IDs stay as decided: a changed tick makes new ones. The message goes when the set of ticks changes for any reason (the ticks' key), not only by a press. After being offline the refetch comes by two ways, and no test tells them apart: the invalidation made on the failure waits while the browser is offline and runs when it is back, and the list query, which the page observes and which has the default `staleTime` of 0 (`app.tsx`), refetches on reconnect by itself. The offline case has no test of its own, since the failure tests prove the first way and the second is TanStack Query's own. Accepted: a tick changed, and a press made, before the refetch has answered; the press then sends the ticks as they are, and a name that was stored may be stored twice.
94. Task 19, fix round 1: expected: nothing changes while the save runs. Did: while the batch is pending a tick, "Deselect all", a second press and the arrow do nothing, and each says so (`aria-disabled`; the button's `aria-busy`; the arrow at half opacity), keeping the keyboard focus.
95. Task 19, fix round 1: the minors. The loading and the load-error states of the page have an `h1` ("Add to list"), as the list page's. A row's accessible name now includes its unit and price. Test titles and the `Cases:` list name leaving as ITM-5.6 and "Deselect all" as ITM-5.5.
96. Task 19, fix round 1: expected: `use-ticks.ts` has its own tests. Did: `use-ticks.test.tsx` (order, a product that left the catalog, a taken name, clear, the batch's details and IDs, the key); the page tests gained the desktop layout, the match mark, the price in the request, the texts for 404, 429 and 5xx, the next press clearing the message while it runs and Deselect all clearing it, a tick or a press during the save, and leaving by a link; `use-items.test.tsx` has the cancelled late refetch and the no-doubles rule; the tree and the checkbox have a test each for what changed (the checkbox's tells the mark's hidden state from its `peer` link to the checked input, as jsdom draws no CSS).
97. Task 20: expected: how the order on the list is shown. Did: the walk ticks Wholegrain bread, Apples, Rye bread, Bananas, Pears and Wholegrain bread again (unticked, then ticked). With the default sorting the list shows Apples, Bananas, Pears, Rye bread, Wholegrain bread (the categories' order, then names); after switching "Sort by category" off it shows the order of ticking: Apples, Rye bread, Bananas, Pears, Wholegrain bread. Why: only the unsorted list shows the order of ticking (ITM-5.3), and the sorted one shows the rule across categories.
98. Task 20: expected: "dark scheme through the app's own theme setting". Did: `expectAccessible` as every spec uses it (emulated light and dark system scheme, which the app follows by default), with five ticks and with the leave question open; the quota's refusal box too. Why: the helper is the house way, and the default setting follows the system.
99. Task 20: expected: `written` shared only if two specs use it. Did: it moved to `e2e/support/written.ts`, used by `smart-input.spec.ts` and `catalog-browser.spec.ts`; `quotas.spec.ts` got a local `fillList`, used by its two tests. The offline test needs no fixed wait: the mutation runs with `networkMode: "always"`, so the offline press fails at once and the message shows.
100. Task 20: broken-rule runs, each in a scratch build with the rule changed and the code restored: the page navigating by push after adding (the Back check went red on both sizes), the question starting at 3 ticks (the "3 leave, 4 ask" test went red) and fresh IDs at each press (the repeated-press test went red: each product twice). The rows' height, the axe checks and the offline test were not run broken: they assert a measurement and a visible message. Fix round 1: Back from the list is checked against the page before it (`/`, visited first); the 48 px is measured on each row's tap target (the label, or a taken name's box).
101. Task 20, fix round 1: expected: the offline test proves "once". Did: it proves only the message, the kept ticks and the add online (offline, the request never reaches the server); two lost-answer tests prove the rest, with a route that fetches and then aborts the batch: the page shows both names as "On the list", the ticks gone, and a reload holds each once; and, with the list's refetch left hanging so the ticks stay, a second press sends the same IDs and each product is stored once.
102. Task 21: expected: the criteria of 1.5 become ✅ when a test named after them covers them. Did: PRD-1.4 and LIM-1.4 had a test without their ID, and three API tests of unique names carried PRD-1.2 instead of PRD-1.5; the names are corrected, no test changed. ITM-4.3 now says that every press of "Increase" counts (4.3 point 38). LIM-1.8 stays 🚧: a duplicate and a list from a template come in later phases.
103. Task 21: expected: section 6 describes the panel above the add field and the browser's selection. Did: both are under the pattern they belong to ("Items on the list" and "The tree"), not under "The selection bar", which is the lists page's. Why: the browser has no selection row of its own, only a count in the counts line and the bottom bar.
104. The owner's hand checks, 4.3 point 62: expected: the focus goes into Name when the form that makes a product opens. Did: every Add product form, also "Save to catalog" with its name filled in, on a phone too; "Edit product" and "Edit item" open without a field focused, as before. A Name left as it opened is not checked before Save: the check on leaving it would show "Enter a name." between the press and the release on "Cancel" and move the button.
105. The owner's hand checks, 4.3 point 63: expected: the shade fades out. Did: 200 ms, the longest [NFR-2.7](../requirements/NFR-non-functional-requirements.md#nfr-2) allows; with reduced motion it goes at once.
106. The owner's hand checks, 4.3 point 65: expected: the line total's place is always kept, and it shows nothing without a quantity. Did: one line under the price, for the total, for nothing, or for the price's error once the field is left. Only "Edit item" changes: a row of the list still shows the price alone for an item without a quantity.
107. The owner's hand checks, 4.3 point 66: expected: Name does not offer logins. Did: the opt-outs of the add field, with Proton Pass's added, are one constant (`noPasswordManager` in `form-field.tsx`), used by the add field and by Name of both forms.
108. The owner's hand checks: expected: [ITM-4.3](../requirements/ITM-list-items.md#itm-4) is dropped, only the first press on "Increase" counts, and 500 ms protect from a second one. Did: replaces point 75. In those 500 ms the text shows the new quantity, the button keeps the words it was pressed with, both buttons do nothing, and a second press does not start the time again; typing, ✕ and Esc still close at once. The increase stays atomic in the database, so two tabs still both count.

### 4.2 Deviations

1. Task 1: the test of `step.ts` was written together with its code, so there is no failing run of it on record.
2. Task 2: expected: only the test files the task names change. Did: `catalog/routes.test.ts` renames one product instead of all. Why: the unique name now refuses two products called "Renamed" in one workspace.
3. Task 3: expected: "an ID of another user's product 404" on create. Did: it answers 201 and creates the product in the caller's own workspace. Why: products are keyed by (workspace, ID) and every workspace holds a copy of the seed with the same IDs, so a visitor who deleted a seed product must be able to create it again; the lookup never reads or shows the other workspace. PATCH and DELETE of such an ID answer 404.
4. Task 3: the tests were written after the code, so there is no failing run on record.
5. Task 4: the changes of one product are not run one after the other (no mutation scope), unlike an item's. Why: the brief asks for none, and 4.3 point 8 accepts that the last answer wins; a save waits for its answer, so a form cannot send two at once. Changed in Task 7, fix round 1: a removal and its restore share a scope per product ID; saves still have none.
6. Task 5: `use-entry-state.test.tsx` was written together with the hook, so there is no failing run on record for it; the tree and page tests were run red first.
7. Task 6: expected: the category picker moves into `FormWindow` (2.4, point 4). Did: `FormWindow` takes `picking` (the title for screen readers only, no ✕, a fixed height on a desktop) and the form draws the picker in its content. Why: `components/ui/` imports nothing from `lists/` or `catalog/` (only `shell/` hooks), and the picker needs the catalog tree; 2.4 point 4 is corrected.
8. Task 7: the tests were written after the code, so there is no failing run on record. Fix round 1: each new test was run red on the code of `f69aeb7` first (9 failed).
9. Task 8: the tests of the count and the warning line were written together with the code, so there is no failing run on record for them.
10. Task 9: the tests were written after the code, so there is no failing run on record.
11. Task 10: expected: `catalog/product-fields.tsx` changes. Did: it does not; the house `Checkbox` of `components/ui` carries the box, its label and its line. The tests were written after the code, so there is no failing run on record. No existing test assumed a step of 1 for a unit whose step differs, so none changed.
12. Task 11: expected: a check of Esc, the focus and a removal in a real browser. Did: only component tests (jsdom). Why: the dev server and E2E setup were not cheap to start here (the server on port 3000 serves an old build); the nesting, the ring on a keyboard return and the focus after a removal remain for the E2E task and the hand checks.
13. Task 12: expected: the sort tests of the menu see one check item. Did: they name the two check items, "Sort by category" and "Ask for quantity", and click the sort item by its name. Why: picture 1.5 adds the second check item, so the tests that named the only one had to change.
14. Task 14: expected: the E2E files stay as they are. Did: `e2e/support/list.ts` gets `addItem`, which adds a name and passes the quantity step; tests about items without a category use names the catalog lacks (Balloons, Streamers, Confetti); the field is found by the role combobox, and the bottom block by `data-bottom-block`. Why: a name equal to a product's now brings its category and asks for a quantity. No check was removed; the refusal in `quotas.spec.ts` now happens during the quantity step.
15. Task 14: the screenshot test's items now have categories, so its pictures of the list differ from the baselines until task 21 retakes them.
16. Task 14, fix round 1: expected: every test is seen failing first. Did: the tests for the empty field after a pick, for Esc or a blur before Enter, and for a catalog that arrives later passed at once. Why: they hold behavior that already worked, so that a Base UI update cannot break it unseen.
17. Task 15: expected: every test is seen failing first. Did: the test for an Enter that ends a composition passed at once. Why: task 14 already stops that Enter before anything is added; the test holds it for the question.
18. Task 15: the test of a failed add on a full list (task 14) filled the list with "Milk" and then added "milk", which now asks. It fills the list with "Bananas"; what it checks is the same.
19. Task 16: expected: every test is seen failing first. Did: the tests of "an item renamed in other letters keeps the question", of a refusal arriving while the question is open, of no offer after a product, "Increase" or an unknown catalog, and of a failed or refused add taking the offer away passed at once (20 of 118 failed first). Why: they hold behavior that was true before the offer existed, or that the offer's absence satisfies.
20. Task 16: the test page took the catalog as a prop. It reads it from the query cache, as `ProductForm` does, with the same tests; a cache write reaches a prop one render late, which broke the tests of a catalog that arrives later.
21. Task 17, fix round 1: expected: no existing test changes. Did: three tests changed to the new rule that the question stays 500 ms after "Increase": "ITM-4.2: Increase on an item on the list / in the haul sends the step, shows the new quantity, empties the field" (now also expects the question to stay with the new quantity and to close a moment later; its title says so) and "ORD-1.8: opening, tabbing through and closing never says the focus is gone" (waits for the question to close after Enter). Why: they expected the question gone at once.
22. Task 19: expected: `use-ticks.tsx` (part 3 and task 22). Did: the file is `use-ticks.ts`, as it holds no JSX. Task 22's mutation run names `use-ticks.ts`.
23. Task 19: expected: the catalog view and tree stay as they are. Did: `CatalogTree` and `CatalogView` got optional props `selectedIn` and `selectedCount` for the pills and the counts line; the catalog page does not pass them.
24. Task 19: expected: every test is seen failing first. Did: the 12 tests of the page failed first (the page, route and button did not exist). The two `createItems` tests in `client.test.ts` and the `MemoryRouter` wrapper of `add-bar.test.tsx` came with the code; the tree and view props are covered through the page's tests, not alone.
25. Task 19, fix round 1: expected: every test is seen failing first. Did: not for round 1: the code was changed first and the tests written after, and four of them could not fail. Fix round 2 proved them by taking the rule out, seeing the test fail and putting it back: `cancelQueries` and the `added.filter(...)` of `useAddItems` (two tests in `use-items.test.tsx`), `setMessage(undefined)` at a press (the page test holds the second press open), and the checkbox's `peer` and `peer-checked:opacity-100` (the checkbox test). The offline test and the page's late-refetch and check-mark cases were dropped, as they proved nothing. Not proven that way: the other round 1 tests. No E2E spec touches the browser page before task 20; the real-browser look of round 1 covered the desktop button, the check mark and the offline press by eye.
26. Task 20: expected: the quota test uses the quota's own wording. Did: the batch's refusal has its own text ("Nothing was added. This list has 48 items and the limit is 50. Untick some products here."), so the test checks that and not the single add's message. Why: the server words a batch differently.
27. Task 21: expected: the screenshots are taken again. Did: five new screenshot tests (the suggestions, the duplicate question, the offer, the browser, the product form), without their baseline pictures. Why: baselines come only from the manual `e2e-baselines` workflow, which the owner runs (4.4 point 2). The pictures of these screens, light and dark, phone and desktop, were taken locally and looked at; they were compared with the mockup's code, not side by side with its pictures.

### 4.3 Findings

From the spec's review, before the approval:

1. ✅ 🟠 A partial change of a product could have reset the fields left out to null: 2.2 now has no defaults there.
2. ✅ 🟠 The browser's "On the list" and "In the haul" marks were missing from part 2, and the order of the duplicate question and a pick was open: 2.5 says both.
3. ✅ 🟠 A repeated batch on a full list, foreign IDs and the batch's rollback were not described: 2.3.
4. ✅ ⚪ `Autocomplete` takes no `filter={null}`: `mode="none"`.
5. ✅ ⚪ Undo after the name was taken, the only dimming layer, the interface of `FormWindow`, how the IDs get their order: 2.4, 2.5 and the tasks.
6. ✖️ `inline` is not a prop of `Autocomplete`: it is, in the installed version's types.
7. ✖️ Steps need a criterion in [UNT-1](../requirements/UNT-units.md#unt-1): ITM-4.2 and ITM-6.5 test them, and UNT-1's text holds the values.
8. ✖️ Two devices changing one product are not detected: the last one wins, as for items.

From the build:

9. ✅ ⚪ Task 1: two file summaries had lines over 80 characters and one described the default step wrongly; rewritten right after the review.
10. ✖️ ⚪ Task 2: **Problem:** a workspace that the old version creates during the minute both versions run gets a step of 1 for every unit, also kg, g and ml, where [UNT-1](../requirements/UNT-units.md#unt-1) gives 0.5 and 100. The backfill has already run by then, so − and + stay too coarse or too fine there for good. Left as it is: 2.1 keeps the default for the old version on purpose, and no data is lost. Dropped: the demo keeps no data between its runs.
11. ✅ ⚪ Task 2: **Problem:** the migration locked `products` before `units`, while `insertCatalog` writes them the other way round, so a workspace created at that moment could deadlock with it. Fixed: `0007` alters `units` first.
12. ✅ ⚪ Task 2: **Problem:** no test covers the limits of `units_step_check` and `products_price_check`, so a wrong bound would pass. **To do:** in `db/schema.test.ts`, steps of 0 and 9,999,001 and prices of -1 and 10,000,000 each fail with 23514.
13. ✅ ⚪ Task 2: **Problem:** "Hand-edited migrations" in `drizzle.md` does not name the backfill of `0007`, so regenerating the migration would drop it without a word. **To do:** name it and the test that fails then, `migration-data.test.ts`.
14. ✅ 🟠 Task 7: **Problem:** the form could be closed while a save was on its way, so a later refusal was shown to nobody. **To do:** done, 4.1 point 28.
15. ✅ 🟠 Task 7: **Problem:** the header's Add product was lost when pressed before the page listened and did nothing after a failed load. **To do:** done, 4.1 point 22.
16. ✅ 🟠 Task 7: **Problem:** the focus fell to the page's body after Remove product and after `Add "birthday"`. **To do:** done, 4.1 point 29.
17. ✅ 🟠 Task 7: **Problem:** Undo pressed while the delete was on its way could send the create beside it, and the delete then removed the product again. **To do:** done, 4.1 point 32.
18. ✅ ⚪ Task 7: **Problem:** a second save of one product neither scrolled nor shaded again, and a save under a search that hid the product said nothing. **To do:** done, 4.1 points 30 and 31.
19. ✅ ⚪ Task 8: **Problem:** the top summaries of `product-form.tsx`, `catalog-page.test.tsx`, `catalog-view.tsx`, `shell.test.tsx` and `use-entry-state.ts` had lines over 80 characters. **To do:** done, reflowed.
20. ✅ 🟠 Task 8: **Problem:** the count missed a product made by the guest's first write: workspace and product were made in one transaction, so the new product had the workspace's time and looked like a seed copy, and the import gave no warning ([ACC-4.10](../requirements/ACC-accounts-and-guest-mode.md#acc-4)). **To do:** done, 4.1 point 35.
21. ✅ 🟠 Task 9: **Problem:** `architecture.md` and the Items row of `threat-model.md` did not list `items/batch` and `items/:id/increase`, nor the 404 for a batch ID of another list. **To do:** done, both added.
22. ✅ 🟠 Task 9: **Problem:** two batches with the same IDs in opposite orders could deadlock (40P01 [Deadlock detected], a 500), since a multi-row `INSERT ... ON CONFLICT DO NOTHING` takes its key locks in row order. **To do:** done, the values are inserted sorted by ID and the answer keeps the request's order; the test with opposite orders (20 rounds of 200 items) passed also without the sort, so it does not prove the fix.
23. ✅ 🟠 Task 9: **Problem:** `z.uuid()` accepts capitals while PostgreSQL gives an ID back in lowercase, so a batch with a capital ID was stored but missing from the answer, and one ID in both cases passed the distinct check. **To do:** done, `createItemSchema`'s ID is read as lowercase.
24. ✅ 🟠 Task 10: **Problem:** the tick stayed when the name was replaced at once by another product that also differed, so Save overwrote that product's price. **To do:** the tick holds the ID of the product it was given for; another product starts unticked.
25. ✅ 🟠 Task 10: **Problem:** the boundaries "− disabled when the result is exactly 0" and "+ may land exactly on the largest quantity" with a step other than 1000 had no test. **To do:** both are tested.
26. ✅ 🟠 Task 10: **Problem:** a disabled "Update catalog price" looked like an enabled one; picture 2.5a draws it faded. **To do:** the house `Checkbox` draws a disabled one at half opacity (its only other user passing `disabled` is `/import`, while it works; no E2E screenshot shows a disabled one), and `visual-design.md` section 6 says so.
27. ✅ ⚪ Task 12: **Problem:** the ⋮ menu's description in [`visual-design.md`](../architecture/visual-design.md) section 6 lists the entries without "Ask for quantity", so the living document is behind the screen. **To do:** done in task 21.
28. ✅ ⚪ Task 12: **Problem:** the test "LST-1.1, LST-1.5: Enter creates the list and replaces the address" failed in 2 of 3 full web runs. Its Back ran right after the create, while the list page's clearing replace (a navigation, point 45) was still on its way; that replace overwrote the Back, and the location stayed on the list. Reproduced with a Back issued while the clearing replace was in flight. A person pressing Back in the same few milliseconds could have the same loss. **To do:** done: the clearing navigation is gone; the test of Back right after Create covers it. Severity: minor, since the window is the first draw of the list.
29. ✅ ⚪ Task 14: **Problem:** the helper `until` in `routes.test.tsx` polled inside one `act()`, so React never drew a page that arrived while it waited. The list page's chunk, now with Base UI's `Autocomplete`, takes 400 to 500 ms under a full run, and 13 to 15 tests failed. **To do:** done: one `act()` per look; six full runs in a row passed. The app was not at fault.
30. ⏳ ⚪ Task 14: **Problem:** the test "focus goes back to the row after Cancel and Save" in `catalog-page.test.tsx` failed in two full web runs while point 29 was open, and never alone or since (seven full runs). Its cause is not known, so it may fail in CI without a fault in the app. **To do:** look into it if it fails again. Filed in [#515](https://github.com/luiki-dev/szop/issues/515).
31. ✅ 🟠 Task 14, fix round 1: **Problem:** a quantity given before its add failed (a lost connection or a 5xx) was still sent, failed too and put back an item that was never saved, with a second message; [APP-7.2](../requirements/APP-app-wide-behavior.md#app-7) wants the screen to go back to what the server holds. **To do:** done, 4.1 point 56.
32. ✅ ⚪ Task 14, fix round 1: **Problem:** on a list with 500 items, where a new row is not drawn, the quantity step stayed open after a failed add, and a quantity sent then gave the message " wasn't saved" without a name. **To do:** done: any failure of the add ends its step.
33. ✅ ⚪ Task 14, fix round 1: **Problem:** the highlight kept its place, not its product, so a catalog that came in again and reordered the rows moved it from Milk to Oat milk, and Enter would have added the wrong product. **To do:** done: the highlight is cleared when the products shown change. Base UI has no call for it, so `add-bar.tsx` gives it no products for one commit, before the browser draws, and mounts the rows again.
34. ⏳ ⚪ Task 14, fix round 1, found by reading, not tried: **Problem:** when an item is added and removed while the connection is lost, both requests fail, and the failed remove puts the item back with a second message, though the server may not hold it; [APP-7.2](../requirements/APP-app-wide-behavior.md#app-7) wants what the server holds. It lasts until the list is loaded again. **To do:** decide whether a remove that follows a failed add may leave the item off the screen. Filed in [#400](https://github.com/luiki-dev/szop/issues/400).
35. ⏳ ⚪ Task 15 review: **Problem:** when two increases of one item both fail and the list cannot be loaded again, the list shows 3 l while the server holds 2 l; [APP-7.2](../requirements/APP-app-wide-behavior.md#app-7) wants what the server holds. The second failure puts back the value that already held the first step; two failed edits do the same. **To do:** decide it with point 34, in the shared rollback of `use-items.ts`. Filed in [#400](https://github.com/luiki-dev/szop/issues/400).
36. ✅ ⚪ Task 15 review: **Problem:** when the item is renamed on another device while the question is open, the question goes on about another thing ("Bread is already on the list" for a typed "milk"); [ITM-4.1](../requirements/ITM-list-items.md#itm-4) asks only about an item with the name being added, and a press would increase Bread. **To do:** done in task 16, the question closes and the text stays when the names no longer match.
37. ✅ ⚪ Task 15 review: **Problem:** until the catalog has loaded, the unit is unknown, so an item of 200 g offers "Increase to 201" and a press would add 1 g; [ITM-4.2](../requirements/ITM-list-items.md#itm-4) wants one step of the item's unit. **To do:** done in task 16, only "Add separately" while the item's unit is unknown.
38. ✅ ⚪ Task 15 review: **Problem:** the question closes on the first press, so the second click of a double click lands on what is behind it (by reading: on a desktop perhaps an item's row), while [ITM-4.3](../requirements/ITM-list-items.md#itm-4) says that both presses of a double tap count. **To do:** try a double click in task 17 (done, point 40); task 21 words the criterion as built.
39. ✅ ⚪ Task 16: **Problem:** on a phone the text and "Save to catalog" stack in two lines, with ✕ beside them, because the button wraps below the text; picture 2.3 shows them in the order text, action, ✕ and the stacking is by reading the same as the question's panel. **Decided by the owner** on the running result, 2026-12-14: the layout stays.
40. ✅ 🟠 Task 17, point 38 tried: **Problem:** the second press of a double click or double tap on "Increase to 3 l" did not count: the question closed on the first press and the second landed on what stood behind it, while [ITM-4.3](../requirements/ITM-list-items.md#itm-4) says both presses of a double tap count (Milk stayed at 3 l after a reload, not 4 l). On a short list the second press hit the empty page and the field lost its focus, so a phone's keyboard closed; on a list that fills the screen (20 items) it hit an item's row and opened that item's "Edit item" window, which the person did not ask for (no data changed). **To do (done):** the question stays up for 500 ms (`SETTLE_MS` in `add-bar.tsx`) after the last press on "Increase", and a press within that time is one more step; "Add separately" does nothing in that time. See 4.1 point 75.
41. ✅ ⚪ Task 17: **Problem:** the pictures of the list screens may differ from their baselines until task 21 retakes them; the screenshot tests run only in CI. **To do:** the owner runs the `e2e-baselines` workflow (4.4 point 2), and Claude commits its pictures. Done: the owner ran it on `c04cd83`; 14 pictures of the list changed as meant (categories, the offer's panel, the catalog button, the price's tick) and 10 are new.
42. ⏳ ⚪ Task 18: **Problem:** `ACC-3.11: an unverified account shows "Confirm your address first" and sends the link again` in `login-page.test.tsx` failed in the full web run of tasks 17 and 18 (about 350 ms) and passes alone, so the full run is sometimes red for no change of ours; the failing assertion was not captured, and the likely cause is the test waiting on the banner and the focus while the machine is loaded. **To do:** run it under load with the output kept, then give it a wait that fits. Filed in [#515](https://github.com/luiki-dev/szop/issues/515).
43. ✅ ⚪ Task 17 carry-over: **Problem:** the haul test of `smart-input.spec.ts` did not wait for the check-off's PATCH, which could satisfy the later wait for the edit's PATCH early; and the "wasn't saved" checks at the end of two tests could never fail. **To do (done):** the check-off's PATCH is awaited; the two checks are dropped.
44. ✅ ⚪ Task 19: **Problem:** `add-bar.tsx` line 8 of the summary was over 80 characters (task 17's review). **To do (done):** the summary is wrapped again and now names the catalog button.
45. ✅ ⚪ Task 19: **Problem:** the real-browser look at the first build (phone and desktop, light, search, ticks, the leave question) was said to have found nothing wrong, but it was wrong on the desktop: the button was missing there (4.1 point 91), and the dark scheme was not seen, since a Playwright `emulateMedia` of dark did not reach the app's own scheme setting. **To do:** done in fix round 1: the look used the app's own Light and Dark buttons, on a phone and on a desktop, with the first press offline and the retry online, against pictures 3.1 to 3.6, and axe found nothing.
46. ✅ 🔴 Task 19: **Problem:** from `lg` up there was no "Add items" button, so the page could not add anything on a desktop. **To do:** done, 4.1 point 91.
47. ✅ 🟠 Task 19: **Problem:** a ticked box showed no check mark, the match was not marked in a search, and the catalog link was last in the DOM and drawn first. **To do:** done, 4.1 points 84, 90 and 92.
48. ✅ 🟠 Task 19: **Problem:** after a failed or lost batch nothing asked the server, so a stored batch was stored again by the next press and a deleted list said "Try again" forever; the ticks could also be changed while the save ran and the change was lost. **To do:** done, 4.1 points 93 and 94.
49. ✅ ⚪ Task 21: **Problem:** in every bottom sheet on a phone the focus ring of a field was cut at the sheet's left and right edge, while [`visual-design.md`](../architecture/visual-design.md#forms-and-focus) wants a visible ring on everything focusable. The sheet's scrolling part clipped it; it was so before this branch (Edit item), and Add product made it easier to see. **To do:** done: the scrolling part of the bottom sheet is 4 px wider at each side, and the content stays where it was.
50. ✅ ⚪ Task 22, the mutation run over the eight files of task 22: **Problem:** 102 mutants survived or were not covered, so the tests would not have noticed those changes of behavior ([ADR 0084](../decisions/0084-mutation-survivor-triage.md)); `add-bar.tsx` scored 89 %, `items/repository.ts` 85 %, `suggest.ts` 87 %. **To do (done):** every one is triaged. Most are killed by new or extended tests; redundant code is taken out (the first lookup of `insertProduct`, the repeated stops of the question's timer, a needless Escape guard); 14 that cannot change the behavior are accepted, each with its reason in a comment. None showed a bug, and none needs the owner. The score is now 100 % without the accepted ones: the last full run had 8 survivors, and they are settled and run again.

From the whole-branch review (Opus 5.5, by reading; 0 Critical, 2 Important, 4 Minor) and the E2E run before it:

51. ✅ 🟠 **Problem:** the product form lost a correction made after a lost answer. The server had stored the first try; the second Save got that older product back (a repeated ID) or saw no difference from the opened one, and the form closed as if the correction was saved. [PRD-1](../requirements/PRD-catalog.md#prd-1) wants what was typed to be stored. Fixed in `d5fbdae`: the difference from the answer is sent as a change, and after a failed edit every field is sent.
52. ✅ 🟠 **Problem:** on the catalog, the browser and the lists page, the bar pinned at the bottom could cover the row that Tab had reached, while [APP-1.8](../requirements/APP-app-wide-behavior.md#app-1) wants it visible. Fixed in `89846a6`: the bar's height becomes the page's scroll padding. The E2E tests run in Chromium only, since Firefox ignores scroll padding for Tab; the lists page has no test of its own.
53. ✅ ⚪ **Problem:** when the haul's only item was removed in its drawer, closing the drawer dropped the focus to the page's body. Fixed in `9be05ec`: the add field takes it.
54. ✅ ⚪ **Problem:** the E2E test of [NFR-2.4](../requirements/NFR-non-functional-requirements.md#nfr-2) failed on a checkbox, though its ring is there: the house `Checkbox` draws it on the row, and the test looked only at the input. Fixed in `88addd4`, in the test.
55. ✅ ⚪ **Problem:** file summaries named wrong users or cases, and some lines were over 80 characters. Fixed in `c04cd83`.
56. ⏳ ⚪ **Problem:** the catalog and the add field can show something older than the server holds after a slow or lost answer. Filed as [OP-173](https://github.com/luiki-dev/szop/issues/526).
57. ⏳ ⚪ **Problem:** nothing says what a half-typed quantity does when the person switches apps. Filed as [OP-174](https://github.com/luiki-dev/szop/issues/527).
58. ⏳ ⚪ **Problem:** `add-bar.tsx` is long, and a few paths of the three phases have no test. Filed as [OP-175](https://github.com/luiki-dev/szop/issues/528).
59. ✖️ The smaller remarks of the reviews, dropped: two that correct themselves on the next load; a write inside a state updater that gives the same result twice; "0 of 0 items" (taste); the focus on the whole list after Remove from the keyboard; the focus after Undo with the mouse (older than this branch); the moved focus after Esc on the catalog link.
60. ✖️ ⚪ The re-review of these fixes approved them, with one remark: after a refused edit the next save sends all four fields, so it can overwrite a field changed on another device in between. Dropped: the last one wins, as in point 8.
61. ✅ The PR's first CI run failed in `browser-page.test.tsx`, "refuses more ticks than a list holds". **Problem:** the test clicked 501 boxes on a page that showed all 501 rows, and every click renders every row, so it took 30 s here and passed its limit of 60 s in CI. Fixed: it ticks them through searches of 25 rows, in 3 s.
62. ✅ ⚪ The owner's hand checks, 2026-12-14: **Problem:** "Add product" opened with no field focused, so the person had to press Name before typing the one thing the form needs. No requirement said otherwise; the form window's rule was made for editing. **To do:** done, 4.1 point 104.
63. ✅ ⚪ The owner's hand checks: **Problem:** the shade of a saved product vanished at once, which looks like a flicker. **To do:** done, it fades out, 4.1 point 105.
64. ✅ ⚪ The owner's hand checks: **Problem:** "Update catalog price" lost its second line while the price was unreadable, so "Edit item" changed its height while typing. **To do:** done, the line stays, empty.
65. ✅ ⚪ Measured while checking point 64: **Problem:** on a desktop "Edit item" still changes its height by one line (24 px) while a price is typed, because the line total under the price shows only with a readable price, and a wrong price adds its error when the field is left. It was so before this branch. **To do:** done, the owner chose one line kept for the total or the error, 4.1 point 106.
66. ✅ ⚪ The owner's hand checks: **Problem:** with the focus now in Name, a password manager offers a login there, as it did in the add field ([#434](https://github.com/luiki-dev/szop/issues/434)): it takes a field called "Name" for a login. **To do:** done, 4.1 point 107; the owner checks it with their manager.
67. ✅ ⚪ The owner's hand checks: **Problem:** without a quantity the line total said "€1.00 = €1.00", which tells nothing. **To do:** done, the line is empty, 4.1 point 106.

### 4.4 Questions waiting for the owner

1. ✅ Task 9, the size of a batch. **The owner chose (a) on 2026-12-14**; it was built after task 11 (4.1 point 44). **Problem:** 2.2 allows 500 items in one batch, but a request over 16 KiB gets 413 [Content Too Large] on every route ([NFR-4.13](../requirements/NFR-non-functional-requirements.md#nfr-4), [ADR 0062](../decisions/0062-urgent-security-fixes.md), decision 2), and 16 KiB holds 79 items with names of 20 characters, 57 with names of 100. A larger choice in the catalog browser cannot be saved. 500 items take 103 KB and 143 KB. **To decide:** (a) recommended: 256 KiB for this address only, with the session checked before the body is read, and the exception written into NFR-4.13; (b) 16 KiB stays and the browser lets the user tick about 50 products at once. 
2. ✅ The screenshots' baselines. **Problem:** the five new screenshot tests fail in CI until their baselines are committed, and some pictures of the list may have changed; only the owner starts the workflow that takes them. **To do:** the owner runs Actions → `e2e-baselines` → Run workflow, with this branch chosen; Claude then looks at the pictures and commits them. It holds up the green CI of the PR, not task 22. Done on 2026-12-14, see 4.3 point 41.

### 4.5 The state

All 22 tasks are built and reviewed, the whole-branch review is done and its findings are fixed or filed. The PR is open; what waits for the owner is in the summary below.

### 4.6 Summary

**Delivered.** The three phases as part 1 describes them: own products with a price and steps per unit ([PH-26](../roadmap.md#ph-26-catalog-and-units)), an add field that suggests products, asks for the quantity and asks before a duplicate ([PH-23](../roadmap.md#ph-23-smart-input)), and the catalog browser that adds many products at once ([PH-24](../roadmap.md#ph-24-catalog-browser)). All criteria of 1.5 are met, each with a test named by its ID. The decisions and the rejected options are in [ADR 0089](../decisions/0089-catalog-to-list.md).

**Decided alone,** what you may notice (the rest is in 4.1):

1. "Increase" keeps the question up for half a second after the press, and a second press in that time does nothing (4.1 point 108, your decision).
2. The suggestions and the question name the category with the one above it, "Milk › Plant-based" (point 52).
3. Enter adds what you typed, never a suggestion the mouse only rests on (point 54).
4. A product saved under a search that hides it clears the search, scrolls to it and shades it (points 30 and 31).
5. While a product is being saved, the form cannot be closed, so a refusal is always seen (point 28).
6. More than 500 ticks are refused on the page, before anything is sent (point 83).
7. The import's redirect can also show the question about leaving the browser (point 82).

**Deviations,** the ones that matter (the rest is in 4.2):

1. A product ID that only another workspace holds creates a product (201 [Created]) instead of 404 [Not Found]: every workspace's seed has the same IDs (4.2 point 3).
2. Many tests were written after their code, so there is no failing run on record for them (4.2). The mutation run of task 22 is what shows that the tests of the eight main files notice a change.

**Significant code changes:**

1. `apps/api/drizzle/0007_superb_echo.sql`: the unit's step, the product's price, the unique name and the backfill.
2. `apps/api/src/catalog/repository.ts` and `routes.ts`: products are created, changed and removed, and `timesListed` is counted on each read.
3. `apps/api/src/items/repository.ts` and `routes.ts`: the batch (one transaction, 256 KiB on this address only) and the atomic increase.
4. `apps/web/src/catalog/product-form.tsx` and `use-products.ts`: the product form and its changes.
5. `apps/web/src/lists/items/add-bar.tsx` and `suggest.ts`: the add field, the biggest file of the branch; [OP-175](https://github.com/luiki-dev/szop/issues/528) is to split it.
6. `apps/web/src/lists/use-items.ts`: the batch, the increase, and no quantity sent after a failed add.
7. `apps/web/src/lists/browser/`: the browser's page and its ticks.
8. `apps/web/src/shell/leave-question.tsx`: the one place that stops a navigation, used by pages.
9. `apps/web/src/shell/use-entry-state.ts`: what a page remembers for Back.
10. `apps/web/src/lists/list-screen.tsx` and `index.css`: `useBarOffset`, which keeps a focused row clear of a pinned bar.

**Findings:** all in 4.3; none is open. Your hand checks added six small ones (62 to 67), all fixed, and closed 39. The whole-branch review found nothing critical, two important problems (both fixed) and four minor ones.

**Checks on the final code:** `pnpm check` passes; E2E 345 passed, 54 skipped, 0 failed (on `c04cd83`; after it pictures, documents, one slow test and the fixes of points 62 to 67 changed, and the E2E of the screens they touch passed again). Mutation testing of the eight files with logic: 99.12%, and nothing survived when the parts changed after it were run again.

**Checked by hand** on 2026-12-14: the checks of 1.6 in the production-like environment, the phone's ones in Firefox for Android. The catalog's read takes 12 ms with the seeded products, 16 ms with 2,000 and 109 ms with about 90,000 list items as well (medians). Lighthouse on `/`: the largest paint comes after 3.0 to 3.1 s, over the limit of 2.5 s, the known bug [#387](https://github.com/luiki-dev/szop/issues/387); no layout shift.

**Not checked:** an iPhone (the owner has none), a real screen reader, and pictures 2.3 and 2.4 side by side with the mockup. The old API next to the new web app during a deploy was not judged.

**For you:** look again at the fixes of 4.3 points 65 to 67: the password manager in Name, the height of "Edit item", and a double press on "Increase".

**Limits:** the weekly limit is at 21% on 2026-12-14, after a reset during the build. The first screen's JavaScript is at 189.6 of 200 KB, so the next phase that adds to the list page may have to split it.
