# Units (UNT)

The units of measure items and products use. Part of the [functional requirements](functional-requirements.md), which explain how requirements and their criteria are written and show the status of every requirement.

## UNT-1

🎯 [MVP] · 🚧 In progress (1 of 8) · ✅ Criteria finalized ([PH-51](../roadmap.md#ph-51-units))

Add, rename and delete units, and set each unit's step. Renaming changes the unit everywhere; items keep the label of a deleted unit.

A unit has a step, by which − and + and the increase of an item already on the list change a quantity: kg 0.5, g 100, l 1, ml 100, pcs 1 and pack 1. Without a unit the step is 1.

| ID | Criterion | Status |
|---|---|---|
| UNT-1.1 | A new workspace starts with the default units, such as pcs, kg, g, l, ml and pack. | ✅ [PH-16b](../roadmap.md#ph-16b-workspace-from-the-default-data) |
| UNT-1.2 | A user adds, renames and deletes units. | 🚧 [PH-51](../roadmap.md#ph-51-units) |
| UNT-1.3 | Renaming a unit changes it everywhere; items that use a deleted unit keep its label. | 🚧 [PH-51](../roadmap.md#ph-51-units) · [OP-041](https://github.com/luiki-dev/szop/issues/100) |
| UNT-1.4 | Deleting a unit removes it as the default unit of the products that had it. | 🚧 [PH-51](../roadmap.md#ph-51-units) · [OP-041](https://github.com/luiki-dev/szop/issues/100) |
| UNT-1.5 | A user sets each unit's step. | 🚧 [PH-51](../roadmap.md#ph-51-units) |
| UNT-1.6 | Before deleting a unit, the confirmation says how many catalog products will lose it. | 🚧 [PH-51](../roadmap.md#ph-51-units) |
| UNT-1.7 | Unit names are unique in a workspace, regardless of letter case. | 🚧 [PH-51](../roadmap.md#ph-51-units) |
| UNT-1.8 | Units are listed in alphabetical order, in the pickers and on the Units page; they are not reordered by hand. | 🚧 [PH-51](../roadmap.md#ph-51-units) |
