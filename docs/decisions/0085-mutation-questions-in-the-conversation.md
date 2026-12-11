# ADR 0085 — Questions from mutants are asked in the conversation

- **Status:** ✅ Accepted
- **Date:** 2026-12-02
- **Refines:** [ADR 0084](0084-mutation-survivor-triage.md), decision 4 (the owner is asked in the conversation during `/finish-phase`, not in the PR, see decisions 1 to 3)
- **Extends:** [ADR 0059](0059-session-skills.md), decision 7 (the triage message also holds the questions from mutants, and a second, short one may follow, see decisions 1 and 2)

## Context

[ADR 0084](0084-mutation-survivor-triage.md), decision 4, put the questions no source decides in a section of the PR, so that a run without stops is not halted. PH-19 was the first phase to use it. The owner asked why the question was in the PR and not in the conversation, as a part of `/finish-phase`.

The reason holds for the execution, not for the finishing: `/finish-phase` already stops for the owner's triage of the findings, so a question asked there costs almost nothing. In the PR the answer comes after CI and the hand checks, and a different answer means a new commit and repeating some of them; even a plain yes needs a commit, since the answer goes into the requirements or the phase ADR; and the question is easy to miss.

## Decisions

| # | Decision | Options considered | Outcome |
|---|---|---|---|
| 1 | Where the owner is asked | The PR's section, as ADR 0084, decision 4, put it; stopping the execution at each question; the triage message of `/finish-phase` | **In the conversation, in the triage message of `/finish-phase`, as a group of their own.** During the execution nothing changes: the test follows Claude's proposal, the question goes into the ledger and the work goes on. The owner's choice, on Claude's recommendation.<br>✏️ **Refined by [ADR 0087](0087-autonomous-phases.md), decision 4:** Claude answers a mutant's question from the requirements; only one that changes what the user sees is asked, in `/finish-phase`'s one message. |
| 2 | Questions of a mutation run that ends after the triage | Leaving them for the PR; a second message | **One more short message, only when there are questions, before the checks on the final head are repeated and the PR opens.** In PH-19 the mutation run came after the fix round. The owner's choice, on Claude's recommendation.<br>✏️ **Refined by [ADR 0087](0087-autonomous-phases.md), decision 4:** the same rule for a run that ends after the findings are handled. |
| 3 | Where the answer goes | The PR; the requirements or the phase ADR | **Into an acceptance criterion, or a line in the phase ADR where no requirement fits, before the PR opens; a different answer also changes the test and the code.** This part of ADR 0084, decision 4, stays. The PR template's section "Questions from mutants" is removed: nothing is left to ask there. The owner's choice, on Claude's recommendation. |

## Consequences

- `/finish-phase` asks the questions in steps 4 and 5 and no longer fills a PR section.
- `docs/development/testing.md`, the definition of done (item 2), `docs/development/git-workflow.md`, the glossary, the PR template and `docs/superpowers/plans/CLAUDE.md` follow.
- The change is made on PH-19's branch, at the owner's request, and lands in its PR.
