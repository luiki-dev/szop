# ADR 0092 — Narrower, sharded E2E runs in CI

- **Status:** ✅ Accepted
- **Date:** 2026-12-17
- **Refines:** [ADR 0010](0010-ci-cd.md), decision 7 (the `e2e` job has a condition of its own and runs on four runners); [ADR 0013](0013-visual-design.md), decision 2 (Firefox runs every journey on pushes to `main`, not on pull requests); [ADR 0018](0018-ci-details.md), decision 3 ("code" no longer decides whether `e2e` runs)

## Context

**Problem:** the `e2e` job sets the time of a whole CI run. It typically takes about 8 minutes and up to 12, while the next longest job, `test`, takes about 3. [ADR 0013](0013-visual-design.md), decision 2, said to revisit the browsers "if CI gets slow".

What the time goes to, from recent runs and one local run with CI's two workers:

- **The tests themselves.** Playwright's part takes 7 to 11 minutes for the same 345 tests, depending on the runner's speed; everything around it takes about one.
- **Firefox:** 42% of the test time (428 of 1,016 seconds), against 29% each for desktop Chromium and the phone.
- **The axe scans:** 29% of the test time, 342 scans.

**Problem:** the job also ran on pull requests that could not change its result, since everything but Markdown counts as code: one that changed only `sandbox/`, one with a CSV file and a token usage script, one with a single unit test file.

## Decisions

| # | Decision | Options considered | Outcome |
|---|---|---|---|
| 1 | When `e2e` runs on a pull request | Any code change, as before; a list of paths that start it; a list of paths that do not | **A list of paths that do not start it:** `*.md`, `docs/`, `infra/`, `sandbox/`, `scripts/`, `.claude/` and unit tests (`*.test.ts`, `*.test.tsx`). The job is skipped only when every changed file is on the list, so a new kind of file still runs the journeys, the safe way round of [ADR 0018](0018-ci-details.md), decision 3. Nothing on the list reaches the built app or the suite _(Claude's proposal, approved by the owner)_. |
| 2 | Firefox | On every run, as before; a few smoke journeys on pull requests; on pushes to `main` only | **On pushes to `main` only;** a pull request runs desktop Chromium and the phone. Every journey still passes in Firefox on every commit of `main`, so [NFR-1](../requirements/NFR-non-functional-requirements.md#nfr-1).1 stays checked, but after the merge. A smoke subset needs a rule about which journeys count, as ADR 0013 said _(Claude's proposal, approved by the owner)_. |
| 3 | Splitting the rest | One runner; four workers on one runner; four runners | **Four runners, each with a quarter of the tests** (Playwright's `--shard`), its own database and its own report. `fail-fast` is off, so one run shows every failure. Each runner repeats about a minute of setup, which costs nothing in a public repository. Four workers share one runner's processor with the API, PostgreSQL and the browsers, which risks flaky tests, and `failOnFlakyTests` makes those red _(Claude's proposal, approved by the owner)_. |
| 4 | The axe scans | Scan one color scheme on pull requests; leave them | **Left as they are:** the two schemes have different colors, so a contrast error in one does not show in the other, and the three decisions above should be enough _(Claude's call)_. |

## Consequences

- **A bug that only Firefox shows turns `main` red after the merge,** instead of blocking the pull request. The fix is a new pull request. `/finish-phase` runs all three projects locally before a phase's pull request opens, which catches most of them earlier.
- **A change to `scripts/` or `infra/` that breaks the journeys would show on `main` only.** None of the files there is used by the app or the suite today; one that becomes so must leave the list in `ci.yml`.
- **The pull request shows four checks, `e2e (1/4)` to `e2e (4/4)`,** and a failed one uploads its own report, `playwright-report-1` to `-4`. The ruleset is unchanged: it requires `ci-ok`, which waits for all four.
- **The number of runners is written three times in `ci.yml`:** the job's name, the matrix and the `--shard` argument change together.
