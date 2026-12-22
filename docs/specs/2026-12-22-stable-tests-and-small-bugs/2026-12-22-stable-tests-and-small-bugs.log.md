# Log: stable tests and small bugs

Sections 4.1 to 4.3 of [the spec](../2026-12-22-stable-tests-and-small-bugs.md).

## 4.1 Decided alone

1. The spec's review (Sonnet 5.5) settled, before the approval: a save without a unit stays optimistic, so the category message shows only for a save with a unit; the category is emptied after its refusal; the Categories order dialog cannot be closed while it waits; `Accept` decides only for an address with a dot.
2. The review doubted `pointer-events: none` for bug #563. Tried on a small page in Playwright's Chromium and Firefox: clicks still lost in Chromium, so a CSS fade-in was proposed. The owner rejected it on a mockup: the cross-fade stays, and #563 is dropped (spec 1.4 point 5).
3. The E2E tests run with reduced motion, and the shell then starts no view transition: the lost taps the owner accepts must not make a test red.

## 4.2 Deviations

1. Task 1: no test of 20 rounds. Even 20 rounds of eight creates hit the race in one run of five, so the test would have been flaky itself. A trigger raises the same error of the database instead (`refuseNames`), and the test failed with 409 [Conflict] before the fix every time.

## 4.3 Findings
