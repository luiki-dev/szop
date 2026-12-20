# Categories (CAT)

The category tree: creating, renaming, moving, reordering and deleting categories. Part of the [functional requirements](functional-requirements.md), which explain how requirements and their criteria are written and show the status of every requirement.

## CAT-1

🎯 [MVP] · ✅ Done (7 of 7) · ✅ Criteria finalized ([PH-27](../roadmap.md#ph-27-categories))

Create, rename and delete categories at any level of the tree. Move a category under a different parent. Names are unique among the categories that share a parent.

| ID | Criterion | Status |
|---|---|---|
| CAT-1.1 | A user creates a category at the top level or under any category. | ✅ [PH-27](../roadmap.md#ph-27-categories) |
| CAT-1.2 | A user renames a category. | ✅ [PH-27](../roadmap.md#ph-27-categories) |
| CAT-1.3 | A user moves a category, with its subcategories, under another category or to the top level, through the category form's "Parent" field. | ✅ [PH-27](../roadmap.md#ph-27-categories) |
| CAT-1.4 | A move under the category itself or one of its subcategories is refused. | ✅ [PH-27](../roadmap.md#ph-27-categories) · [OP-041](https://github.com/luiki-dev/szop/issues/100) |
| CAT-1.5 | Two moves made at the same moment never leave a loop in the tree. | ✅ [PH-27](../roadmap.md#ph-27-categories) · [OP-041](https://github.com/luiki-dev/szop/issues/100) |
| CAT-1.6 | After any change to the tree, every list follows the new order. | ✅ [PH-27](../roadmap.md#ph-27-categories) |
| CAT-1.7 | Category names are unique among the categories that share a parent, regardless of letter case; the same name may repeat elsewhere. A new category, a rename or a move that would repeat a name at its place is refused. | ✅ [PH-27](../roadmap.md#ph-27-categories) |

## CAT-2

🎯 [MVP] · ✅ Done (3 of 3) · ✅ Criteria finalized ([PH-27](../roadmap.md#ph-27-categories))

Reorder sibling categories, by dragging, by keyboard, or from a category's menu.

| ID | Criterion | Status |
|---|---|---|
| CAT-2.1 | A user reorders the categories that share a parent by dragging a handle, and every list follows the new order. A drag never moves a category to another parent. | ✅ [PH-27](../roadmap.md#ph-27-categories) |
| CAT-2.2 | The same reordering works by keyboard: Space on the focused handle picks the category up, the arrow keys move it within its parent, Space drops it and Escape puts it back. | ✅ [PH-27](../roadmap.md#ph-27-categories) |
| CAT-2.3 | Each category's menu offers "Move up" and "Move down", which move it one place among the categories that share its parent. | ✅ [PH-27](../roadmap.md#ph-27-categories) |

## CAT-3

🎯 [MVP] · 🚧 In progress (2 of 3) · ❔ Criteria not finalized

Deleting a category also deletes its subcategories. The confirmation shows how many products and items are affected. Catalog products and list items labeled with a deleted category become uncategorized.

| ID | Criterion | Status |
|---|---|---|
| CAT-3.1 | Deleting a category also deletes its subcategories. | ✅ [PH-27](../roadmap.md#ph-27-categories) |
| CAT-3.2 | Before deleting, the confirmation says how many catalog products and list items will lose their category. | ✅ [PH-27](../roadmap.md#ph-27-categories) |
| CAT-3.3 | Catalog products, list items and template items labeled with a deleted category become uncategorized. | 🚧 [PH-27](../roadmap.md#ph-27-categories) · products and list items; template items in [PH-28](../roadmap.md#ph-28-templates) · [OP-041](https://github.com/luiki-dev/szop/issues/100) |

## CAT-4

🎯 [MVP] · 🚧 In progress (0 of 6) · ✅ Criteria finalized ([PH-54](../roadmap.md#ph-54-categories-order-schemes))

Saved orders of the categories ("Biedronka", "Lidl"): save the current order under a name, load one into the current order, assign one to a list. Delivered by [PH-54](../roadmap.md#ph-54-categories-order-schemes), whose brainstorm reviews these drafts.

| ID | Criterion | Status |
|---|---|---|
| CAT-4.1 | A user saves the current order of the categories under a new name, or over an existing saved order. | 🚧 [PH-54](../roadmap.md#ph-54-categories-order-schemes) |
| CAT-4.2 | A saved order keeps only the order on each level. Loading it into the current order acts at once with "Undo" for 10 seconds, orders only the categories it saved that still exist, and never adds, removes or moves a category to another parent; categories added after it was saved go to the end of their level. | 🚧 [PH-54](../roadmap.md#ph-54-categories-order-schemes) |
| CAT-4.3 | A list's or template's optional "Categories order", set from its ⋮ menu or for several from the selection on the lists page, picks a saved order, or "Current order" (the default); the list's header shows the saved order's name. | 🚧 [PH-54](../roadmap.md#ph-54-categories-order-schemes) |
| CAT-4.4 | Overwriting or deleting a saved order asks first and says how many lists and templates use it; overwriting changes those lists' order at once, and deleting returns them to the current order. | 🚧 [PH-54](../roadmap.md#ph-54-categories-order-schemes) |
| CAT-4.5 | A workspace holds at most 100 saved orders, with names unique regardless of letter case. | 🚧 [PH-54](../roadmap.md#ph-54-categories-order-schemes) |
| CAT-4.6 | A guest who logs in to an existing account loses own saved orders, and the import question says so; imported lists and templates use the account's current order. | 🚧 [PH-54](../roadmap.md#ph-54-categories-order-schemes) |
