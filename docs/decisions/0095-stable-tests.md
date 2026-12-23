# ADR 0095 — Stable tests, and what a red run means

- **Status:** ✅ Accepted
- **Date:** 2026-12-23
- **Refines:** [ADR 0007](0007-testing-strategy.md), decision 16 (what is done with a flaky test, see decisions 1 to 4); [ADR 0023](0023-production-build-and-serving-details.md), decision 6 (an address with a dot, see decision 6)

## Context

**Problem:** a red run often meant a busy machine and not a fault in the code. The owner waited for CI and then for its repeat, and Claude chased failures that were not there. On 16 cores with 16 busy processes beside them, 11 unit tests failed in one run that passed when the machine was idle. **Problem:** some of the flaky tests were right: they had caught real races in the app, which a longer limit would have hidden.

The bundle was built from the spec [`2026-12-22-stable-tests-and-small-bugs.md`](../specs/2026-12-22-stable-tests-and-small-bugs.md), whose part 1 the owner approved on 2026-12-22. Its log holds every measurement and the cause of each failure.

## Decisions

| # | Decision | Options considered | Outcome |
|---|---|---|---|
| 1 | What to change | Longer limits only; the tests only; more retries in CI; both the limits and the tests. | **Both: the limits, and every test or piece of code with a race of its own.** Longer limits alone hide a real race, and repaired tests alone still fail on a busy machine. A retry turns a real, rare fault green. The owner chose it in the brainstorm. |
| 2 | The limits | Fewer parallel workers for Vitest; longer waits. | **Testing Library waits 5 s (1 s before); a unit or API test has 20 s (5 s) and an API hook 30 s (10 s); an E2E test has 60 s (30 s) and Playwright runs 4 workers locally (8).** A longer wait costs time only in a test that fails. Vitest's workers did not have to change. Claude, from the measurements. |
| 3 | What "stable" means | "Looks fine for a while"; a number. | **3 full unit runs on an idle machine, 5 under load (one busy process per core) and 3 full E2E (end-to-end) runs, all green, without retries, and each repaired test 20 times.** A red run is examined and fixed, and the count starts again. It did once, and the cause was a defect of the app. The owner approved the number with part 1. |
| 4 | A failure nobody can reproduce | Deleting the test; guessing at a fix; a list. | **It goes on the list of [potential troublemakers](../development/testing.md#potential-troublemakers) and the test does not change.** When it fails again, the owner and Claude decide: rewrite or delete. The owner chose it in the brainstorm. |
| 5 | The fade between screens | The new screen fades in while the old one goes at once, which loses no tap; the cross-fade as it is. | **The cross-fade stays**, though a tap made during its 200 ms is lost, and sometimes a key ([#563](https://github.com/luiki-dev/szop/issues/563), ✖️ dropped). The owner chose it by its look, on a working mockup. The E2E tests run with reduced motion, and the shell then starts no view transition at all, so the accepted loss cannot turn a test red. A test of the fade itself turns motion on. |
| 6 | An address with a dot in its last segment | By the path only, as before; by the `Accept` header for every address; by the header for these addresses only. | **A GET or HEAD outside `/api` and `/assets/` gets the app when its `Accept` names `text/html`, else the JSON 404 [Not found].** A person who types `/v1.2` sees "Nothing here" and not raw JSON. A missing file under `/assets/` never comes back as a page, which was the reason for ADR 0023's rule by path. The header decides only where the path cannot. Approved with part 1. |
| 7 | The same create sent twice at once | Locking the workspace first, as units and categories do; looking the ID up after the refusal. | **On a taken name the route looks the ID up in the caller's own workspace:** found means 200 [OK] with the stored row, else 409 [Conflict]. It covers products and templates, and costs nothing when no name is taken. The test forces the conflict with a database trigger, since even 20 rounds of parallel creates did not hit the race every time. Claude, in the spec. |
| 8 | A refused item update | One 404 for everything; a code per cause. | **`unit_not_found` and `category_not_found` beside `not_found`.** Another user's unit or category gets the same code as a missing one, so nothing of theirs shows. Edit item says the reason at the field and stays open, without a toast about the connection. Claude, in the spec; the toast after the review. |
| 9 | The first screen's picture | Preloading it from `index.html`; leaving it. | **No preload.** The median of LCP (Largest Contentful Paint) fell from 3009 to 2886 ms, still over the 2.5 s of [NFR-3.3](../requirements/NFR-non-functional-requirements.md#nfr-3), while every other screen would download the picture for nothing. [#387](https://github.com/luiki-dev/szop/issues/387) stays open: it needs a smaller first bundle. Claude, from the measurement. |

## Consequences

- **A test that truly fails reports later,** by seconds: a wait that never succeeds now takes 5 s.
- **The full E2E suite is slower on a developer's machine:** 407 s with 4 workers against 334 s with 8, in one run each.
- **A red run is examined, never just repeated.** The list of troublemakers is read first.
- **CI was not measured.** The proof was run on one developer's machine; a CI runner is slower and may still show a failure of its own.
