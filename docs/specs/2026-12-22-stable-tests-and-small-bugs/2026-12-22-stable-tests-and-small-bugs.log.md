# Log: stable tests and small bugs

Sections 4.1 to 4.3 of [the spec](../2026-12-22-stable-tests-and-small-bugs.md).

## 4.1 Decided alone

1. The spec's review (Sonnet 5.5) settled, before the approval: a save without a unit stays optimistic, so the category message shows only for a save with a unit; the category is emptied after its refusal; the Categories order dialog cannot be closed while it waits; `Accept` decides only for an address with a dot.
2. The review doubted `pointer-events: none` for bug #563. Tried on a small page in Playwright's Chromium and Firefox: clicks still lost in Chromium, so a CSS fade-in was proposed. The owner rejected it on a mockup: the cross-fade stays, and #563 is dropped (spec 1.4 point 5).
3. The E2E tests run with reduced motion, and the shell then starts no view transition: the lost taps the owner accepts must not make a test red.

## 4.2 Deviations

1. Task 1: no test of 20 rounds. Even 20 rounds of eight creates hit the race in one run of five, so the test would have been flaky itself. A trigger raises the same error of the database instead (`refuseNames`), and the test failed with 409 [Conflict] before the fix every time.

## 4.3 Findings

1. Task 2's runs of 2026-12-22, one each:

   | Run | Time | Failed |
   |---|---|---|
   | Unit tests, idle | 63 s | 1: `list-page.test.tsx` ITM-7.3 "removing an item from its edit sheet offers Undo…" |
   | Unit tests, under load | 108 s | 1: `list-page.test.tsx` NET-1.4 "a rename that fails while the person types again…" |
   | E2E, 8 workers | 334 s | 1: `items.spec.ts:581` in Firefox |
   | E2E, 4 workers | 407 s | none |

2. Task 3, the unit tests of 2.2. Their twelve files ran together, 20 times, beside 16 busy processes:

   | Test | Cause | Outcome |
   |---|---|---|
   | `list-page` NET-1.4 | A request that never gets an answer gives up after 10 s, in a later test, and shows its toast there | ✅ Fixed in `test/setup.ts`; a test that forces it failed before |
   | `templates-page` TPL-1.3 | A request sent as its test ends looks for its handler after the reset, and the next test fails | ✅ Fixed in `test/setup.ts`; seen in 1 of the first 20 runs, a test that forces it failed every time before, and 20 more runs are green |
   | `sign-in` LIM-4.3 | 20 slow tries take more than the 10 s the bound allowed | ✅ The bound follows the time the tries took |
   | `browser-page` "refuses more ticks…" | 501 rows, against the 5 s limit | ✅ 2.7 s with the file alone and idle, so the test did not change; the longer limit of task 2 covers a loaded machine |
   | `list-page` ITM-7.3 | Not known: failed once in task 2's idle run. A request of an earlier test may explain it, not proven | ➖ Not reproduced in 200 repeats of the test (80 of them under load) nor in the 40 runs of its file; no change |
   | The other rows for `api` and `web` | The limits of 1 s and 5 s, by 2.2 | ➖ Not reproduced with the limits of task 2; no change |
