# Mutation survivor triage Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A surviving mutant is first triaged against the requirements, the spec and the ADRs, so mutation testing finds behavior nobody decided, and the rule reaches every place where survivors are handled.

**Architecture:** Markdown only: ADR 0084 records the decisions and notes them on ADR 0055, decision 4; the rule lives in `docs/development/testing.md#mutation-testing`, and the places that act on it point there: the implementers' rules and the plan-writing rules in `docs/superpowers/plans/CLAUDE.md`, `/finish-phase`, the PR template and the definition of done.

**Tech Stack:** Markdown; Claude Code project skills; `gh`.

**Spec:** none: a change made outside a phase, designed in the brainstorm of 2026-12-01; [ADR 0084](../../decisions/0084-mutation-survivor-triage.md), written in Task 1, holds its decisions.

**Before your task:** read [`docs/superpowers/plans/CLAUDE.md`](CLAUDE.md). It holds the repo-wide rules every task follows (git, commits and trailers, docs style, after each task).

## Order of work

1. [Task 1: ADR 0084 and its issue](#task-1-adr-0084-and-its-issue)
2. [Task 2: The rule, the definition of done and the PR template](#task-2-the-rule-the-definition-of-done-and-the-pr-template)
3. [Task 3: The implementers, the plans and /finish-phase](#task-3-the-implementers-the-plans-and-finish-phase)
4. [Task 4: The open point for the review of past survivors](#task-4-the-open-point-for-the-review-of-past-survivors)

## Global Constraints

- **Branch:** `docs/adr-0084-mutation-survivor-triage`, in the worktree `/home/agent/workspace/szop-mutation-triage`, made outside a phase. Its `adr` issue is created in Task 1; the PR closes it and is labelled `skip-changelog`.
- **Rhythm:** no stops between tasks; the owner reviews at the PR.
- **Commit scopes:** `adr` (`docs/decisions/`), `claude` (`.claude/`, `docs/superpowers/plans/CLAUDE.md`), `plan`; the guides and the PR template take no scope (`docs: …`).
- **The decisions (owner's choices in the brainstorm, 2026-12-01):**
  1. A survivor in logic is triaged before anything is done with it: which behavior is right, the original code's or the mutant's.
  2. The sources, in this order: the requirements in `docs/requirements/` (the area's acceptance criteria, the NFRs, the use cases, the assumptions and domain concepts in `functional-requirements.md`); then the phase's spec and ADR; for code no requirement covers (wiring, migrations, security headers), the ADR that set it.
  3. Six ways, chosen by the triage: *kill it* (the source picks the original; the expected value comes from the source, never from what the code returns now), *fix the code* (the source picks the mutant: a bug, a `fix` commit with a test), *ask the owner* (no source decides, or two sources disagree), *simplify the code* (equivalent, and a simpler form removes it: a `refactor` commit), *accept it* (equivalent, and no simpler form removes it: the existing `disable next-line` rule), *record an open point* (the fix is larger than a small change).
  4. *Ask the owner* goes in the PR, in a section "Questions from mutants", each with Claude's proposal; the test follows the proposal until the owner answers; the answer becomes an acceptance criterion in the requirements, or a line in the phase ADR where no requirement fits; a different answer is a new commit. Options considered: stop and ask at once; an open point per question.
  5. The rule reaches the places where survivors are handled, not only the docs (option B). Options considered: the docs only (A); B plus a `/mutation-triage` skill (C), left for when B fails in a phase.
- **The review of past survivors is not done here:** Task 4 records it as an open point.

## Review Focus

1. **A survivor in code no requirement covers** (a security header, a migration check). Expected: the rule sends it to the ADR that set it, not straight to the owner. Task 2, Step 1 text.
2. **An implementer that cannot reach the owner mid-task.** Expected: it reports the question with a proposal and goes on; it never picks silently and never stops the run. Task 3, Step 1 text.
3. **A native execution, with no subagents.** Expected: the questions still land in the ledger's `## Findings`, so a new finishing session finds them. Task 3, Step 1 text.
4. **A PR without mutation testing** (docs, an ADR). Expected: the template's section is left out, as the Token usage section is outside a phase. Task 2, Step 3 text.
5. **An old plan's "kill or accept" step copied into a new plan.** Expected: "What a plan holds" names the triage, so the plan writer does not copy it. Task 3, Step 2 text.

---

### Task 1: ADR 0084 and its issue

**Files:**
- Create: `docs/decisions/0084-mutation-survivor-triage.md`
- Modify: `docs/decisions/0055-mutation-testing-phase-details.md` (decision 4's Outcome cell)

- [x] **Step 1: Check the number** with the command in `/new-adr`. Expected: `0084`. Another number means renaming the branch, this plan and every link to the ADR.
- [x] **Step 2: Write ADR 0084** in the shape `/new-adr` gives, with the header `Extends: [ADR 0055](0055-mutation-testing-phase-details.md), decision 4`. Context: the question that started it (survivors were killed or accepted without asking which behavior is right; the commit history shows almost only `test:` and accept commits; a test written from the code's output pins the code's behavior, wrong or not; ADR 0055's "Settled while building" shows redundant guards already removed without a rule). Decisions: the five of the Global Constraints, one row each, each _(the owner's choice)_. Consequences: the files Tasks 2 and 3 change; the review of past survivors as an open point.
- [x] **Step 3: Note it on ADR 0055**, decision 4's Outcome cell: `<br>➕ **Extended by [ADR 0084](0084-mutation-survivor-triage.md), decisions 1 to 4:** a survivor is first triaged against the requirements, the spec and the ADRs; fixing or simplifying the code and asking the owner join killing, accepting and an open point.`
- [x] **Step 4: Create the `adr` issue** as `/new-adr`, Tracking, says: title `ADR 0084 Mutation survivor triage`; the body links the ADR on `main` and says it lands in this branch's PR; add it to the project.
- [x] **Step 5: Commit** `docs(adr): add ADR 0084 on triaging surviving mutants`, then push with `git push -u origin docs/adr-0084-mutation-survivor-triage`.

### Task 2: The rule, the definition of done and the PR template

**Files:**
- Modify: `docs/development/testing.md` (the bullet "A survivor is dealt with in one of three ways" in `## Mutation testing`, and the section's opening paragraph if it says "three"), `docs/development/definition-of-done.md` (item 2), `.github/pull_request_template.md`

- [x] **Step 1: Rewrite the survivor bullet** of `testing.md` as decisions 1 to 4 of the Global Constraints: a lead-in for the triage and the sources in their order, then the six ways as sub-bullets in the order of decision 3. Keep the existing *Accept it* text and its Tailwind sub-bullet word for word. *Kill it* adds: the `describe` names the criterion's ID when one covers the behavior. *Ask the owner* names the PR section "Questions from mutants" and what each entry holds: the line, the two behaviors, the proposal, the test that follows it. Link ADR 0084 from the bullet.
- [x] **Step 2: Update DoD item 2:** the meaning says each survivor was triaged (testing.md#mutation-testing) and killed, fixed, simplified away, accepted with a reason in the code, recorded as an open point or asked in the PR's "Questions from mutants"; the PR states the score and what was done. The source column adds `ADR 0084`.
- [x] **Step 3: Add the PR template's section** `## Questions from mutants` after `## Definition of done`, with a comment: each survivor no source decides, as `testing.md#mutation-testing` says; "none" when there are none; a PR whose Mutants item is `➖ N/A` leaves the section out.
- [x] **Step 4: Run** `pnpm check`. Expected: PASS.
- [x] **Step 5: Commit** `docs: triage surviving mutants against the requirements before acting`, then push.

### Task 3: The implementers, the plans and /finish-phase

**Files:**
- Modify: `docs/superpowers/plans/CLAUDE.md`, `.claude/skills/finish-phase/SKILL.md`

- [x] **Step 1: Add a repo-wide rule** to `plans/CLAUDE.md`, after "Review findings": **Mutation survivors:** triage each one as [`testing.md`](../../development/testing.md#mutation-testing) says before writing a test or a disable comment; a test's expected value comes from the requirement, the spec or the ADR, never from what the code returns now. When no source decides it, don't pick silently and don't stop: write the test to Claude's proposal and report the question with it; the coordinating session writes it into the ledger's `## Findings` with the source `Mutation question` (in a native run too), and `/finish-phase` puts it in the PR.
- [x] **Step 2: Add to "What a plan holds"** in `plans/CLAUDE.md`: **The mutation run task** points its survivors' step at the triage in `testing.md#mutation-testing` instead of "kill or accept", and lists the requirement areas and ADRs its files fall under.
- [x] **Step 3: Update `/finish-phase`:** step 3 keeps rows of the source `Mutation question` out of the merged list; step 8 fills the PR's "Questions from mutants" from them (or leaves the section out when Mutants is `➖ N/A`).
- [x] **Step 4: Run** `pnpm check`. Expected: PASS.
- [x] **Step 5: Commit** `docs(claude): make implementers and /finish-phase triage surviving mutants`, then push.

### Task 4: The open point for the review of past survivors

**Files:** none in the repository.

- [x] **Step 1: Run `/phase-tracking`** for a new open point: title `Review past mutation survivors against the requirements`; the body names the two parts and links ADR 0084: (1) the `// Stryker disable` comments in `apps/` and `packages/` (168 at the time of writing): equivalent, removable by a simpler form, or hiding an undecided behavior; (2) the tests added by the commits that killed survivors (`git log -i -E --grep="kill|surviv|mutant"`, 41 commits at the time of writing): an expected value taken from a source, or pinned to the code's output.
- [x] **Step 2: Tick this plan's boxes**, commit `docs(plan): tick the mutation triage plan`, then push.

After Task 4: `/finish-phase`.
