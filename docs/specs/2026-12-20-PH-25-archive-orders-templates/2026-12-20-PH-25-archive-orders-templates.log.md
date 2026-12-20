# Log: archive, categories orders and templates (PH-25 + PH-54 + PH-28)

Sections 4.1 to 4.3 of [the spec](../2026-12-20-PH-25-archive-orders-templates.md).

## 4.1 Decided alone

1. Templates are rows of `lists` with `kind = 'template'`, not a table of their own: the items' routes, the list screen, the import's copy and CAT-3.3's uncategorizing work for them unchanged (spec 1.4 point 1).
2. List rows gain `itemCount` and `checkedCount` from `GET /api/lists`: today's rows carry no counts, and the mockup, the Templates page and "From template" need them (spec 1.4 point 2).
3. A saved order's unknown categories rank after the known ones of their level, by `1_000_000 + position`, then the name (spec 2.2).

## 4.2 Deviations

None yet.

## 4.3 Findings

None yet.
