# Specs

Rules for writing a spec in this folder and for building from it ([ADR 0087](../decisions/0087-autonomous-phases.md)). A spec is one file per implementation: a roadmap phase, a bundle of phases, open points and bugs, or a change outside the roadmap. `/start-phase` writes it, the build follows its part 3, `/finish-phase` closes it.

**Dispatching an implementer:** the session that dispatches one tells it, in its prompt, to read this file before its task. An implementer sees only its task's text.

## Contents

- [The file](#the-file)
- [The four parts](#the-four-parts)
- [Before the approval](#before-the-approval)
- [The build](#the-build)
- [Stops](#stops)
- [Limits](#limits)
- [Repo-wide rules](#repo-wide-rules)

## The file

- **Name:** `docs/specs/<date>-<PH-ID or topic>-<short-title>.md`, the date the brainstorm started (`2026-12-14-PH-21-list-sharing.md`). A bundle uses its first phase's ID.
- **Mockups:** HTML files in `docs/specs/<spec-name>/mockups/`, each published as a private artifact titled `Szop - <spec-name> - <element>` and linked from the spec beside the file. The publishing tools cannot place an artifact in a library folder: tell the owner to move it to `projects/szop/<spec-name>/` under Artifacts. The approved file is committed; one that changes the design system also goes to [`visual-design/`](../architecture/visual-design/).
- **Commits:** the scope `spec` for the spec's own commits; a task's commit takes the scope of what it changes.
- **Contents:** a spec over about 100 lines starts with a `## Contents` section.

## The four parts

Parts 2 to 4 scale with the work: a small spec may have a few lines in each.

### 1. For the owner

About one page, no "how". The owner reads only this part, as a file, and approves it. In this order:

1. **Goal.**
2. **Scope:** the bundle (linked roadmap phases, open points and bugs), what is in and what is out.
3. **Key decisions:** a table of the decision, why, and the rejected options, numbered so the owner can refer to them; the brainstorm's decision numbers in brackets.
4. **Refinements against the conversation:** what Claude proposes beyond what the owner decided, each with its reason.
5. **Acceptance criteria:** linked requirement IDs, each marked whole or in part, and the criteria of a change outside the requirements.
6. **How the owner validates:** what to look at at the end, and the hand checks with where each runs (local or AWS) and the line "Checked by hand:" with the linked criteria checked there. `/demo-check` reads this list.
7. **How it is built, time and risks:** the method and model of each group of tasks, with a reason ([The build](#the-build)); the spec's review level with a reason ([Before the approval](#before-the-approval)); mutation testing or not; any stops the owner named; the time range and the number of 5-hour windows; what happens when it runs late; the weekly-limit note; the risks of growth; one sentence for each lens where something came out (does it need building at all, cost, data migration, future debt).

The owner's approval covers part 1. A later change to part 1 is a stop.

### 2. Design

What the builder needs beyond part 1 and cannot decide alone: the data model, the interfaces, the tests, the living docs to update.

### 3. Plan and progress

`### Task N: <name>` sections in superpowers' task format, so its execution skills find them:

- **Files:** Create, Modify, Test, with exact paths.
- **Interfaces:** what the task consumes from earlier tasks and produces for later ones, as exact names and types.
- **Steps** as `- [ ]` boxes, one action with a checkable result each, in test-driven order: the failing test (its name and assertions, with the spec's exact values), the run that fails, the code (the signature, the file, the values pinned), the run that passes, the commit. A body only for an algorithm the signature and tests leave open.
- **The method and model** in one line: subagent or native, and which model; native needs a reason.

Before the tasks: **Review Focus**, the five input classes or failure modes the spec implies that no task's tests exercise and that would most likely bite a user, each with its test added to the owning task; and, when a mutation run is planned, its task with the files to mutate and the requirement areas and ADRs they fall under.

### 4. Log

Kept in each task's commit:

1. **Decided alone:** each call Claude took against [Stops](#stops), with its reason.
2. **Deviations** from parts 1 to 3.
3. **Findings:** every finding of a task review, the whole-branch review or a mutation run, with what was done (✅ fixed with the commit, ⏳ filed as an issue, ✖️ dropped with the reason).
4. **Questions waiting for the owner.**
5. **The state at a limit stop:** the last task done, the next step, the resume time.
6. **The summary,** written by `/finish-phase`.

## Before the approval

1. **The plan's self-review,** by Claude, always: every part of parts 1 and 2 has a task; each step lets the implementer write exactly one reasonable thing; names and types match across tasks; the Review Focus is filled or checked empty; the plan is not longer than the code it describes. Fix in place.
2. **The spec's review,** at the level part 1 names:
   1. **`self`:** nothing more. For a small spec on patterns the code already has.
   2. **`standard`:** one subagent on Sonnet 5.5 reads the spec and the code it touches, with this task: "You are to build what this spec describes and cannot talk to its author. Report the questions you would need answered before building, where a wrong guess would matter, ranked, each with why the answer changes the plan; and every claim of the plan that the code contradicts. Skip what the spec leaves to the builder and wording." For any spec that brings something new.
   3. **`critical`:** `standard`, plus a subagent on Opus 5.5 that reads only part 1 and part 2, without the code or the conversation, and restates in its own words what will be built and why; Claude compares that with the decisions file. For the data model, security or AWS.
3. **The findings of the review:** Claude corrects the spec alone; what changes part 1 goes to the owner in one message before the approval.

## The build

The owner is away. The build runs from part 3 without stops other than [Stops](#stops).

- **The coordinator** is the main session on Opus 5.5. A task goes to a subagent (superpowers' `subagent-driven-development`, its task review included) when it is risky or separable, and runs natively (`executing-plans`) when it is simple or coupled to others.
- **Models:** subagents on Sonnet 5.5; Opus 5.5 with a reason in part 3; Haiku 5.5 for small, well-defined tasks; Fable 5.2 only for an exceptional, hard case, named in part 1.
- **Always:** test-driven development; after each task, a commit and `git push`, with its step boxes ticked and part 4 updated in the same commit.
- **The ledger** (`.sessions/sdd/<plan>/progress.md`) is the engine's working memory, outside git. The coordinator copies its rulings and findings into part 4 with each task.
- **Mutation testing** only where part 1 says so: one narrow run after the last task with logic, `pnpm exec stryker run --mutate <files>` on the files part 3 names. Each survivor is triaged as [`testing.md`](../development/testing.md#mutation-testing) says; a test's expected value comes from the requirement, the spec or an ADR, never from what the code returns. A survivor no source decides gets Claude's answer from the requirements and goes into part 4; only one where the answer changes what the user sees is asked.
- **No stop for the context size during a build:** auto-compact at 200k is the net and the spec holds the state.
- **Finishing:** after the last task, `/finish-phase`, never `superpowers:finishing-a-development-branch`.

## Stops

The engine's four stops stay: an irreversible or destructive operation, a security-sensitive action, a side effect outside the repository that norms say to ask about first, a plan so broken that every way forward is a guess. Beyond them, Claude judges each case against these examples and writes its call into part 4.

| Claude decides and reports | Claude stops |
|---|---|
| A gap in a criterion where a pattern exists | Two criteria in conflict where either way changes what the user sees |
| A column or index in a table the work changes | |
| A new table or changed relations, with proper migrations and a regression run of the existing code | |
| A development dependency; a small, popular runtime dependency (reported "for a look") | A runtime dependency that brings a new concept |
| An `infra/` change that creates no resource | A new AWS resource, IAM, secrets, security headers |
| Scope growing by about 20% | Scope growing clearly beyond |
| A small bug outside the scope fixed; a bigger one filed through `/phase-tracking` | A change to part 1 |

**At a stop with the owner away:** set the thread aside, build everything that does not depend on it, collect the questions into one message under part 4's "Questions waiting for the owner", and send a phone notification.

## Limits

- **The 5-hour window:** at about 85 to 90% (the last row of `~/.claude/usage-log.csv`), finish the task, commit and push, write the state into part 4, set a one-shot task (`CronCreate`) for the reset time (the log's `five_hour_resets_at`) plus 10 minutes whose prompt resumes from the spec, and send a phone notification with that time. If the session does not survive, the owner resumes with `/session-handoff resume <branch>`.
- **The weekly limit:** part 1 and the summary carry a note, "🟢 on track" or "at this pace it runs out on <day>", from the log's `seven_day_pct`.

## Repo-wide rules

- **Git:** never commit to `main`; a phase is one branch named `type/ph-NN-short-description`, any other change `type/short-description`; never merge a PR; never trigger `demo-up` or `demo-down`; don't work around the deny rules in `.claude/settings.json` or the push hook ([ADR 0009](../decisions/0009-git-workflow.md); [ADR 0012](../decisions/0012-security-baseline.md), decision 19; [ADR 0015](../decisions/0015-git-push-guard-hook.md)).
- **Commits:** Conventional Commits with a scope from `commitlint.config.js`, a header of at most 100 characters, ending with `Co-Authored-By: <the model that wrote the commit> <noreply@anthropic.com>` and the executing session's `Claude-Session:` line.
- **Queries:** Drizzle's query builder, not raw SQL, for Szop's tables; the exceptions are in [Drizzle](../development/tools/drizzle.md#queries-the-builder-not-raw-sql) ([ADR 0083](../decisions/0083-guest-data-on-login-phase-details.md), "Settled while building", decision 4).
- **File summaries:** every new `*.ts` or `*.tsx` file, tests included, starts with a summary comment, and a change that makes an existing one untrue corrects it in the same commit; the format is in "File summaries in code" of the root [`CLAUDE.md`](../../CLAUDE.md).
- **Docs style:** the "Writing style for docs and explanations" section of the root [`CLAUDE.md`](../../CLAUDE.md); no jokes in docs, commits or PRs.
- **Findings:** every finding says what is expected and where, what the code does instead and why it matters. A task's finding it does not fix goes into part 4 in that task's commit; `/finish-phase` handles the rest.
