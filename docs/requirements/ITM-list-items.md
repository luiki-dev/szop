# List items (ITM)

The items on a list: their fields, adding them, editing them, checking them off and their totals. Part of the [functional requirements](functional-requirements.md), which explain how requirements and their criteria are written and show the status of every requirement.

## ITM-1

🎯 [MVP] · 🚧 In progress (2 of 3) · ✅ Criteria finalized ([PH-17](../roadmap.md#ph-17-list-items))

An item has a name (required) and an optional category, quantity, unit, note and price per unit.

| ID | Criterion | Status |
|---|---|---|
| ITM-1.1 | An item has a name, which is required. | ✅ [PH-17](../roadmap.md#ph-17-list-items) |
| ITM-1.2 | An item may have a category at any level of the tree, a quantity, a unit, a note and a price per unit. | ✅ [PH-17](../roadmap.md#ph-17-list-items) |
| ITM-1.3 | Prices are shown in the list owner's currency. | ⬜ [PH-30](../roadmap.md#ph-30-settings-and-account-deletion) |

## ITM-2

🎯 [MVP] · ✅ Done (8 of 8) · ✅ Criteria finalized ([PH-23](../roadmap.md#ph-23-smart-input))

Smart add input: while typing, the app suggests catalog products whose names match. Picking a suggestion adds the product with its category, unit and price, then asks for the quantity. Pressing Enter adds the typed text as an ad-hoc item, or the product with that name.

| ID | Criterion | Status |
|---|---|---|
| ITM-2.1 | While the user types in the add bar, up to five catalog products whose names match show above it, from the first letter. | ✅ [PH-23](../roadmap.md#ph-23-smart-input) |
| ITM-2.2 | Picking a suggestion adds the product at once with its category, unit and price, and no quantity. | ✅ [PH-23](../roadmap.md#ph-23-smart-input) |
| ITM-2.3 | Enter or "Add" adds the typed text as an item of its own; when it equals a product's name, ignoring case, it acts as picking that product. | ✅ [PH-23](../roadmap.md#ph-23-smart-input) · an item of its own since [PH-17](../roadmap.md#ph-17-list-items) |
| ITM-2.4 | After an item is added from the add bar, the field is cleared and keeps the focus, so the next item can be typed at once. | ✅ [PH-17](../roadmap.md#ph-17-list-items) |
| ITM-2.5 | After a pick, the focus moves to the item's quantity, empty and optional, with a numeric keyboard; Enter or "Done" returns to the add bar. | ✅ [PH-23](../roadmap.md#ph-23-smart-input) |
| ITM-2.6 | While the phone's keyboard is open for the add bar, everything above the bar is dimmed; a tap on the dimmed part only closes the keyboard, opening or checking nothing, and a drag still scrolls the list. | ✅ [PH-46](../roadmap.md#ph-46-list-items-polish) |
| ITM-2.7 | Products already on the user's lists come first, the most frequent nearest the field; one ↑ reaches the nearest. | ✅ [PH-23](../roadmap.md#ph-23-smart-input) |
| ITM-2.8 | "Ask for quantity" in the list's ⋮ menu, on by default and kept on the device, turns the quantity step off for every list. | ✅ [PH-23](../roadmap.md#ph-23-smart-input) |

## ITM-3

🎯 [MVP] · ✅ Done (2 of 2) · ✅ Criteria finalized ([PH-23](../roadmap.md#ph-23-smart-input))

After an ad-hoc item is added, the app offers to save it to the catalog. Saving never happens automatically.

| ID | Criterion | Status |
|---|---|---|
| ITM-3.1 | After an item that is not in the catalog is added, the app offers "Save to catalog". | ✅ [PH-23](../roadmap.md#ph-23-smart-input) |
| ITM-3.2 | Nothing is saved unless the user opens the offer and saves the form; the form's category, unit and price also go to the item. | ✅ [PH-23](../roadmap.md#ph-23-smart-input) |

## ITM-4

🎯 [MVP] · ✅ Done (2 of 2) · ✅ Criteria finalized ([PH-23](../roadmap.md#ph-23-smart-input))

If an item with the same name (case-insensitive) is already on the list or in the haul, the app asks whether to increase its quantity or add a separate item.

| ID | Criterion | Status |
|---|---|---|
| ITM-4.1 | Adding a name that an item on the list or in the haul already has, ignoring case, asks whether to increase that item or add separately; with one in each, it is about the one on the list. | ✅ [PH-23](../roadmap.md#ph-23-smart-input) · [OP-041](https://github.com/luiki-dev/szop/issues/100) |
| ITM-4.2 | The question is asked whatever the units. The increase is one step of the existing item's unit ([UNT-1](UNT-units.md#unt-1)), and two steps when it has no quantity. | ✅ [PH-23](../roadmap.md#ph-23-smart-input) · [OP-047](https://github.com/luiki-dev/szop/issues/111), [OP-045](https://github.com/luiki-dev/szop/issues/112) |
| ITM-4.3 | Every press of "Increase" counts: two at the same moment, from two tabs or a double tap, add two steps. | ✖️ Dropped by [ADR 0089](../decisions/0089-catalog-to-list.md), decision 5: a user who presses too many times cannot take a step back there, so only the first press counts |

## ITM-5

🎯 [MVP] · ✅ Done (6 of 6) · ✅ Criteria finalized ([PH-24](../roadmap.md#ph-24-catalog-browser))

Catalog browser: navigate the category tree, select multiple products and add them to the list at once.

| ID | Criterion | Status |
|---|---|---|
| ITM-5.1 | From a list, the user opens the catalog browser and moves through the category tree or searches it. | ✅ [PH-24](../roadmap.md#ph-24-catalog-browser) |
| ITM-5.2 | The user ticks several products, also from different categories, and adds them in one go, each with its category, unit and price; the ticks survive searching and collapsing. | ✅ [PH-24](../roadmap.md#ph-24-catalog-browser) |
| ITM-5.3 | Products added together keep the order they were ticked in. | ✅ [PH-24](../roadmap.md#ph-24-catalog-browser) · moved from ORD-5.2 · [OP-041](https://github.com/luiki-dev/szop/issues/100) |
| ITM-5.4 | A product already on the list is marked "On the list", and one in the haul "In the haul"; neither can be ticked. | ✅ [PH-24](../roadmap.md#ph-24-catalog-browser) |
| ITM-5.5 | "Deselect all" clears every tick, also the hidden ones. | ✅ [PH-24](../roadmap.md#ph-24-catalog-browser) |
| ITM-5.6 | With more than 3 products ticked, leaving and "Deselect all" ask first. | ✅ [PH-24](../roadmap.md#ph-24-catalog-browser) |

## ITM-6

🎯 [MVP] · ✅ Done (6 of 6) · ✅ Criteria finalized ([PH-23](../roadmap.md#ph-23-smart-input))

Edit any field of an item. Changes affect only that item, and the catalog only when the user asks for it.

| ID | Criterion | Status |
|---|---|---|
| ITM-6.1 | The user edits any field of an item. | ✅ [PH-17](../roadmap.md#ph-17-list-items) |
| ITM-6.2 | Editing an item leaves the catalog as it is, unless "Update catalog price" is ticked; then Save also writes the price and unit to the product. | ✅ [PH-26](../roadmap.md#ph-26-catalog-and-units) |
| ITM-6.3 | Tapping an item's name opens its edit; the checkbox only checks it. | ✅ [PH-17](../roadmap.md#ph-17-list-items) |
| ITM-6.4 | "Update catalog price" shows for every item whose name is in the catalog, starts unticked, and is enabled only when the price or unit differs from the catalog's. | ✅ [PH-26](../roadmap.md#ph-26-catalog-and-units) |
| ITM-6.5 | − and + change the quantity by the unit's step ([UNT-1](UNT-units.md#unt-1)), never to zero or below. | ✅ [PH-23](../roadmap.md#ph-23-smart-input) |
| ITM-6.6 | In the haul's open drawer, tapping an item opens the same edit; the item stays checked, and closing the edit returns to the drawer. | ✅ [PH-23](../roadmap.md#ph-23-smart-input) |

## ITM-7

🎯 [MVP] · ✅ Done (4 of 4) · ✅ Criteria finalized ([PH-17](../roadmap.md#ph-17-list-items))

Check and uncheck an item. Remove an item.

| ID | Criterion | Status |
|---|---|---|
| ITM-7.1 | The user checks an item and unchecks it. | ✅ [PH-17](../roadmap.md#ph-17-list-items) |
| ITM-7.2 | Checking and unchecking send the state wanted, not a toggle, so a request repeated after a lost answer does no harm. | ✅ [PH-17](../roadmap.md#ph-17-list-items) · [OP-040](https://github.com/luiki-dev/szop/issues/99) |
| ITM-7.3 | The user removes an item. | ✅ [PH-17](../roadmap.md#ph-17-list-items) |
| ITM-7.4 | Checking an item stores the time of that check, also when it was checked before; unchecking clears it. | ✅ [PH-17](../roadmap.md#ph-17-list-items) |

## ITM-8

🎯 [MVP] · 🚧 In progress (0 of 5) · ✅ Criteria finalized ([PH-21](../roadmap.md#ph-21-shop-in-a-store))

Totals: the list shows the sum of line totals for all items, for remaining (unchecked) items and for checked items. A line total is price × quantity, or just the price when there is no quantity. Items without a price are left out.

| ID | Criterion | Status |
|---|---|---|
| ITM-8.1 | The list shows three totals: of all items, of the checked items, and of the unchecked items, the amount "to go". | 🚧 [PH-21](../roadmap.md#ph-21-shop-in-a-store) |
| ITM-8.2 | An item's line total is its price times its quantity, or its price alone when it has no quantity. | 🚧 [PH-21](../roadmap.md#ph-21-shop-in-a-store) |
| ITM-8.3 | Items without a price are left out of every total; when no item has a price, no amount is shown. | 🚧 [PH-21](../roadmap.md#ph-21-shop-in-a-store) |
| ITM-8.4 | A total always equals the sum of the line totals shown, each rounded to the cent. | 🚧 [PH-21](../roadmap.md#ph-21-shop-in-a-store) · [OP-041](https://github.com/luiki-dev/szop/issues/100) |
| ITM-8.5 | When some items have no price, the haul's drawer says how many ("3 items have no price"). | 🚧 [PH-21](../roadmap.md#ph-21-shop-in-a-store) |
