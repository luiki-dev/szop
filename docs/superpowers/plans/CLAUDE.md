# Executing a plan

Rules for any session that executes a plan in this folder, whichever method the owner chose at the plan's handoff (subagent-driven or native), and the one home of the repo-wide rules a plan's implementers follow ([ADR 0054](../../decisions/0054-leaner-documentation.md), decision 11). The owner reviews each task as it lands, often remotely, where only pushed changes are visible.

**Dispatching an implementer:** the session that dispatches one tells it, in its prompt, to read this file before its task. An implementer sees only its task's text, not the plan, so it would not come across this file on its own.

## After each task

- **After each task:** commit it and `git push` the phase branch. Then follow the rhythm the plan's Global Constraints state ([ADR 0072](../../decisions/0072-phase-approach-per-phase.md), decision 2): at a stop, summarize the task for the owner and start the next only when the owner says so; with no stop, go on. A plan that states no rhythm stops after each task.
- **At 150k:** when the context passes 150k at the end of a task, stop in any rhythm and remind the owner to run `/compact` or `/session-handoff` ([ADR 0072](../../decisions/0072-phase-approach-per-phase.md), decision 3).
- **Tick the task's step boxes** (`- [ ]` → `- [x]`) in the plan, in the task's own commit, so the pushed plan shows progress.
- **Never merge.** The PR opens after the last task, or when the owner asks.

## Repo-wide rules

- **Git:** never commit to `main`; a phase is one branch named `type/ph-NN-short-description`; never merge a PR; never trigger `demo-up` or `demo-down`; don't work around the deny rules in `.claude/settings.json` or the push hook ([ADR 0009](../../decisions/0009-git-workflow.md); [ADR 0012](../../decisions/0012-security-baseline.md), decision 19; [ADR 0015](../../decisions/0015-git-push-guard-hook.md)).
- **Commits:** Conventional Commits with a scope from `commitlint.config.js`, a header of at most 100 characters, ending with `Co-Authored-By: <the model that wrote the commit> <noreply@anthropic.com>` and the executing session's `Claude-Session:` line.
- **Queries:** Drizzle's query builder, not raw SQL, for Szop's tables; the exceptions are in [Drizzle](../../development/tools/drizzle.md#queries-the-builder-not-raw-sql) ([ADR 0083](../../decisions/0083-guest-data-on-login-phase-details.md), "Settled while building", decision 4).
- **Docs style:** the "Writing style for docs and explanations" section of the root [`CLAUDE.md`](../../../CLAUDE.md); no jokes in docs, commits or PRs.
- **Review findings:** every finding a task review or an implementer reports and the task does not fix goes, in that task's turn, into the `## Findings` table of the ledger (`.superpowers/sdd/<plan>/progress.md`), with the columns `# | Severity | Source | Where | Finding`, IDs `F1`, `F2`, … (an example row: `F1 | Minor | Task 1 review | docs/development/tools/drizzle.md | Still says Szop has no tables yet`). The coordinating session writes the table; implementers do not edit the ledger. A finding fixed later is marked fixed with the commit, not deleted. The ledger's log keeps its own lines but does not list deferred findings. The triage after the whole-branch review is `/finish-phase`'s ([ADR 0059](../../decisions/0059-session-skills.md), decisions 6 and 7; [ADR 0054](../../decisions/0054-leaner-documentation.md), decision 2).
- **Mutation survivors:** triage each one as [`testing.md`](../../development/testing.md#mutation-testing) says before writing a test or a disable comment; a test's expected value comes from the requirement, the spec or the ADR, never from what the code returns now ([ADR 0084](../../decisions/0084-mutation-survivor-triage.md)). When no source decides it, don't pick silently and don't stop: write the test to Claude's proposal and report the question with it. The coordinating session writes the question into the ledger's `## Findings` with the source `Mutation question` (in a native run too; its Severity is `➖`, and its Finding holds the line, the two behaviors, Claude's proposal and the test's name), and `/finish-phase` asks the owner from the row alone ([ADR 0085](../../decisions/0085-mutation-questions-in-the-conversation.md)).
- **Finishing:** when the last task is done, finish the branch with `/finish-phase`, never `superpowers:finishing-a-development-branch`, even when the execution skill names it ([ADR 0059](../../decisions/0059-session-skills.md), decision 8).
- **Settled while building:** a decision taken during a task goes into the phase ADR's "Settled while building", in that task's commit.

## What a plan holds

- **"Order of work"** at the top: the tasks in order, each linking its section.
- **Global Constraints** with only this phase's constraints, the execution's rhythm chosen in the brainstorm among them; the repo-wide rules above are not repeated.
- **The criteria and the docs to update** are linked from the spec, not listed again.
- **A line telling implementers to read this file** before their task.
- **The mutation run task** points its survivors' step at the triage in [`testing.md`](../../development/testing.md#mutation-testing) instead of "kill or accept", and lists the requirement areas and ADRs its files fall under.
