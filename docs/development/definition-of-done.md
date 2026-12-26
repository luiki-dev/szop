# Definition of done

The checklist a piece of work must meet before its PR is merged. This page is its one home: the [PR template](../../.github/pull_request_template.md) mirrors it as checkboxes, and other documents link here instead of restating it. It started as [ADR 0004](../decisions/0004-implementation-process.md), decision 7, was refined by [ADR 0007](../decisions/0007-testing-strategy.md) (decision 20), [ADR 0008](../decisions/0008-hosting.md) (decision 29) and [ADR 0010](../decisions/0010-ci-cd.md), was gathered here by [ADR 0011](../decisions/0011-design-sanity-check-follow-ups.md), decision 3, was extended by [ADR 0013](../decisions/0013-visual-design.md) (a Lighthouse run in the demo check, screenshots of UI changes), was shortened in the PR by [ADR 0054](../decisions/0054-leaner-documentation.md), decision 8 (short labels, a bare `➖ N/A`, one demo item), and had its demo item turned into checks chosen from the diff by [ADR 0064](../decisions/0064-leaner-demo-check-phase-details.md), decisions 1 to 4 and 10.

## The checklist

**Who** names who makes the item true:

- **Claude** does the work: writes the tests, code, docs and commits, and fixes what fails.
- **Claude → owner**: Claude prepares it (runs mutation testing and proposes what to do with each survivor, drafts the ADR), and the owner decides.
- **Owner**: only the owner can do it. The owner chooses which checks run, presses `demo-up` and `demo-down` and checks the demo (Claude triggers them only when asked), and applies `infra/base` with their own AWS credentials.
- **CI** runs the checks; Claude fixes what it reports.

Whoever made an item true, **the owner verifies every item when reviewing the PR**, and the merge is the approval.

| # | Item | Who | What it means | Source |
|---|---|---|---|---|
| 1 | **Tests pass, at the right layers** (`Tests`) | Claude | New behavior has tests at the lowest layer that can prove it; a phase that completes a use case adds its E2E journey; every bug fix has a regression test; every suite is green. Every acceptance criterion the PR marks ✅ has a test whose name starts with its ID, or was checked by hand. | ADR 0007, decisions 16 and 20; ADR 0051, decision 4 |
| 2 | **Surviving mutants reviewed** (`Mutants`) | Claude → owner | When the spec's part 1 asks for it (logic where a bug is costly), one narrow mutation run (`pnpm exec stryker run --mutate <files>`) was run on the files part 3 names and each surviving mutant was triaged against the requirements, the spec and the ADRs ([testing.md](testing.md#mutation-testing)), then killed by a test, fixed, simplified away, accepted with a reason in the code (`// Stryker disable next-line <Mutator>: <reason>`), recorded as an open point, or, when the answer changes what the user sees, asked to the owner during `/finish-phase`, with the answer written down; the PR states the score and what was done. | ADR 0007, decision 19; ADR 0055, decision 3; ADR 0084; ADR 0085 |
| 4 | **Checks** (`Checks`) | Claude → owner | The checks the owner chose from `/demo-check`'s proposal passed on the PR's final head: local ones in the production-like environment, a demo on AWS when the diff changes what only AWS can show, and the ones deferred listed on the deferred-checks issue. `➖ N/A` when nothing was proposed or the owner chose none. Follow [the checks](#the-checks). The PR records nothing else, except the line "Checked by hand:" with the linked IDs of the criteria checked locally or on the demo, which Claude fills from the spec, and "Deferred:" with the link to the deferred-checks issue when the PR deferred a check. The checks must cover the final head: see [when a check must be repeated](#when-a-check-must-be-repeated). | ADR 0008, decision 29; ADR 0010, decision 2; ADR 0013, decision 4; ADR 0064, decisions 1 to 4 and 10 |
| 5 | **`infra/base` changes applied from the branch** (`infra/base applied`) | Owner | If the phase changes `infra/base`, the owner applied it from the branch before the demo, since the demo depends on it. After the merge, or if the PR is closed without merging, the owner applies it again from `main`, so AWS matches `main`. | ADR 0010, decision 14; ADR 0011, decision 9 |
| 6 | **Living docs updated** (`Living docs`) | Claude | Architecture, stack overview and glossary; the threat model when an actor or entry point was added; the visual design doc when the design system changed; the functional requirements when behavior changed: the statuses of the acceptance criteria the phase finalized, started or delivered, each requirement's line and the index's status table, which match, and a criterion marked "to check by hand" turned ✅ once it is listed under the PR's ticked `Checks` item; the roadmap's stage tables, which mirror the status on GitHub (the source). | ADR 0004, decision 7; ADR 0012, decision 2; ADR 0013, decision 22; ADR 0027, decisions 3 and 4; ADR 0051, decisions 2 and 15 |
| 7 | **Guides updated** (`Guides`) | Claude | Every guide the change affects: `setup.md` and the tool pages, `testing.md`, the runbook, `ci-cd.md`, `git-workflow.md`, `github-settings.md`, and this page. | ADR 0005, decision 15; ADR 0007, decision 22; ADR 0008, decision 31; ADR 0009, decisions 15 and 17; ADR 0010, decision 22 |
| 8 | **Significant decisions have ADRs** (`ADRs`) | Claude → owner | A decision about architecture, technology, tooling or process is recorded in a new ADR, with the options considered. | ADR 0004, decision 7 |
| 9 | **Open points handled** (`Open points`) | Claude | Open points closed, re-assigned or added on GitHub (`open-point` issues); every finding of the whole-branch review is fixed, filed as an open point or bug, or dropped by Claude, and listed with what was done in the spec's part 4. | ADR 0011, decision 1; ADR 0027, decision 2; ADR 0087, decision 4 |
| 10 | **Commits follow the convention** (`Conventional Commits`) | Claude | Commit messages and the PR title follow Conventional Commits; in a phase, commits follow the spec's tasks. | ADR 0009, decisions 3 and 9 |
| 11 | **UI changes shown** (`Screenshots`) | Claude | A PR that changes what users see includes screenshots of it: phone in light and dark mode, desktop in light mode. The PR also committed the approved mockups of every UI or UX decision it built, next to its spec, except those the owner declined. | ADR 0013, decision 21; ADR 0068, decision 1; ADR 0069, decision 1 |
| 12 | **Texts in every language** (`Translations`) | Claude | Every new or changed text a user sees goes through [Lingui](tools/lingui.md) and has its Polish and Ukrainian translation; the spec's summary lists the new Polish ones. The screens the PR changes were looked at in Polish, on a phone's width too. | [`AGENTS.md`](../../AGENTS.md#every-ui-change-three-languages-and-the-keyboard) |
| 13 | **Usable by the keyboard** (`Keyboard`) | Claude | Every control the PR adds is reached with the arrows and used with Enter, Space, Esc or a shortcut, without Tab ([the rules](../architecture/visual-design.md#the-keyboard)); a new screen or window has its row in the sweeps. | [`AGENTS.md`](../../AGENTS.md#every-ui-change-three-languages-and-the-keyboard) |

Item 3, "CI is green", was removed: the ruleset for `main` requires `ci-ok` and the PR title check, so a PR with a red check cannot be merged and the box said nothing more. The other numbers stay, since ADRs and guides refer to them.

## Items that don't apply

An item that doesn't apply replaces its checkbox with **➖ N/A**, without a reason, as in `- ➖ N/A Mutants`. ➖ is an outcome of its own: a tick means the item was done.

## The checks

The list for item 4. `/demo-check` reads the PR's diff against `main` and proposes each check with its bucket and the reason; the owner chooses which run, and a check the owner declines is dropped, not deferred. The buckets, with examples, are in [PH-44's design](../superpowers/specs/2026-11-03-PH-44-leaner-demo-check-design.md#the-three-buckets):

- **AWS**, when the diff changes what only AWS can show: Terraform under `infra/` (beyond a provider lock bump), the demo workflows, a task definition's environment or secrets, or a behavior the spec says needs AWS. Claude never presses `demo-up` or `demo-down`:
  1. Run `demo-up` on the branch. The deployed commit is the PR's final head.
  2. `/api/health` answers `ok` with that commit.
  3. `http://` redirects to `https://` ([NFR-4](../requirements/NFR-non-functional-requirements.md#nfr-4)).
  4. The console shows no CSP errors and no other messages.
  5. What the PR changed, and the spec's behaviors marked as needing AWS.
  6. Run `demo-down`.
- **Local**, when the diff changes what the production-like environment can show: security headers, auth, the database and its TLS, the configuration, the Dockerfile, a major update of a runtime dependency, the UI. Claude runs `pnpm check:prodlike --keep`; the owner checks the spec's behaviors at `https://localhost:8443`; for a PR that changes the UI, Lighthouse runs there on a phone profile, on `/`: LCP ≤ 2.5 s and CLS ≤ 0.1, with TBT standing in for INP in the lab ([NFR-3](../requirements/NFR-non-functional-requirements.md#nfr-3)). When the diff changes what a phone's keyboard or touch gestures do, the owner also checks those behaviors in Firefox for Android, which Playwright cannot emulate, on a phone reaching the environment over USB ([the steps](testing.md#checking-on-a-phone-over-usb)) ([ADR 0073](../decisions/0073-list-items-polish-phase-details.md), decision 2). `pnpm check:prodlike --down` removes the environment.
- **Deferred**, when the diff could affect AWS without changing it directly, such as an AWS provider bump in `infra/*/.terraform.lock.hcl`: a line on the deferred-checks issue ([#377](https://github.com/luiki-dev/szop/issues/377)). The next AWS demo runs every open line; if none was needed by the fourth phase PR after the oldest open line, that PR runs one to clear the list.

Tick `Checks` in the PR when every chosen check passed. The PR does not record the runs, the commit or the scores.

## Which PRs need which items

Item 4 applies to every PR by its diff, a phase or not: a PR whose diff calls for no check marks it `➖ N/A`.

- **A phase PR** meets every item, or marks it `➖ N/A`.
- **Any other PR** (a foundation ADR, a documentation fix, a Dependabot update, the release PR) meets items 1, 4 and 10, and items 6–9 and 11–13 when it changes what they cover.

## When a check must be repeated

A check that passed counts for the PR's final head unless **a later commit changed what that check covers** ([ADR 0064](../decisions/0064-leaner-demo-check-phase-details.md), decision 4).

- A fix in a React component after the local check of a CSP change does not repeat the CSP check; it repeats Lighthouse if Lighthouse was chosen.
- A later change to `infra/demo` or `infra/base` after the demo repeats the demo; `demo-up` on the branch redeploys if the demo is still up, and the owner checks that the `demo-up` run is the one for the final head.
- *Update branch* bringing in a change from `main` repeats the checks whose area it touches; one bringing in only documentation repeats none.
- A local check is re-run on the owner's decision.
