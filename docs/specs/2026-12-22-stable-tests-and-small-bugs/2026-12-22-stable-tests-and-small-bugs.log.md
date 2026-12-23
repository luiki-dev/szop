# Log: stable tests and small bugs

Sections 4.1 to 4.3 of [the spec](../2026-12-22-stable-tests-and-small-bugs.md).

## 4.1 Decided alone

1. The spec's review (Sonnet 5.5) settled, before the approval: a save without a unit stays optimistic, so the category message shows only for a save with a unit; the category is emptied after its refusal; the Categories order dialog cannot be closed while it waits; `Accept` decides only for an address with a dot.
2. The review doubted `pointer-events: none` for bug #563. Tried on a small page in Playwright's Chromium and Firefox: clicks still lost in Chromium, so a CSS fade-in was proposed. The owner rejected it on a mockup: the cross-fade stays, and #563 is dropped (spec 1.4 point 5).
3. The E2E tests run with reduced motion, and the shell then starts no view transition: the lost taps the owner accepts must not make a test red.
4. Task 4: the two defects of the app it found (the menu and the toast of the first load) are small, so they are fixed in the branch without an issue.

## 4.2 Deviations

1. Task 1: no test of 20 rounds. Even 20 rounds of eight creates hit the race in one run of five, so the test would have been flaky itself. A trigger raises the same error of the database instead (`refuseNames`), and the test failed with 409 [Conflict] before the fix every time.
2. Task 9: the median fell, and the preload was dropped all the same. `index.html` serves every screen, so each one without the raccoon would download it for nothing, and Chrome would warn in the console that it was not used (seen on `/catalog`). `e2e/prodlike/screens.spec.ts` expects an empty console and could fail on a slow machine. The gain, 122 ms with overlapping runs, does not reach 2.5 s and is not worth that.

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

3. Task 4, the E2E tests of 2.2, 20 times in each project beside 16 busy processes. "Forced" means that the suspected cause was made to happen on purpose:

   | Test | Cause | Outcome |
   |---|---|---|
   | `shell` APP-3.1, "Open menu" | **Problem:** a defect of the app. The frame of the first load is replaced by the page's, and the menu opened in it closed by itself ([APP-1.1](../../requirements/APP-app-wide-behavior.md#app-1) says the button opens it). Forced: 3 of 3 failed | ✅ Fixed in `app-shell.tsx`, with a unit test that failed before |
   | `shell` APP-3.1, the toast | **Problem:** a defect of the app, of the same kind. The frame of the first load had no place for toasts, so a failure told in that moment (here Log out) was never shown. Seen once in 60 | ✅ `Toasts` moved from the shell to `app.tsx`; a unit test that failed before; 60 of 60 under load |
   | `items` journey (578, 581) | The reload comes before the last save ends. Forced with saves 1.5 s late: 6 of 6 failed, 12 of 12 pass now | ✅ The test waits for the last save's response |
   | `items` 581 and `categories` 85 in Firefox | The 30 s limit of a test: the traces show 190 to 213 steps with no hang, and about 3 s for each axe scan | ✅ `timeout: 60_000` |
   | `categories` 43 in Firefox | The drag leaves the page scrolled, and the sticky title row covers part of "Collapse all". Forced with a scroll of 60 px: the same violation as in CI. It is no overlap at rest, so no defect of the layout | ✅ The scan starts from the top of the page |
   | `loading` 136 | The machine's own slowness uses up the 300 ms | ✅ The test drives the page's clock: nothing at 299 ms. It fails when the delay is set to 200 ms |
   | `quotas` 46 | As 2.2 suspected: in CI's trace the add is sent while the removal still runs. Commit `236368aa` of 2026-12-21 (one queue per list) already fixed it; it passes with saves 1.5 s late | ➖ No change |
   | `items` 460/464, `loading` 112 | Not known | ➖ Not reproduced; no change |

4. CI failures of 2026-12-22 that 2.2 does not list, run 20 times under load with the others:

   | Test | What is known | Outcome |
   |---|---|---|
   | `frame` 101 in Firefox | The click on "Create list" sent no request. It may have been lost in the fade, which task 5 removed from the tests; not proven, 60 runs with the fade on did not lose it | ➖ Not reproduced; no change |
   | `loading` 174 (now 180) on `pixel` | The empty Lists showed for a moment after a login. The failed run's commit is older than `382d5530`, which opens the import straight after a login | ➖ Not reproduced; no change |
   | `templates` 15 on `pixel` | axe `color-contrast`, on the retry too, on a feature branch | ➖ Not reproduced; no change |

5. Task 6, the review's findings, all ⚪ Minor:
   - Two lines of the header comments were not wrapped, and the comments did not say that the dialog also closes when the read fails or waits for the connection. ✅ Fixed.
   - "Back during a pending Apply leaves the Lists page" (from reading the code, not reproduced). ✖️ Rejected: the shell blocks every navigation while a change is being saved (`useBlocker` in `app-shell.tsx`), and the Apply now counts as one until the lists are read again.
   - Checked and no problem: when the connection drops after the Apply, the dialog closes at once. With a server that does not answer it stays locked for about 20 s at most (10 s for the save, 10 s for the read).
6. Task 7, the review's findings, all ⚪ Minor:
   - **Problem:** when the unit and the category are both deleted, the unit is refused first. A user who then saves without a unit sees the form close, their edit undone, and only a toast about it. ✖️ Left as it is: 1.4 point 3 says a save without a unit closes the form at once, and both must be deleted while the form is open. Review Focus 3 holds when another unit is picked.
   - With the category refused first, its message stayed beside the unit's, against "one message" of Review Focus 3. ✅ Fixed, with an assertion that failed before.
   - The error table in `architecture.md` lacked the two codes. ✅ Added.
   - The templates' test did not check the codes for a unit or category that is not the caller's. ✅ It now checks them for an unknown ID; another user's row breaks the same key, which the items' test covers.
7. Task 8, the review's findings, both ⚪ Minor:
   - A comment in `web/routes.ts` still said that a missing file never gets the page. ✅ Fixed.
   - Other spellings of `/api` and `/assets/` (encoded, `//`, upper case) with a dot at the end now get the page when a browser asks for HTML. ✖️ Left as it is: without a dot they got it before too, and [ADR 0023](../../decisions/0023-production-build-and-serving-details.md) accepts rules on the raw address.
   - Checked and no problem: no `Vary: Accept` is needed, since nothing in front of the app caches.
8. Task 9, Lighthouse 13.5.0, its mobile profile, `/` of the production-like environment on 2026-12-23. LCP is Largest Contentful Paint, when the largest element shows; FCP is First Contentful Paint, when the first content does. Both in ms:

   | Run | LCP before | LCP with the preload | FCP before | FCP with the preload |
   |---|---|---|---|---|
   | 1 | 2929 | 2979 | 2443 | 2610 |
   | 2 | 3010 | 2877 | 2554 | 2554 |
   | 3 | 3009 | 2886 | 2554 | 2555 |
   | **Median** | **3009** | **2886** | **2554** | **2555** |

   **Problem that stays:** LCP is above the 2.5 s of [NFR-3.3](../../requirements/NFR-non-functional-requirements.md#nfr-3), and so is FCP, so loading the picture earlier cannot be enough. ⏳ [#387](https://github.com/luiki-dev/szop/issues/387) stays open; it needs a smaller first bundle, which 1.2 puts out of scope.

9. Task 10, the mask: `[role="status"]` is out of `masks`, and no narrower mask replaces it. It hid the count line of the catalog ("21 categories · …", "2 selected"), which never changes by itself; the menu's Server line has no such role any more. Two local runs without it, on `desktop-chromium` and `pixel`: 65 passed, 1 skipped, the second compared with the first's pictures. Against the committed pictures four differ: `list-catalog-browser` and `catalog-product-form`, on both.
10. Task 10, the list of potential troublemakers:
    - `items` 460/464 is not on it, against point 3: the comment in [#515](https://github.com/luiki-dev/szop/issues/515) says it is the list items journey in Firefox at the 30 s limit, the cause found for 581. ✅ Covered by `timeout: 60_000`.
    - `add-bar` ITM-3.1 "an offer made while the form of another is open" failed once in CI on 2026-12-22, on a dependency update's branch: the focus did not reach Name within the wait's 1 s. ✅ Covered by the longer wait of task 2: 20 of 20 runs pass under load.
    - `catalog-page`, the focus after Cancel and Save, is on it: 20 of 20 pass under load, but it once failed without load too, so the limit may not be the whole cause.
11. Task 11, the first count, 2026-12-23 on `2ed31613`, 01:53 to 02:40: 3 idle and 5 loaded unit runs (2693 of 2693 each) and 3 E2E runs (399 passed, 60 skipped each) were green. The repeats of the repaired tests were not: 1 of 20 unit runs failed "follows a link to the design system" in `shell.test.tsx`. **Problem:** the page's heading was on the screen while the tab still had the last page's title ([APP-2.1](../../requirements/APP-app-wide-behavior.md#app-2)), because the title was set in an effect that runs a moment after the page is drawn. A user would hardly see it; a test that reads the title at once does. ✅ Fixed where the title is set: a layout effect, which runs together with the page, in the shell, the list, the catalog browser and the template. A new test catches the moment itself and failed every time before the fix. The count starts again.
12. Task 11, the second count, 2026-12-23 on `7becc04e`, no retries, "under load" meaning beside 16 busy processes. ✅ All green:

    | Run | Start | Time | Result |
    |---|---|---|---|
    | `pnpm test`, idle, 1 to 3 | 02:42, 02:43, 02:44 | 56 s each | 2694 of 2694 each |
    | `pnpm test`, under load, 1 to 5 | 02:45, 02:47, 02:48, 02:50, 02:51 | 92 to 94 s | 2694 of 2694 each |
    | `pnpm test:e2e`, 1 to 3 | 02:53, 02:59, 03:04 | 337 to 347 s | 399 passed, 60 skipped each |
    | The files of the repaired unit tests, 20 times | 03:10 | 7 min | 284 of 284 each |
    | The repaired E2E tests, 20 times in each project | 03:17 | 11 min | 360 of 360 |

    The skipped E2E tests include the screenshots, which run only in CI (task 12).
13. The whole-branch review of `/finish-phase` (Opus 5.5), 2026-12-23 on `dfc7e54d`: no 🔴 Critical and no 🟠 Important finding, three ⚪ Minor:
    - **Problem:** when Edit item said at its field that the category was deleted, a red toast said at the same time "Bananas wasn't saved. Check your connection and try again.", against [APP-3.1](../../requirements/APP-app-wide-behavior.md#app-3): the two contradict each other. The deleted unit's message had the same toast before this branch. ✅ Fixed for both: a refusal the form shows brings no toast.
    - **Problem:** a save without a unit, refused for a deleted category, left that category in the picker, so the next try failed the same way. ✅ Fixed: the catalog is read again, as after a save with a unit. The toast stays, as 1.4 point 3 says.
    - Two lines of the header comments in `app.tsx` and `toasts.tsx` were longer than 80 characters. ✅ Fixed.
