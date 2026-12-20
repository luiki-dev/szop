# Log: archive, categories orders and templates (PH-25 + PH-54 + PH-28)

Sections 4.1 to 4.3 of [the spec](../2026-12-20-PH-25-archive-orders-templates.md).

## 4.1 Decided alone

1. ✖️ Templates as rows of `lists` with a kind, proposed to save code, were turned down by the owner at the approval: templates have tables of their own, `templates` and `template_items` (key decision 17). The cost: item code exists twice on the server, and the editor's hooks are separate from the list's.
2. List rows gain `itemCount` and `checkedCount` from `GET /api/lists`: today's rows carry no counts, and the mockup, the Templates page and "From template" need them (spec 1.4 point 2).
3. A saved order's unknown categories rank after the known ones of their level, by `1_000_000 + position`, then the name (spec 2.2).
4. The spec's critical review (a builder's questions on Sonnet 5.5, a restatement of parts 1 and 2 on Opus 5.5) settled, before the approval: archived lists count against the 200 lists; bulk archive skips templates and never re-stamps a date; `DELETE` reads; check routes refuse a template with 404; a copy's repeated ID copies nothing twice; `updateList` compares with `IS DISTINCT FROM`; `errors.ts` passes a route's own code; the import keeps archived lists archived, numbers a clashing template name, and asks a guest with only own products; bulk ids 1 to 100 as delete; one list scope for every item change with `othersWait` keyed on the item; the Server dialog gains Redis (spec 1.4 points 3 to 8, 2.2 to 2.5).
5. A category moved to another parent keeps its saved rank among its new siblings: storing the parent with each saved position would cost a column and a comparison for a case the user rarely meets; if wrong, the moved category sits at an odd place until the order is saved again.

## 4.2 Deviations

None yet.

## 4.3 Findings

None yet.
