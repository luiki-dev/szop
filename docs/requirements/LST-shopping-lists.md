# Shopping lists (LST)

Creating, viewing, archiving, duplicating and resetting shopping lists. Part of the [functional requirements](functional-requirements.md), which explain how requirements and their criteria are written and show the status of every requirement.

## LST-1

🎯 [MVP] · ✅ Done (10 of 10) · ✅ Criteria finalized ([PH-23](../roadmap.md#ph-23-smart-input))

Create, rename and delete a list. Deleting requires confirmation.

| ID | Criterion | Status |
|---|---|---|
| LST-1.1 | A user creates a list by giving it a name. | ✅ [PH-16a](../roadmap.md#ph-16a-guests-first-list) |
| LST-1.2 | The owner renames a list on its screen, by editing the title or through Rename in the list's menu. | ✅ [PH-16a](../roadmap.md#ph-16a-guests-first-list) |
| LST-1.3 | The owner deletes a list through Delete in the list's menu; after confirming, the lists page opens. | ✅ [PH-16c](../roadmap.md#ph-16c-managing-lists) |
| LST-1.4 | On the lists page, "New list" is the main action, pinned at the bottom on a phone. | ✅ [PH-16a](../roadmap.md#ph-16a-guests-first-list) |
| LST-1.5 | "New list" opens the new list's screen with its name field focused; Enter with a non-empty name creates the list, and Esc or an empty name leaves without creating anything. | ✅ [PH-16a](../roadmap.md#ph-16a-guests-first-list) |
| LST-1.6 | On the lists page, "Select" starts selecting lists, and on a phone a long press on a list starts it with that list selected. While selecting, a tap on a list toggles it instead of opening it, and X, Esc or Back stops selecting. | ✅ [PH-16c](../roadmap.md#ph-16c-managing-lists) |
| LST-1.7 | While selecting, the header shows how many lists are selected, "Select all" (or "Deselect all" when all are) and Delete, disabled with none selected; selecting started by a long press stops when the last list is deselected. | ✅ [PH-16c](../roadmap.md#ph-16c-managing-lists) |
| LST-1.8 | Delete asks once for the selected lists, naming their count; after confirming, all of them are deleted or, on failure, none, and the lists page stays. | ✅ [PH-16c](../roadmap.md#ph-16c-managing-lists) |
| LST-1.9 | The new list's screen keeps the name a field until the list is created, with "Create", which creates it as Enter does; "Create" is disabled while the name is empty or too long. | ✅ [PH-16c](../roadmap.md#ph-16c-managing-lists) |
| LST-1.10 | After a list is created, its add field has the focus. | ✅ [PH-23](../roadmap.md#ph-23-smart-input) · [OP-170](https://github.com/luiki-dev/szop/issues/519) |

## LST-2

🎯 [MVP] · 🚧 In progress (2 of 3) · ✅ Criteria finalized ([PH-25](../roadmap.md#ph-25-archive-and-duplicate))

View all active lists. View archived lists separately.

| ID | Criterion | Status |
|---|---|---|
| LST-2.1 | The lists page, the home screen, shows every active list, newest first. | ✅ [PH-16a](../roadmap.md#ph-16a-guests-first-list) |
| LST-2.2 | Archived lists are on a page of their own, "Archive" in the menu, most recently archived first, each with its archive date. | 🚧 [PH-25](../roadmap.md#ph-25-archive-and-duplicate) |
| LST-2.3 | With no list yet, the lists page shows the raccoon and "Create your first list" and offers "New list". | ✅ [PH-16a](../roadmap.md#ph-16a-guests-first-list) |

## LST-3

🎯 [MVP] · 🚧 In progress (0 of 4) · ✅ Criteria finalized ([PH-25](../roadmap.md#ph-25-archive-and-duplicate))

Archive and unarchive a list. An archived list is read-only until unarchived.

| ID | Criterion | Status |
|---|---|---|
| LST-3.1 | The owner archives a list from its menu, or several from the selection on the lists page; they leave the active lists and appear in the archive, with "Undo" for 10 seconds. | 🚧 [PH-25](../roadmap.md#ph-25-archive-and-duplicate) |
| LST-3.2 | The owner unarchives a list from the archived list, or several from the selection on the archive page; they return to the active lists. | 🚧 [PH-25](../roadmap.md#ph-25-archive-and-duplicate) |
| LST-3.3 | An archived list's name, settings and items cannot be changed, added, checked or removed; the API answers such a change with 409. | 🚧 [PH-25](../roadmap.md#ph-25-archive-and-duplicate) |
| LST-3.4 | On an archived list, unarchiving, deleting, duplicating and saving as a template still work. | 🚧 [PH-25](../roadmap.md#ph-25-archive-and-duplicate) · [OP-047](https://github.com/luiki-dev/szop/issues/111) |

## LST-4

🎯 [MVP] · 🚧 In progress (0 of 2) · ✅ Criteria finalized ([PH-25](../roadmap.md#ph-25-archive-and-duplicate))

Duplicate a list. The items are copied and all start unchecked. Shares are not copied.

| ID | Criterion | Status |
|---|---|---|
| LST-4.1 | The owner duplicates an active or archived list through "New list", with the name filled in and selected: the copy is active and has every item, all unchecked, and the list's settings and categories order. | 🚧 [PH-25](../roadmap.md#ph-25-archive-and-duplicate) |
| LST-4.2 | A duplicate has no shares. | 🚧 [PH-25](../roadmap.md#ph-25-archive-and-duplicate) |

## LST-5

🎯 [MVP] · ✅ Done (2 of 2) · ✅ Criteria finalized ([PH-21](../roadmap.md#ph-21-shop-in-a-store))

"Put all back" returns every checked item to the list.

| ID | Criterion | Status |
|---|---|---|
| LST-5.1 | "Put all back", at the end of the haul's drawer, returns every checked item to the list. | ✅ [PH-21](../roadmap.md#ph-21-shop-in-a-store) |
| LST-5.2 | "Put all back" acts at once and offers "Undo" for 10 seconds. | ✅ [PH-21](../roadmap.md#ph-21-shop-in-a-store) |

## LST-6

🎯 [MVP] · 🚧 In progress (0 of 1) · ✅ Criteria finalized ([PH-28](../roadmap.md#ph-28-templates))

"Save as template" creates a template from the list's items.

| ID | Criterion | Status |
|---|---|---|
| LST-6.1 | "Save as template" asks for the template's name, filled in and selected, and creates a template with the list's items, without their checked state, and its categories order. | 🚧 [PH-28](../roadmap.md#ph-28-templates) |
