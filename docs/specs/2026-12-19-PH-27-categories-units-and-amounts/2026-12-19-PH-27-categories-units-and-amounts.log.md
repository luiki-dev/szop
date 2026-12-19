# Log: categories, units and amounts (PH-27 + PH-51 + PH-21)

Sections 4.1 to 4.3 of [the spec](../2026-12-19-PH-27-categories-units-and-amounts.md), one numbered line per point; the numbering goes on across the sections.

## Contents

- [4.1 Decided alone](#41-decided-alone)
- [4.2 Deviations](#42-deviations)
- [4.3 Findings](#43-findings)

### 4.1 Decided alone

1. The roadmap heading "PH-27 Categories" stays although the saved orders moved to PH-54: issue #56 and other documents link its anchor.
2. OP-041's currency part ("a default currency for guests") moves to PH-30 with ITM-1.3 (brainstorm decision 19); the issue stays a sub-issue of PH-21 for the units and category-moves parts.
3. "Put all back" uses one new address, `PATCH /api/lists/:listId/items`, for both the put-back and its Undo, since Undo must restore each item's own check time; 500 items with times take about 40 KB, so it gets the batch's 256 KiB limit and the same session check before the body, and NFR-4.13 names it (task 7).
4. The category tree is guarded by locking the workspace's row for every category write, the existing pattern of the quotas, instead of a tree-specific lock or a database trigger: one lock for quotas and tree rules, and writes of one workspace are rare enough that serializing them costs nothing visible.
5. The same pure rules (`tree.ts` in `packages/shared`) run in the browser (to refuse before sending and grey the picker) and in the server (inside the lock), so the two never disagree; the unique indexes are the net under them.

6. The category mode adds no history entry: it is plain state over the catalog's kept state, so Back leaves the page as it does today (the spec's review, 2.5 point 1).
7. Category writes from one browser go out one after another (one mutation scope), so a drop right after an add never sends an order the server calls stale.
8. A save naming a unit deleted meanwhile keeps the editor open with a message, instead of a generic "not found" (Review Focus 4).
9. The spec's `critical` review: the builder's restatement matched the brainstorm's decisions; its questions were answered in part 2 (depth of the top level, same parent, usage per workspace, no-price line without prices, offline in the mode, the unit lock, the import's label, the toast's count). Nothing changed part 1.
10. The log file moved into the spec's folder (`docs/specs/<spec-name>/<spec-name>.log.md`, beside `mockups/`), the owner's choice before approving part 1; `docs/specs/CLAUDE.md`, the glossary and the start and finish skills follow. It refines [ADR 0090](../../decisions/0090-spec-log-and-task-reads.md), decision 1: the phase's ADR records it.
11. Units are always in alphabetical order (`compareNames`), the owner's change to 1.4 point 2 before approving part 1: no `units.position` column is added (none existed), `readCatalog` and the web's cache sort by name, the new criterion [UNT-1.8](../../requirements/UNT-units.md#unt-1) covers it, and the mockup's units page shows the order.
12. Task 1: 2.2 gives `createUnitSchema`'s step only as "within `catalogUnitSchema`'s" (at least 1); the step is also capped at 9,999,000 (`itemLimits.quantity.max`), the database's `units_step_check`, so a too-large step is a 400 [Bad Request] with a message instead of a database error.
13. Task 1: 2.2 does not say what `haulAmounts` gives for `inHaul` and `toGo` when `total` is null; they are 0, since the screen shows no money then (2.5 point 4) and a number keeps the type simple for the callers.
14. Task 1: the unit label's limit is `itemLimits.unitLabel = 100`, counted in code points by `nameSchema` like a unit's name, so a label copied from a unit name always passes; `checkItemsSchema` reads IDs in lower case, as `createItemSchema` does, so a repeated ID in other case is refused.
15. Task 1: `unitText` is in `items.ts` beside the item's schema, as 2.2 names no file for it; with a `unitId` whose unit is not in the map, it falls back to the label.
16. Task 1: until task 2's migration adds the column, the web's optimistic add writes `unitLabel` from the fields or null, and the API's tests expect `unitLabel: null` in item answers.
22. Task 2: `GuestItem` is typed from `list_items`, so the new column made the import's guest-item query fail to compile. Expected: 2.3 "Import" leaves the import's label rules to task 7. Did: the query only reads `unit_label` as well, so a guest item's own label is copied with it, which 2.3 asks for anyway ("keeps its own label"); filling the label from the guest unit's name stays with task 7.
23. Task 2: two tests in `db/schema.test.ts` inserted two units named "box" into one workspace, and a second top-level category "C" and unit "kg" beside the same names; the new unique indexes refuse that. Did: gave those rows other names ("box" plus the step, "C2", "g"); the cases test steps and references to another workspace, not names, so what they check is unchanged.
24. Task 2: the brief's "Decided before the start" says the label is written on create, but no test file in the task covers it. Did: one case in `items/repository.test.ts`, an item created with "pack" and one without read back as "pack" and null.
28. Task 3: 2.3 names `checkCategoryQuota` beside `checkProductQuota` without saying whether it locks. Did: it locks the workspace row itself, as `checkProductQuota` does, so the quota test can run it alone; the route also calls `lockWorkspace` first, so the row is locked twice in one transaction, which costs nothing.
29. Task 3: a repeated ID is looked up among the workspace's categories after the lock and before the tree's checks, so it answers 200 even when its name is taken now or its parent is gone, as products do.
30. Task 3: a `PATCH` with only a `parentId` equal to the current one changes nothing and answers the stored category; one with a different `parentId` answers 400 `invalid_input` (the brief), also when `name` comes with it, and nothing is renamed.
40. Task 4: a different `parentId` is now a move, which replaces the 400 of point 30. 2.3's `PATCH` row lists 404 [Not Found] without saying for what. Did: a `parentId` that is not one of the workspace's categories answers 404 and nothing changes, as `POST` does for a foreign parent.
41. Task 4: a move leaves a gap in the positions of the old level. Expected: nothing in 2.3 asks to renumber it. Did: left the gap; the order is read by position, so it holds, and the order route (task 5) writes 0 to n−1 again. Cost if wrong: one more update per move.
42. Task 4: the CAT-1.5 test finds loops with a recursive query (`WITH RECURSIVE … CYCLE`) in raw SQL, which the builder cannot say ([Drizzle](../../development/tools/drizzle.md#queries-the-builder-not-raw-sql)). Its two moves are two requests at once, each its own transaction on its own pool connection, as the brief asks.
43. Task 4: the Review Focus 2 test holds the workspace lock in a second transaction, makes the target parent deeper, and commits only once `pg_locks` shows the move waiting, not after a fixed sleep. Both concurrency tests were checked to fail with `lockWorkspace` removed from the `PATCH`.
47. Task 5: 2.3 gives `usage` the answer `{ items }` and 404, without saying what a foreign or unknown ID does. Did: a category not in the caller's workspace is 404, an item count of another workspace never enters (the count filters by `workspace_id`).
48. Task 5: `PUT …/order` with a `parentId` that is not one of the workspace's categories answers 404 (2.3), checked before the children are compared; an `ids` list that is not exactly the parent's children (missing, extra, foreign, or the wrong parent's) is 409 `order_stale` with nothing changed. The positions are written one `UPDATE` each (at most 300), renumbering 0 to n−1 and so closing the gaps of point 41.
51. Task 6, expected: a taken unit name answers with the stored name (2.3, "Messages": "A unit named kg already exists." for "KG"). Done: create and rename read the other unit holding the name in any case inside the transaction and name that one; the 23505 net names the requested name, as `categories.ts` does. A read, not only the index, because the index error carries no stored name.
52. Task 6, expected: a create with a non-null `unitId` writes `unit_label = null` (2.3, "Item unit"). Done: `insertItem` and `insertItems` null the label then, also when the body carries one, so a unit and a label never sit on one item; with a null or absent unit the body's label is kept, which is Undo's case.

### 4.2 Deviations

17. Task 1: 2.2 says `createItemSchema` gains `unitLabel` "optional (default null)"; it is optional without a Zod default, as every other optional field there. A default would make the field required in `CreateItem`, the type the web uses to build its requests, and break about 20 callers; an absent label reaches the database as null, which is the same result.
31. Task 3: 2.3 says the `name_taken` message names the stored name. The index's 23505 (a race the lock makes impossible) is answered with "A category named X already exists there." using the asked name, since the rows are not read again outside the ended transaction; the rules of `tree.ts` give the full messages first.
No deviations in task 6. The tests were written first and failed (16 red) before `units.ts` existed.

### 4.3 Findings

18. Task 1, review, ⚪ minor: `moveRefusal`'s comment said a move to the current parent passes the first two checks; the depth check still runs and passes only on a valid tree, so the comment overstated it. ✅ Fixed, the comment says "on a valid tree".
19. Task 1, review, ⚪ minor: the tree property picked categories with `fc.nat(12)` while a sequence runs to 80 operations, so later categories were never moved, deleted or used as a parent, which weakens the property the spec asks for (2.6). ✅ Fixed, `fc.nat(30)`.
20. Task 1, review, ⚪ minor: `haul.ts`'s summary named callers that do not exist yet, against `file-summaries.md` (no history, true at the commit). ✅ Fixed.
21. Task 1, review, ⚪ minor: `items.test.ts`'s summary lists the `unitLabel` case under `createItemSchema:` while the test sits in its own `describe`. ✖️ Dropped: a matter of taste, the case is findable under that name.
25. Task 2, review, ⚪ minor: `list_items_unit_label_check` had no test, while the name and note limits beside it are tested in `db/schema.test.ts`, so losing the check in a later migration would go unnoticed. ✅ Fixed, a case there: an empty label and one of 101 characters are refused (23514), one of 100 is accepted.
26. Task 2, review, ⚪ minor: the api suite prints a pg `DeprecationWarning` ("client.query() when the client is already executing a query"), there before this phase; the contract asks for clean test output. ⏳ Left for /finish-phase.
27. Task 2, review, ⚪ minor: point 11 said migration `0008` drops `units.position`, a column that never existed; `0008` correctly drops nothing (2.1, only additions). ✅ Fixed, point 11 reworded.
32. Task 3, ⚪ minor: one full api run failed once in `lists/items` tests (a case near line 454 of an items route test, `expect(await rows(a, body.id)).toBe(1)`), and passed in the next three runs with no change. Expected: a stable suite. Did: left it, not reproduced; it may be load from a parallel run of mine. ⏳ Left for /finish-phase.
33. Task 3, review, 🟠 important: category IDs were compared case-sensitively with stored lower-case UUIDs, so an upper-case repeated ID on POST gave 500, an upper-case `parentId` 404, an upper-case `:id` in PATCH 404; items lower-case theirs (point 14). ✅ Fixed in the fix commit: `toLowerCase()` on the IDs of the category schemas and the unit create schema, and on the route's `:id`; three API cases and one shared case.
34. Task 3, review, ⚪ minor: the cases header of `categories.test.ts` did not match the titles. ✅ Fixed in the fix commit.
35. Task 3, review, ⚪ minor: the `isNameTaken` comment passed 80 columns. ✅ Fixed in the fix commit.
36. Task 3, review, ⚪ minor: `checkCategoryQuota` repeats `checkProductQuota` (task 6 would add a fourth copy). ⏳ Left for the whole-branch review.
37. Task 3, review, ⚪ minor: the 23505 net (`nameTaken` in the route) has no test and its message is not the stored name's. ⏳ Left for the whole-branch review.
38. Task 3, review, ⚪ minor: the guest-without-workspace test checks only the 201, not the stored workspace and row. ⏳ Left for the whole-branch review.
39. Task 3, review, ⚪ minor: the flaky items test (point 32) is not investigated. ⏳ Left for the whole-branch review.
44. Task 4, review, ⚪ minor: `waitForALockWait` counted lock waits of every database, so another test worker's wait could let the test commit before its own move waited, and the test would no longer prove the lock. ✅ Fixed in the fix commit: it reads `pg_stat_activity` for `wait_event_type = 'Lock'` in `current_database()`; not `pg_locks` as point 43 says, since a wait for a row's transaction has no database there.
45. Task 4, review, ⚪ minor: a move-only `PATCH` that met the 23505 net answered 500 [Internal Server Error], since `nameTaken` rethrew without a name; expected 409 `name_taken` (2.3, "Name taken"). ✅ Fixed in the fix commit: it gets the category's current name. No test: under the lock the tree's check reads every row the index sees and `sameNameKey` agrees with `lower(name)`, so only a write that skips the lock could reach the net.
46. Task 4, review, ⚪ minor: a move leaves a gap in the old level's positions (point 41). ✖️ Dropped: a matter of taste, the order holds and task 5's order route renumbers.
49. Task 5, review, ⚪ minor: no test shows that `PUT …/order` and `DELETE` take `lockWorkspace` (2.3, "The lock"); removing it from either route leaves every test green, unlike task 4's move tests. It matters because a delete racing a move could leave a category under a deleted parent's place unnoticed by any test. ⏳ Left for the whole-branch review in `/finish-phase`, which decides whether a race test is worth it there.
50. Task 5, review, ⚪ minor: the order route writes one `UPDATE` per child, unchanged positions included (point 48, a `shortcut:` comment). ✖️ Dropped: at most 300 rows under the workspace lock, no user-visible cost.
53. Task 6, ⚪ minor: no test shows that a unit create takes `lockWorkspace`, nor two creates at the 50-unit limit at once (task 3 has the category one in `quotas.test.ts`). The create does lock and count after the insert, as `checkCategoryQuota` does, so the risk is a later change removing the lock unseen. ⏳ Left for the whole-branch review, with point 49.
