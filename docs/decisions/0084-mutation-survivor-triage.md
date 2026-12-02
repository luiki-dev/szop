# ADR 0084 — Mutation survivor triage

- **Status:** ✅ Accepted
- **Date:** 2026-12-01
- **Extends:** [ADR 0055](0055-mutation-testing-phase-details.md), decision 4 (a survivor is first triaged against the requirements, the spec and the ADRs; fixing or simplifying the code and asking the owner join killing, accepting and an open point, see decisions 1 to 4)

## Context

[ADR 0055](0055-mutation-testing-phase-details.md), decision 4, gave a surviving mutant three ways: kill it with a better test, accept it as equivalent with a reason in the code, or record an open point. None of them asks first which behavior is right, the original code's or the mutant's. The owner asked whether survivors were checked against the requirements before a test was written for them.

They were not, as a rule:

- **The commit history shows almost only tests and accepts.** The commits that dealt with survivors are `test:` commits that killed them and commits that accepted them; next to none changed the code because the mutant's behavior was the right one.
- **A test written from the code's output pins the code's behavior, wrong or not.** When the expected value is what the code returns now, a mutant that happens to match the requirement better is killed, and the bug it pointed at stays.
- **Some survivors were already handled by changing the code, without a rule.** ADR 0055's "Settled while building" records redundant guards removed in `search.ts`, `tree.ts` and `errors.ts`: a simpler form took the equivalent mutant away instead of a disable comment.

A survivor marks a behavior no test checks. That is also where a behavior nobody decided is most likely to hide, so the survivor is the moment to look it up.

## Decisions

| # | Decision | Options considered | Outcome |
|---|---|---|---|
| 1 | When a survivor is triaged | Writing a test or a disable comment straight away, as before; triaging first | **A survivor in logic is triaged before anything is done with it: which behavior is right, the original code's or the mutant's.** A test that comes after the triage takes its expected value from a source, not from the code. The owner's choice. |
| 2 | The sources of the triage | The requirements only; the spec and the ADR only; both, in an order | **The requirements in `docs/requirements/` first (the area's acceptance criteria, the NFRs, the use cases, the assumptions and domain concepts in `functional-requirements.md`); then the phase's spec and ADR; for code no requirement covers (wiring, migrations, security headers), the ADR that set it.** The requirements are the living source of what Szop does; the spec and the ADR say how a phase built it; code with no requirement behind it still has a decision behind it. The owner's choice. |
| 3 | What the triage leads to | Kill, accept or an open point, as ADR 0055, decision 4, put it | **Six ways, chosen by the triage:** *kill it* (the source picks the original; the expected value comes from the source, never from what the code returns now); *fix the code* (the source picks the mutant: a bug, a `fix` commit with a test); *ask the owner* (no source decides, or two sources disagree); *simplify the code* (equivalent, and a simpler form removes it: a `refactor` commit); *accept it* (equivalent, and no simpler form removes it: the `disable next-line` rule of ADR 0055, decision 3); *record an open point* (the fix is larger than a small change). The owner's choice. |
| 4 | How the owner is asked | Stopping the work and asking at once; an open point per question; a section in the PR | **In the PR, in a section "Questions from mutants", each question with Claude's proposal.** The test follows the proposal until the owner answers. The answer becomes an acceptance criterion in the requirements, or a line in the phase ADR where no requirement fits; a different answer is a new commit. Stopping would halt a run that has no stops for a question the PR can carry; an open point per question would scatter small questions across issues and leave the code waiting. The owner's choice.<br>✏️ **Refined by [ADR 0085](0085-mutation-questions-in-the-conversation.md), decisions 1 to 3:** the owner is asked in the conversation, in the triage of `/finish-phase`; the PR's section is removed. |
| 5 | Where the rule lives | The docs only (A); the docs and the places that act on survivors (B); B and a `/mutation-triage` skill (C) | **B: the rule lives in [`testing.md`](../development/testing.md#mutation-testing), and the places where survivors are handled point to it:** the implementers' rules and the plan-writing rules in `docs/superpowers/plans/CLAUDE.md`, `/finish-phase`, the PR template and the definition of done. A rule in the docs alone is not read at the moment a survivor appears; the owner wants Claude to apply the rule, not only record it. A skill (C) is left for when B fails in a phase. The owner's choice, on Claude's recommendation. |

## Consequences

- `docs/development/testing.md#mutation-testing` holds the triage and the six ways; the definition of done, item 2, asks for it; the PR template gains a section "Questions from mutants", left out of a PR whose Mutants item is `➖ N/A`.
- `docs/superpowers/plans/CLAUDE.md` gains a repo-wide rule for implementers (a question no source decides goes to the ledger's `## Findings` with the source `Mutation question`, in a native run too) and a line on what a plan's mutation run task holds; `/finish-phase` carries those questions into the PR.
- The survivors dealt with before this ADR (the `// Stryker disable` comments in `apps/` and `packages/`, and the tests of the commits that killed survivors) were not triaged; their review is an open point.
