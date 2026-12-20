# ADR 0093 — Categories, units and amounts phase details

- **Status:** ✅ Accepted
- **Date:** 2026-12-20
- **Settles:** the PH-27 and PH-51 parts of [OP-041](https://github.com/luiki-dev/szop/issues/100) (category moves, units), [OP-051](https://github.com/luiki-dev/szop/issues/103) (undoing "Put all back") and [OP-171](https://github.com/luiki-dev/szop/issues/522) (optional fields marked)

## Context

Until this bundle, the categories and units were the seed's alone. **Problem:** the user could not make the lists follow their store's aisles, could not add the units they buy in, and the haul said nothing about money. [PH-27](../roadmap.md#ph-27-categories), [PH-51](../roadmap.md#ph-51-units) and [PH-21](../roadmap.md#ph-21-shop-in-a-store) were built as one spec, [`2026-12-19-PH-27-categories-units-and-amounts.md`](../specs/2026-12-19-PH-27-categories-units-and-amounts.md), whose part 1 the owner approved and whose log holds every call made during the build.

**Problem:** a category tree that several tabs can change at once can form a loop (A under B and B under A) or pass the depth limit unless the writes are serialized ([CAT-1.5](../requirements/CAT-categories.md#cat-1)). Deleting a unit must not empty the items that use it ([UNT-1.3](../requirements/UNT-units.md#unt-1)).

## Decisions

| # | Decision | Options considered | Outcome |
|---|---|---|---|
| 1 | Where the tree is edited | A Categories page of its own; a mode of the Catalog page. | **A category mode of the Catalog page ("Edit categories")**: products fold away, the search hides, Done restores what was open. The owner chose it in the brainstorm. |
| 2 | How categories are reordered | A drag only; buttons only; both. | **A drag handle (mouse, a 250 ms long press on touch, Space and the arrows on the keyboard) and "Move up" / "Move down" in the row's menu**, for [WCAG 2.5.7](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements). A drag stays within one parent; the form's "Parent" field changes the parent. The owner chose it. |
| 3 | The drag library | Hand-written pointer handling; `@dnd-kit`. | **`@dnd-kit` (core, sortable, utilities), one context per level**, with `MouseSensor`, `TouchSensor` and `KeyboardSensor`. A `PointerSensor` was rejected during the build: it answers a finger at once and skips the long press, so scrolling over the handles would drag. Claude decided this. |
| 4 | Concurrent tree writes | Optimistic checks only; a recursive check in SQL; one writer per workspace. | **Every category write and every unit create first locks the workspace row (`SELECT … FOR NO KEY UPDATE`)**, then reads the tree and applies the shared rules (`packages/shared/src/tree.ts`: depth, loops, sibling names). A lock that conflicts with itself makes one workspace's writes run one at a time; tests hold the lock and see each route wait. Approved with part 1. |
| 5 | Unique names | Checked in code only; a unique index only. | **Both:** the shared rules refuse a taken name with the stored name in the message, and unique indexes on `lower(name)` (per parent for categories, per workspace for units) are the net, mapped to `409 name_taken`. Approved with part 1. |
| 6 | A unit's deletion | Block it while in use; empty the items' unit; keep its name. | **The item keeps the name as `unit_label`**: the delete locks the unit row, writes its name into the items' label, then deletes; the foreign key sets only `unit_id` to null. Picking a unit for that item replaces the label, and "No unit" clears it (the owner's remark at validation). The owner chose it. |
| 7 | The order of a level | Positions sent per row; the whole level at once. | **`PUT /catalog/categories/order` takes the level's full list of IDs** and answers `409 order_stale` when they are not exactly the parent's children, so a reorder made on an old view never loses a category. Claude decided this. |
| 8 | Saving the wait states | Optimistic everywhere; wait for the server where a refusal is likely. | **Optimistic for reorders, unit changes and checks; the category delete and a save of the Edit item form wait for the server's answer**, so a row never leaves and comes back, and a unit deleted meanwhile is said in the form. The owner asked for the second in the build. |
| 9 | Checking many items | One request per item; one batch. | **`PATCH /lists/:listId/items` sets the `checkedAt` of up to 500 items in one `UPDATE`, all or nothing (404 when one is missing)**, for "Put all back" and its Undo; the Undo sends only the items still on the list. Claude decided this. |
| 10 | The haul's amounts | A new line; in the header. | **"€28.47 of €36.54" in the header, the money to go under the bar, "3 items have no price" on the drawer's line**, counting the whole list. The owner chose it. |
| 11 | Optional fields | Asterisk; bold; a badge; a word. | **"(optional)" after the label, in every form**, in `FormField`, so the accessible name carries it. The owner chose it. |

## Consequences

- Migration `0008` adds the label column, the two unique indexes and a length check; it only adds.
- `@dnd-kit` is a new runtime dependency (`docs/development/tools/dnd-kit.md`), within the Content Security Policy unchanged.
- The import counts own categories and units as lost data. A reorder sets `updated_at` on its whole level, so reordered seed categories count as own; this is accepted.
- Mutation testing of the tree, the amounts and the new routes reached 100 in all six files, the rest accepted in the code with reasons.
- A save whose item was removed meanwhile, with a unit picked, still says the unit was deleted: bug [#547](https://github.com/luiki-dev/szop/issues/547).
