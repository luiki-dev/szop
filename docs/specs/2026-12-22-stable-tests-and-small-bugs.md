# Stable tests and small bugs

The spec of one bundle outside the roadmap's phases: tests that fail without a fault in the code, locally and in CI, and eight open points and bugs around them. The rules for this file are in [`CLAUDE.md`](CLAUDE.md).

## Contents

- [1. For the owner](#1-for-the-owner)
- [2. Design](#2-design)
- [3. Plan and progress](#3-plan-and-progress)
- [4. Log](#4-log)

## 1. For the owner

### 1.1 Goal

A red run means a fault in the code. Today it often means a busy machine: you wait for CI and then for its repeat, and a phase takes longer because Claude chases failures that are not there. Along the way, a few small bugs you marked as next.

### 1.2 Scope

1. **In:**
   1. **Tests:** [#515](https://github.com/luiki-dev/szop/issues/515), [OP-181](https://github.com/luiki-dev/szop/issues/560), the CI failures since 2026-12-13 that no issue holds (2.2), and the settings at which the tests pass on a loaded machine.
   2. **Bugs:** [#564](https://github.com/luiki-dev/szop/issues/564) (the list re-sorts late after Apply), [#547](https://github.com/luiki-dev/szop/issues/547) (the wrong "This unit was deleted"), [#383](https://github.com/luiki-dev/szop/issues/383) (an address like `/v1.2` shows raw JSON), [#387](https://github.com/luiki-dev/szop/issues/387) (the first screen's picture comes late).
   3. **Open points:** [OP-182](https://github.com/luiki-dev/szop/issues/561) (the screenshot mask hides real content), [OP-119](https://github.com/luiki-dev/szop/issues/328) (a command for one API test file).
   4. **A new bug, found while measuring for this spec:** the same product sent twice at once can answer "already in the catalog" to one of the two (1.4 point 1).
2. **Out:** [#563](https://github.com/luiki-dev/szop/issues/563) (a tap or key lost during the fade between screens; 1.4 point 5), [#528](https://github.com/luiki-dev/szop/issues/528), [#501](https://github.com/luiki-dev/szop/issues/501), [#463](https://github.com/luiki-dev/szop/issues/463); splitting the web bundle.

### 1.3 Key decisions

The numbers in brackets are the decisions in `.sessions/brainstorm/2026-12-22-stable-tests/`.

| # | Decision | Why | Rejected |
|---|---|---|---|
| 1 | One branch, one PR (1, 2) | The bugs and the flaky tests touch the same screens | A PR per issue |
| 2 | Both are fixed: the settings, and each test or code with a race of its own (4, 5) | Longer limits alone would hide a real race; fixing tests alone would leave the busy machine | More retries in CI |
| 3 | "Stable" is a fixed number of green full runs under load (6), see 1.4 point 2 | A number can be checked | "Looks fine for a while" |
| 4 | A failure nobody can reproduce goes on a list of potential troublemakers; when it comes back, you and Claude decide: rewrite or delete (7) | No time spent on guesses | Deleting at once |
| 5 | The first screen's picture is only loaded earlier and measured again; above 2.5 s the issue stays open with the new numbers (3) | A bundle split is a phase of its own | Splitting it now |

### 1.4 Refinements against the conversation

1. **The double-send bug joins the scope.** `PRD-1.1: two creates with the same ID at once` failed on an idle machine. **Problem:** two identical requests at once, such as a retry after a lost answer, should answer 201 [Created] and 200 [OK]; the API sometimes answers 409 [Conflict] to the second, so the user reads that their own product is taken. Templates are created by the same pattern and get the same check.
2. **The number:** 5 full runs of `pnpm test` in a row under load (one busy process per core), 3 without it, and 3 full E2E runs, all green. Each repaired test also runs 20 times alone. A red run is examined, fixed, and the count starts again.
3. **The edit form tells three cases apart (no mockup: no new element, only text):**
   1. A deleted unit: as today.
   2. A deleted category, in a save that also has a unit: the same kind of message at the category field, "This category was deleted. Pick another or save without one.", and the field is emptied. Today it wrongly blames the unit. A save without a unit closes the form at once and a refusal shows as a toast, as today.
   3. The item, its list or its template is gone: the form closes. Today it does so only for a removed item; for a removed list it blames the unit.
4. **Apply in "Categories order" (no mockup):** the button stays busy until the list is sorted, then the dialog closes over the list in its new order. Until then it cannot be closed. If the new list cannot be loaded, the dialog closes anyway, since the order is saved.
5. **The fade between screens stays as it is** (the owner, 2026-12-22, after a working mockup of both fades). **Problem that stays:** during the 200 ms fade a tap is lost, and a key typed at once on the new screen sometimes is (about 10 % of automated runs). Rejected: the new screen fading in while the old one goes at once, which loses nothing but looks worse to the owner. [#563](https://github.com/luiki-dev/szop/issues/563) is closed as ✖️ dropped. The E2E tests run with reduced motion, so they do not fail on it; the tests of the fade itself turn motion on.
6. **The list of potential troublemakers** is a section of [`testing.md`](../development/testing.md): test, date, error, run.

### 1.5 Acceptance criteria

1. **Whole:** none is new. These are met again where a bug broke them: [APP-5.1](../requirements/APP-app-wide-behavior.md#app-5), [UNT-1.3](../requirements/UNT-units.md#unt-1), [CAT-4.3](../requirements/CAT-categories.md#cat-4), [PRD-1.1](../requirements/PRD-catalog.md#prd-1).
2. **In part:** [NFR-3.3](../requirements/NFR-non-functional-requirements.md#nfr-3), measured again; it may stay above 2.5 s.
3. **Outside the requirements:** 1.4 point 2.

### 1.6 How the owner validates

1. **One click before the end:** when Claude asks, on GitHub: *Actions*, *e2e-baselines*, *Run workflow*, with this branch under "Use workflow from". Claude may not start workflows. Claude then checks each picture and commits the changed ones.
2. **Local, about 5 minutes:** open `/v1.2` and see "Nothing here"; give a list another categories order and see it sorted as the dialog closes.
3. **AWS:** nothing.
4. **Checked by hand:** nothing.

### 1.7 How it is built, time and risks

1. **Method and models:** 12 tasks. The settings, the flaky tests and the runs natively, on the main session's model: they share one machine, and a subagent's own test runs would disturb the measurements. Tasks 5 to 9 by subagents on Sonnet 5.5, one at a time.
2. **Review level: `standard`:** no data model, no security; two new error codes and a changed way of answering addresses.
3. **Mutation testing: no.**
4. **Limits:** 🟢 on track: 27% of the week is used. When it runs late, the first thing trimmed is #387.
5. **Risks:** longer limits make a truly failing test report later, by seconds. Fewer parallel processes make an idle run slower; so they are only cut if 2.1's longer limits are not enough. Some failures may never be reproduced and only reach the list.
6. **Lenses:** nothing to buy or add as a dependency; no AWS cost; no data migration; future debt: the list of troublemakers must be read when a test fails, so the testing guide says so.

## 2. Design

### 2.1 The settings

Measured on 2026-12-22, on 16 cores with 15 GB of memory; "under load" is 16 busy processes beside the tests:

| Run | Settings | Time | Failed |
|---|---|---|---|
| Full, idle | today's | 69 s | 1 (the double send, a real bug) |
| Full, under load | today's | 114 s | 11: 3 `api`, 8 `web` |
| `api` and `web` side by side, under load | the longer limits below | 106 s, 97 s | 2: `sign-in.test.ts` (its own bound of 890 s, got 888), `browser-page.test.tsx` (over 20 s) |

One run each, so task 11 is the proof, not this table.

1. **Testing Library:** `configure({ asyncUtilTimeout: 5000 })` in `apps/web/src/test/setup.ts`; the default is 1000 ms. It only lengthens a wait that would have failed.
2. **Vitest:** `testTimeout: 20_000` for `api` and `web`, `hookTimeout: 30_000` for `api`; the defaults are 5 s and 10 s. A test with a limit of its own keeps it only where it is longer.
3. **Vitest's workers:** unchanged, since the longer limits were enough. A cap is tried only if task 2's runs under load still fail on time.
4. **Playwright:** `workers: 4` locally if 8 (half the cores, the default) is not green; CI keeps its own number. The limits of a test (30 s) and of `expect` (5 s) stay until task 4 shows one is the cause.

### 2.2 The failing tests and what is known

| Test | Seen | Known or suspected |
|---|---|---|
| `catalog-page.test.tsx` PRD-1.2, PRD-1.3 focus after Cancel and Save | CI `main` 12-16 (line 721), 12-20 (line 758, focus on `<main>`) | Fails at 1.3 s: the 1000 ms limit, or a real focus race; find which |
| `browser-page.test.tsx` "refuses more ticks than a list holds…" | CI 12-14, local under load at 20 s | 501 rows; make the test smaller, not only its limit longer |
| `add-bar.test.tsx` ITM-4.3, APP-6.1 Esc | #515 | 300 ms waits against a 500 ms timer |
| `undo-remove.test.tsx` ITM-7.3, `login-page.test.tsx` ACC-3.11, `routes.test.tsx`, `categories-order` CAT-4.3, `list-page` ITM-7.3, browser ITM-5.1/5.2 | #515, OP-181 | The 1000 ms limit |
| `templates-page.test.tsx` TPL-1.3 | OP-181 | A request of the test before it arrives late |
| API `sign-in.test.ts` LIM-4.3, `items/routes.test.ts` LIM-1.8 | Local under load | Vitest's 5 s limit; `sign-in` also expects over 890 s of a 900 s lock after 20 slow tries: the bound must follow the time the tries took |
| API `catalog/routes.test.ts` PRD-1.1 two creates | Local, idle | A real bug (2.3) |
| `quotas.spec.ts:46` | CI 12-20 | Enter is pressed before the removal is saved, so the list is still full |
| `items.spec.ts:578` | CI 12-14 | Reload before the last save ended |
| `categories.spec.ts:43` Firefox | CI 12-20 | axe `target-size` on "Collapse all"; a moment of the layout or a real overlap |
| `loading.spec.ts` 112, 136; `categories.spec.ts:85`; `items.spec.ts` 464, 581 (Firefox); APP-3.1 "Open menu" | #515, OP-181 | Too many browsers at once; the click may be lost in the fade (task 5) |

An E2E test that must wait for a save waits for its response (`page.waitForResponse`, begun before the action), never for a fixed time.

### 2.3 The bugs

1. **Double send:** `insertProduct` skips only a conflict on the key, so a second insert with the same ID can hit the name's unique index first and throws 23505. On a taken name, the route looks the ID up in the caller's workspace, after the failed transaction: found means 200 with the stored row, else 409 `name_taken` as today. The same in `POST /api/templates`. Units, categories and saved orders lock the workspace first and are safe.
2. **#547:** the item updates of lists and templates answer 404 with `unit_not_found` or `category_not_found` when the foreign key `…_unit_id_fkey` or `…_category_id_fkey` refuses them; any other 404 stays `not_found`. Status codes do not change. A foreign unit or category gets the same code as a missing one, so nothing of another user shows; `items/routes.test.ts:333` changes to the new codes. After `category_not_found` the form empties the category and reads the catalog again; when both are deleted, the second refusal comes with the next Save. The codes join the list in `packages/shared/src/api-error.ts`. `EditItem` branches on `ApiRequestError.code` and no longer reads the list again.
3. **#564:** the mutation's `onSuccess` in `useAssignOrder` returns the invalidation of `lists` and `templates`, so it stays pending until they are read; a failed read does not fail it. While it is pending the dialog ignores ✕, Escape and a tap outside, or the selection would not end. The other users of `refreshUsers` do not change.
4. **The fade in the tests (#563 dropped):** under reduced motion the app shell gives `<ViewTransition>` `update="none"`, so no view transition starts, as `visual-design.md` already says; today only its animation is off, and React still ignores events while it prepares one. With motion on, nothing changes. Playwright's configuration sets `reducedMotion: "reduce"` for every project; a test about motion or the fade sets `no-preference` itself.
5. **#383:** a GET or HEAD outside `/api` with a dot in its last segment gets `index.html` when its `Accept` header names `text/html` and the path is not under `/assets/`; otherwise the JSON 404 [Not found], as today. An address without a dot is answered as today, whatever its `Accept`.
6. **#387:** the raccoon is preloaded from `index.html` through Vite's own handling of the hashed name, if the measurement gains from it; measured before and after, three runs each.
7. **OP-182:** the `[role="status"]` mask goes; what differs between two runs is masked by a narrower locator.
8. **OP-119:** `apps/api/package.json` and `apps/web/package.json` get no script. The root's `pnpm test <part of the path>` already runs one file; the documents that tell an implementer how to run a test name it.

### 2.4 Living docs

`testing.md` (settings, the list, the mask), `tools/playwright.md`, `tools/vitest.md`, `CLAUDE.md` of this folder (the one-file command). One ADR for the settings and the meaning of "stable", written by `/finish-phase`.

## 3. Plan and progress

Part 1 approved by the owner on 2026-12-22. Order: tasks 1, 2, 3, 5, 4, then 6 to 12.

### 3.1 Review Focus

1. A product sent twice at once where the second has another name: 200 with the stored one (task 1).
2. A same-ID product in another user's workspace: still 409 or 201 by the caller's own data, nothing of theirs shown (task 1).
3. A deleted category and a deleted unit in one save: one message, the form stays, and the next Save shows the other (task 7).
4. Apply when the reload of the list fails: the dialog closes, no "not saved" toast (task 6).
5. A missing `/assets/x.js` asked for with `Accept: text/html`: JSON 404, never the page (task 8).

### 3.2 Rules for every task

- Run one file with `pnpm test <part of the path>`; the whole suite only in tasks 2 and 11.
- A flaky test is reproduced before it is changed: alone 20 times under load. Not reproduced: no change to it, a row in the list.
- No test is skipped, deleted or given a retry.
- `docs/requirements/` gets no change of status: the criteria stay ✅.

### 3.3 Tasks

### Task 1: the same product or template sent twice at once

- **Files:** Modify `apps/api/src/catalog/routes.ts`, `apps/api/src/templates/routes.ts`; Test `apps/api/src/catalog/routes.test.ts`, `apps/api/src/templates/routes.test.ts`.
- **Interfaces:** none new; the answers of 2.3 point 1.
- [x] Tests that force it: 20 rounds of two creates with the same ID and name give `[200, 201]` and one row; run, see it fail.
- [x] The lookup by ID on a taken name; the tests of Review Focus 1 and 2; run, see it pass; commit.
- **Method and model:** native, the main model: the cause is already in hand.
- **Record:** c487b808..6f7d7852; Opus 5.6; no fix round; ✅ the `api` project green, 981 tests. The race is forced by a trigger, not by rounds (4.2 point 1). Later tasks: `refuseNames` in `test/database.ts` makes a name's index refuse every insert for one test.

### Task 2: the settings

- **Files:** Modify `vitest.config.ts`, `apps/web/src/test/setup.ts`, `apps/api/vitest.config.ts`, `apps/web/vitest.config.ts`, `e2e/playwright.config.ts` as 2.1 says.
- [x] Set the values of 2.1; one full run idle and one under load; note times and failures in the log; commit.
- [x] E2E: measure 4 and 8 workers, one full run each; keep the higher that is green; commit.
- **Method and model:** native: it needs the machine to itself.
- **Record:** the commit "test: longer limits and four E2E workers"; Opus 5.6; no fix round; ✅ the results are in 4.3 point 1. Task 3: two failures are left, both in `list-page.test.tsx`. Task 4: `items.spec.ts:581` failed in Firefox at 8 workers.

### Task 3: the unit tests that still fail

- **Files:** Modify the tests of 2.2 that fail after task 2, and the code where the race is real.
- [x] Each row of 2.2 for `api` and `web`: 20 runs alone under load; the cause; the fix; 20 green runs; a commit per cause.
- [x] `browser-page.test.tsx` "refuses more ticks…": under 5 s idle, with the same assertion.
- **Method and model:** native, as task 2.
- **Record:** the commits "keep a test's late answers out of the next one", "let the lock's wait follow the time the tries took" and "let a test's requests reach the fake API before it is reset"; Opus 5.6; no fix round; ✅ the twelve files of 2.2 ran 20 times under load without a failure. What each row turned out to be is in 4.3 point 2.

### Task 4: the E2E tests

- **Files:** Modify `e2e/tests/quotas.spec.ts`, `items.spec.ts`, `categories.spec.ts`, `loading.spec.ts`, and the code where the race is real.
- [x] Each row of 2.2 for E2E with `--repeat-each=20`; the cause; the fix; 20 green runs; a commit per cause.
- **Method and model:** native, as task 2.
- **Record:** seven commits, from "keep the menu open when the first page comes" to "keep a toast when the first page comes"; Opus 5.6; ✅ under load, 12 tests 20 times in each project: 699 passed, 80 skipped, 1 failed (APP-3.1, a second defect of the app), and after its fix that test passed 60 of 60. The 13 files with toasts then passed once, idle (293 passed, 55 skipped). Causes: log 4.3 point 3.

### Task 5: no fade in the E2E tests

- **Files:** Modify `apps/web/src/shell/app-shell.tsx`, `e2e/playwright.config.ts`; Test `apps/web/src/shell/shell.test.tsx`, `e2e/tests/shell.spec.ts`.
- [x] The failing tests: under reduced motion a change of screen starts no view transition; in E2E, a click and a typed word right after a change of screen, `--repeat-each=20`. The change of 2.3 point 4; 20 green runs; the tests of the fade still pass with motion on; commit.
- **Method and model:** subagent, Sonnet 5.5. It runs before task 4, whose failures it may explain.
- **Record:** the commit "start no view transition under reduced motion"; Sonnet 5.6; no fix round; ✅ the new E2E test passed 60 of 60 (20 in each project). The whole E2E suite: 396 passed, 60 skipped, 3 failed, all of them `dialog-gutter.spec.ts` #476, which looks at a fade and now sets `no-preference`; that file and `shell.spec.ts` passed after it.

### Task 6: Apply closes over the sorted list (#564)

- **Files:** Modify `apps/web/src/catalog/use-category-orders.ts`, `apps/web/src/lists/categories-order-dialog.tsx`; Test the dialog's test file.
- [x] Tests: with the list's answer held back, Apply is busy and the dialog open; after it, closed and sorted; Review Focus 4. Fail, fix, pass, commit.
- **Method and model:** subagent, Sonnet 5.5.
- **Record:** `7047fc60` and the comments' correction after it; Sonnet 5.6; one fix round (comments only, by the main model); ✅ 76 tests of the dialog, the saved orders and the lists page, and `categories-orders.spec.ts` in all three projects. Review: approved, three minor findings (log 4.3 point 5).

### Task 7: which thing was deleted (#547)

- **Files:** Modify `packages/shared/src/api-error.ts`, `apps/api/src/items/repository.ts`, `items/routes.ts`, `apps/api/src/templates/repository.ts`, `templates/routes.ts`, `apps/web/src/lists/items/edit-item.tsx`; Test their test files.
- **Interfaces:** the codes `unit_not_found`, `category_not_found` (404).
- **Read:** 1.4 point 3, 2.3 point 2, 3.1 point 3.
- **Decided before the start:** nothing beyond them.
- [x] API tests: a deleted unit, a deleted category, a missing item, for lists and templates. Fail, fix, pass, commit.
- [x] Web tests: the three cases of 1.4 point 3 and Review Focus 3; the helper `refused` answers with a code. Fail, fix, pass, commit.
- **Method and model:** subagent, Sonnet 5.5.
- **Record:** `576ba3ed`, `35b0285f` and "show one refusal at a time in Edit item"; Sonnet 5.6; one fix round (by the main model); ✅ `edit-item` 52 tests, the templates' routes 27, the items' routes in the builder's run of 75, and `items`, `templates` and `units` in E2E (80 passed, 16 skipped). Review: approved, four minor findings (log 4.3 point 6).

### Task 8: an address with a dot (#383)

- **Files:** Modify `apps/api/src/web/routes.ts`; Test `apps/api/src/web/*.test.ts`.
- **Read:** 2.3 point 5, 3.1 point 5.
- **Decided before the start:** nothing beyond them.
- [x] Tests: `/v1.2` and `/foo.bar` with `Accept: text/html` give the page; `/foo.png` with `image/*` and Review Focus 5 give the JSON 404. Fail, fix, pass, commit.
- **Method and model:** subagent, Sonnet 5.5.
- **Record:** `f7b21285` and the comment's correction after it; Sonnet 5.6; one fix round (a comment, by the main model); ✅ 21 tests of `web/`, and 86 of `security/` in the builder's run. Review: approved, two minor findings (log 4.3 point 7). `/finish-phase`: ADR 0023 needs a note on decision 6 ("do not depend on headers") and on its `/lists/milk.2` example.

### Task 9: the first screen's picture (#387)

- **Files:** Modify `apps/web/index.html` or `apps/web/vite.config.ts`.
- **Read:** 2.3 point 6; issue [#387](https://github.com/luiki-dev/szop/issues/387).
- **Decided before the start:** the median of LCP (Largest Contentful Paint, when the largest element shows) decides. If it does not fall, no change to the code, and the numbers still go to the log.
- [x] Three Lighthouse runs before, the preload, three after, on `pnpm check:prodlike --keep`; keep it only if the median falls; the numbers go to the log; commit.
- **Method and model:** subagent, Sonnet 5.5.
- **Record:** `33edd6cb`, taken back inside `7e0cb043`, a docs commit, because commitlint has no `revert` type; Sonnet 5.6; no reviewer, since no code stays. Median LCP 3009 ms before and 2886 ms after, still above 2.5 s; the preload was dropped for its cost (log 4.2 point 2, numbers in 4.3 point 8). #387 stays open with the new numbers.

### Task 10: the mask, the one-file command and the docs

- **Files:** Modify `e2e/support/screenshot.ts`, `docs/development/testing.md`, `docs/development/tools/playwright.md`, `docs/development/tools/vitest.md`, `docs/specs/CLAUDE.md`.
- **Read:** 2.3 points 7 and 8; 2.4; the log's 4.3 points 2 to 4 (the list).
- [x] The mask; the docs of 2.4 with the list of potential troublemakers; commit.
- **Method and model:** native: small.
- **Record:** the commit "test(e2e): mask only what changes from run to run"; Opus 5.6; no reviewer: one line of test code and docs; ✅ the pictures match between two local runs without the mask (4.3 points 9 and 10). Task 12: four pictures change, the catalog browser and the product form, each on both screens.

### Task 11: the proof

- [x] The runs of 1.4 point 2 on the final code; dates, times and results in the log; commit.
- **Method and model:** native: it needs the machine to itself.
- **Record:** `7becc04e` (the title fix) and the commit "docs(spec): record the proof"; Opus 5.6; ✅ all green on the second count (4.3 point 12); the first found one more flaky test, whose cause was in the app (4.3 point 11).

### Task 12: the baselines

- [x] Ask the owner for the click of 1.6 point 1; download `screenshot-baselines`; look at every picture; commit only the changed ones; the PR's E2E is green.
- **Method and model:** native: it waits for the owner.
- **Record:** `5e9208c7`; Opus 5.6; no reviewer: pictures only; ✅ four pictures changed, the ones Task 10 named, and each differs only by the count line in place of the mask; the other 61 are identical; the PR's CI is green, E2E included.

## 4. Log

Sections 4.1 to 4.3 are in [the log file](2026-12-22-stable-tests-and-small-bugs/2026-12-22-stable-tests-and-small-bugs.log.md).

### 4.4 Questions waiting for the owner

None.

### 4.5 The state at a limit stop

None.

### 4.6 The summary

**Delivered.** The tests pass on a busy machine: 3 idle and 5 loaded unit runs and 3 E2E runs, all green without retries, and every repaired test 20 times ([log 4.3](2026-12-22-stable-tests-and-small-bugs/2026-12-22-stable-tests-and-small-bugs.log.md), point 12). In the app:

1. The same product or template sent twice at once answers 201 [Created] and 200 [OK], never "already in the catalog".
2. Edit item says at its field that the category was deleted, and closes when the item, its list or its template is gone (#547).
3. "Categories order" closes over the list already in its new order (#564).
4. A typed address with a dot, such as `/v1.2`, shows the app's "Nothing here" (#383).
5. Found on the way: a menu opened, or a message shown, while the first page loads no longer disappears, and the tab's title changes together with the page.

The decisions are in [ADR 0095](../decisions/0095-stable-tests.md).

**Decided alone** ([log 4.1](2026-12-22-stable-tests-and-small-bugs/2026-12-22-stable-tests-and-small-bugs.log.md)): the E2E tests run with reduced motion, so the taps you accepted to lose cannot turn a test red (point 3); the two defects of the first load were fixed in the branch without an issue (point 4).

**Deviations** ([log 4.2](2026-12-22-stable-tests-and-small-bugs/2026-12-22-stable-tests-and-small-bugs.log.md)): the double send is tested by forcing the conflict, not by 20 rounds, which would have been flaky themselves (point 1); the preload of the first screen's picture was measured and dropped, so #387 stays open (point 2). Against 1.4 point 3, which kept the deleted unit's case "as today": its extra toast "Check your connection and try again" is gone, since it contradicted the message at the field (log 4.3, point 13).

**Significant changes:**

1. `apps/api/src/catalog/routes.ts` and `apps/api/src/templates/routes.ts`: a taken name first looks the ID up in the caller's workspace.
2. `apps/api/src/items/repository.ts`: `unit_not_found` and `category_not_found`, told apart by the foreign key.
3. `apps/api/src/web/routes.ts`: an address with a dot gets the app when the request accepts HTML.
4. `apps/web/src/lists/items/edit-item.tsx` and `apps/web/src/lists/use-items.ts`: the form's own messages, with no toast beside them.
5. `apps/web/src/catalog/use-category-orders.ts` and `apps/web/src/lists/categories-order-dialog.tsx`: Apply waits for the sorted list.
6. `apps/web/src/shell/app-shell.tsx` and `apps/web/src/app.tsx`: no view transition under reduced motion, the menu survives the first load, and the toasts live outside the shell.
7. `apps/web/src/test/setup.ts`, the two `vitest.config.ts` and `e2e/playwright.config.ts`: the limits, and a test's late requests kept out of the next one.
8. `e2e/support/screenshot.ts`: the mask no longer hides the catalog's count line.

**Findings** ([log 4.3](2026-12-22-stable-tests-and-small-bugs/2026-12-22-stable-tests-and-small-bugs.log.md)): the whole-branch review found nothing 🔴 Critical or 🟠 Important.

- ✅ Fixed: its three ⚪ Minor findings (point 13), the late title (point 11), and the tasks' findings in points 2 to 8 except those below.
- ✖️ Dropped, with the reasons in the log: Back during a pending Apply (point 5); a save without a unit when the unit and the category are both deleted (point 6); other spellings of `/api` and `/assets/` (point 7).
- ⏳ [#387](https://github.com/luiki-dev/szop/issues/387): the lists page's LCP is 3.0 s, above 2.5 s (point 8).
- ➖ Not reproduced: six rows in [potential troublemakers](../development/testing.md#potential-troublemakers).

**Hand checks** (`/demo-check`, 2026-12-23, on `5e9208c7` in the production-like environment):

- ✅ By the owner: `/v1.2` shows "Nothing here"; a list given another categories order is sorted as the dialog closes; on a phone in Firefox for Android, a swipe does not close the "Categories order" sheet while it saves.
- ✅ By Claude: `pnpm check:prodlike`.
- ❌ Lighthouse on `/`, two runs: LCP 3.0 and 3.1 s, above 2.5 s, which is #387 above; CLS 0; TBT 120 and 140 ms.

**Waiting for the owner:** the merge.

**Checks on the final head:** ✅ 2026-12-23 on `07faeb77`: lint, format, types and 2697 of 2697 unit tests; E2E 399 passed, 60 skipped, none failed (the skipped ones include the screenshots, which run only in CI). After it, only documents, one code comment and the four pictures changed; CI is green on `5e9208c7`.

**Weekly limit:** 🟢 on track: 32% of the week was used at the last reading.
