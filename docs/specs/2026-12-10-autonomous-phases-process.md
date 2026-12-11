# Autonomous phases: the process change

The spec of the change to how Szop's phases are run: bigger implementations in one go, the owner at the start and at the end, less to read. It is the first spec in the four-part shape it introduces, and the first test of it.

## Contents

- [1. For the owner](#1-for-the-owner)
  - [1.1 Goal](#11-goal)
  - [1.2 Scope](#12-scope)
  - [1.3 Key decisions](#13-key-decisions)
  - [1.4 Refinements against the conversation](#14-refinements-against-the-conversation)
  - [1.5 Acceptance criteria](#15-acceptance-criteria)
  - [1.6 How the owner validates](#16-how-the-owner-validates)
  - [1.7 How it is built, time and risks](#17-how-it-is-built-time-and-risks)
- [2. Design](#2-design)
  - [2.1 A phase from start to end](#21-a-phase-from-start-to-end)
  - [2.2 The spec](#22-the-spec)
  - [2.3 The brainstorm](#23-the-brainstorm)
  - [2.4 The build](#24-the-build)
  - [2.5 Stops](#25-stops)
  - [2.6 Limits, sessions and models](#26-limits-sessions-and-models)
  - [2.7 Finishing](#27-finishing)
  - [2.8 Documentation and ADRs](#28-documentation-and-adrs)
  - [2.9 What happens to superpowers and EGM](#29-what-happens-to-superpowers-and-egm)
  - [2.10 Earlier decisions this changes](#210-earlier-decisions-this-changes)
- [3. Plan and progress](#3-plan-and-progress)
- [4. Log](#4-log)

## 1. For the owner

### 1.1 Goal

Szop becomes a testbed for working with an autonomous agent, with the app as its carrier. A phase needs the owner twice, for longer each time: at the start, to approve about one page, and at the end, to validate the running result and a summary. In between Claude builds alone and stops only at a blocker.

### 1.2 Scope

1. **In scope:** the rules (`CLAUDE.md`, the rules for specs), the skills (`/start-phase` new; `/finish-phase`, `/session-handoff` changed), the process docs, one ADR, the status line's log, the auto-compact window, the plugin settings in `sandbox/`.
2. **Out of scope:**
   1. the hard bans: never commit to `main`, never merge, never trigger `demo-up` or `demo-down`, the deny rules, the push hook, AWS only as `claude-readonly`. None is touched;
   2. the first real phase in the new mode (step 5 of the agreed approach), and the two things only it can verify: comments on artifact pages and phone notifications;
   3. old specs, plans and ADRs: they stay where they are, as history;
   4. installing the Elephant Goldfish Model (EGM, `google/elephant-goldfish-model`) plugin; timing a full mutation run.

### 1.3 Key decisions

The numbers in brackets are the decisions of the brainstorm, in `.sessions/brainstorm/2026-12-10-process/process-change-decisions.md`.

| # | Decision | Why | Rejected |
|---|---|---|---|
| 1 | **One spec in four parts** (this shape), called a spec although it holds more than a superpowers spec did; the owner reads part 1 only, opened as a file (9, 14, 29). | Reading the old spec and the ADR was the biggest pain (6). One file keeps the plan and the state together, so a new session resumes from it. | Spec, plan and ADR as three documents; the "full" and "bounded" paths. |
| 2 | **The owner at the start, at a blocker, at the end** (2, 3, 19). At the end: the running app and a summary with what was delivered, what Claude decided alone, deviations, and up to 10 significant code changes. | Attention chopped into many short stops costs more than one or two longer ones (11). | A stop after each task; the owner reading the code. |
| 3 | **A soft line for stops, set on examples** (5, 7, 8). Claude decides and reports: a gap where a pattern exists, a column, a table with migrations and a regression run, a small runtime dependency, scope up by about 20%. Claude stops for: criteria in conflict where the user sees the difference, a dependency bringing a new concept, a new AWS resource, IAM, secrets, security headers, scope clearly beyond. At a stop with the owner away, Claude builds everything that does not depend on it and asks once. | A binary rule either stops too often or lets through what the owner must decide. | Stop on any change; never stop. |
| 4 | **Claude handles the findings** (10): fixes what has one reasonable solution, files open points and bugs, drops matters of taste; only findings past the line of row 3 reach the owner. | The triage was the second pain (6). | One triage message with every finding. |
| 5 | **Size set each time** (4, 24): at the brainstorm's start Claude proposes a bundle of roadmap phases, open points and bugs. One branch, one PR, one document, one ADR; issues stay one per phase. | Small phases multiplied the ceremony. | One new concept and 3 to 8 tasks per phase. |
| 6 | **The brainstorm** (28, 40, 41): open questions about the intent first; then rounds of several questions with recommendations, numbered hierarchically; Claude gives the strongest counter-argument before accepting a proposal; a checklist of lenses before part 1 is written. | The why has to be known before options make sense; praise hides weak proposals. | One question at a time; EGM's seven subagents per loop. |
| 7 | **Superpowers stays as the build engine only** (31 to 35): its execution, test-driven development (TDD), debugging and review skills. The brainstorm, the spec and the finish are Szop's own. | The engine works with one document unchanged (checked in its scripts); the front and back were already overridden rule by rule. | Dropping the plugin; keeping its brainstorming and plan skills with overrides. |
| 8 | **EGM is not installed; three ideas are taken** (36 to 41): a review of the spec before the approval at one of three levels chosen by risk, `self`, `standard` or `critical` ([2.3](#23-the-brainstorm), point 9), a drift check of the changed code against the living docs, and the brainstorm rules of row 6. | Its skills cannot be started by Claude, its interaction rules oppose row 6, and a full review is at least 10 subagents. | The plugin; its implementation readiness standard. |
| 9 | **Fixed in every build** (16, 17, 35, 44): TDD, a commit and push after each task, one independent review of the whole before the PR. Chosen per task when part 3 is written, before the approval: subagent or native, and the model; Claude proposes them in 1.7, the owner approves or changes them with part 1. Mutation testing only where a bug is costly, as one narrow run (about 2.5 minutes). | The fixed part is what protects quality; the rest is cost that should follow risk. | A review after every task; a mutation run in every phase. |
| 10 | **Limits first** (18, 21, 22, 23, 42, 43): the Pro plan comes before the owner's time. Opus 5.5 coordinates; subagents on Sonnet 5.5, or Haiku for small tasks; Fable only for exceptional cases. Near 85 to 90% of a 5-hour window Claude finishes the task, writes the state down, schedules its own resume and notifies. No stop at 150k during a build; auto-compact drops from 300k to 200k. | Running out of the limit stops everything. | The Max plan; a stop and reminder at 150k in every rhythm. |
| 11 | **Docs** (25, 26): one shorter ADR per implementation, written at the end from the decisions actually taken; the living docs stay; tool pages lose their explaining part. | An ADR written with the spec described intentions, then needed "Settled while building". | An ADR at the spec; dropping `stack-overview.md` and `phase-walkthrough.md`. |

### 1.4 Refinements against the conversation

Not decided in the brainstorm; Claude's proposals, approved with part 1 or changed.

1. **Specs live in `docs/specs/`**, named `<date>-<PH-ID or topic>-<short-title>.md`, with one `docs/specs/CLAUDE.md` for the rules of writing and building. A spec covers a roadmap phase, a bundle, or a change outside the roadmap such as this one. `docs/superpowers/specs/` and `plans/` are frozen; their `CLAUDE.md` files shrink to a pointer. Reason: one folder is one place to look, and the name fits work that is not a roadmap phase. The commit scope stays `spec`.
2. **This changes decision 34 in one detail:** the stops beyond the engine's four go into `docs/specs/CLAUDE.md`, not `docs/superpowers/plans/CLAUDE.md`.
3. **One new skill, `/start-phase`**, runs the brainstorm, writes the spec and gets part 1 approved, mirroring `/finish-phase`. Reason: the rules of row 6 need a home Claude loads at the right moment; `CLAUDE.md` would carry them in every session.
4. **Mockups are made as files in the repository and published from them as artifacts.** The HTML is written to `docs/specs/<spec-name>/mockups/`, published as a private artifact page where the owner looks and comments, and the approved one is committed (a mockup that changes the design system also goes to `docs/architecture/visual-design/`). The title is `Szop - <spec-name> - <element>`; in the library the artifact goes into the folder `projects/szop/<spec-name>/` under Artifacts. The publishing tools cannot place an artifact in a folder, so the owner moves it there in Claude Desktop, and Claude names the folder in its message. The spec links both the file and the artifact's claude.ai address; the link opens only for the owner. Reason: an artifact is private and outside git, the repository keeps the reference.
5. **`/session-handoff` keeps its file**, moved from `.superpowers/session-handoff/` to `.sessions/session-handoff/` at the repository's root, ignored by git: superpowers no longer runs the flow. Before a spec exists (in the brainstorm) the file holds the whole state, as today. Once the spec exists, the file holds only what the spec does not: the next step, what was decided in the conversation and not yet written in, what waits on the owner; it points at part 4 for the rest. Reason: a handoff must work at any moment, also before the spec is written, and the spec should not fill with session notes.
6. **The hand checks of 1.6 go to `/demo-check`:** it reads the spec's "How the owner validates" list with the checks the diff calls for and sends them in one table; the summary in part 4 and the notification at the end name them too. Reason: `/demo-check` already reads the spec's demo check section and runs after the PR, when the owner validates.
7. **Unchanged, although near the change:** the definition of done's checks, `/demo-check`, `/phase-tracking`, `/new-adr`, the token usage section in the PR, "Say why a problem is a problem", ask before a mockup.

### 1.5 Acceptance criteria

1. `CLAUDE.md` states the new identity and the flow of a phase, and no longer holds "go step by step", the paths, the approach decided per phase, a session per stage, or the stop at 150k during a build.
2. `docs/specs/CLAUDE.md` holds the four parts, the brainstorm's output, the build rules and the stops of row 3 with their examples.
3. `/start-phase` exists; `/finish-phase` handles the findings as row 4 says, writes the summary into part 4 and the ADR; `/session-handoff` points at the spec's part 4 once it exists, and holds the whole state before; `/demo-check` reads the spec's 1.6.
4. ADR 0087 is ✅ Accepted, and every earlier decision it changes carries its note ([2.10](#210-earlier-decisions-this-changes)).
5. No living doc, skill or template still describes the retired rules as current (checked by a search for their terms).
6. The status line logs the 5-hour reset time; the auto-compact window is 200k; the settings in `sandbox/` match the owner's.
7. `pnpm check` is green, and the diff touches no deny rule, hook or workflow permission.

### 1.6 How the owner validates

There is no app behavior to click. The owner reads the summary in [part 4](#4-log), then the diff of `CLAUDE.md` (it is loaded in every session, so it is the one file worth reading whole), and may skim `/start-phase`. The real validation is the first real phase.

### 1.7 How it is built, time and risks

1. **Method:** native, in the main session on Opus 5.5. Reason: every task rewrites rules from the same 44 decisions, and consistency between files is the main risk; a subagent would need the whole decisions file each time. One independent review of the whole branch at the end, a subagent on Sonnet 5.5: it checks text against parts 1 and 2 and searches for the retired terms, with no code logic to judge.
2. **The spec's review before building: `self`.** Reason: parts 2 and 3 restate decisions the owner took one by one, and the tasks are document edits whose gaps the final review and criterion 5 catch.
3. **Mutation testing and mockups:** ➖ N/A: no app logic, no UI.
4. **Time:** 10 tasks, about 2 to 3 hours of Claude's work, one 5-hour window, a second if the search of criterion 5 finds more than expected.
5. **Running late:** the build needs no owner, and the owner validates when available; Claude does not wait or set a time.
6. **Weekly limit:** 🟢 on track: 7% of the week used on 2026-12-10.
7. **Risks of growth:** about 30 files mention the retired rules; `sandbox/` changes take effect only after the owner rebuilds the sbx, which stays an owner step after the merge.
8. **Lenses:** nothing ready covers it (superpowers and EGM were both read). Debt: the hybrid relies on superpowers 7.0.2 finding `Task N` headings in any file; a plugin update may break it, so the plugin's version is checked when it changes. Migration: plans written before this change keep their own rules.

## 2. Design

### 2.1 A phase from start to end

1. **Start (the owner is present).** `/start-phase`: `/phase-tracking`'s triage, the bundle proposed and agreed, the brainstorm, mockups, the spec written, the spec's review at the level chosen, part 1 approved by the owner.
2. **Build (the owner is away).** The tasks of part 3, each committed and pushed, the boxes ticked and part 4 kept in the same commit. Stops only as [2.5](#25-stops) says.
3. **Finish (Claude, then the owner).** `/finish-phase`: the checks, the whole-branch review, the findings handled, the ADR, the summary, the PR, a phone notification. The owner validates; Claude fixes the remarks alone; the owner re-checks only what changed, then merges.

### 2.2 The spec

One file in `docs/specs/`, for a bundle as for a single phase. Parts 2 to 4 scale with the task; a small phase may have a few lines in each.

1. **For the owner** (about one page, no "how"): the goal; the bundle and the scope, with what is out; the key decisions with reasons and rejected options; refinements against the conversation, marked; the acceptance criteria (linked IDs for requirements); how the owner validates at the end, with the hand checks and where they run; how it is built (method and models per group of tasks, the level of the spec's review, mutation testing or not, stops the owner named); the time range, the number of 5-hour windows, what happens when it runs late, the weekly-limit note; the risks of growth; one sentence per lens where something came out.
2. **Design:** what the builder needs beyond part 1: the data model, interfaces, the tests, the living docs to update. Only what an implementer cannot decide alone.
3. **Plan and progress:** `Task N` sections in the engine's format (files, Interfaces, TDD steps, Review Focus), each naming its method and model; step boxes ticked in the task's commit; the plan's self-review done before the approval.
4. **Log:** decisions Claude took alone; deviations from parts 1 to 3; findings and what was done with each; questions waiting for the owner; the state at a limit stop; at the end, the summary.

The owner's approval covers part 1. A later change to part 1 is a stop.

### 2.3 The brainstorm

1. **Bundle first:** Claude proposes which roadmap phases, open points and bugs go together, with a reason; the owner approves or changes it.
2. **Open questions, without options,** about the intent and the goals.
3. **Rounds of several questions,** each with Claude's recommendation, numbered hierarchically (1., 1.1) so any point can be referred to. Bullets only where nothing needs a reference.
4. **Critique first:** before accepting a proposal of the owner's, the strongest counter-argument. No praise, no echo of the owner's framing.
5. **Decisions written down at once** in `.sessions/brainstorm/<date>-<topic>/`, as today.
6. **Mockups** for every UI element, asked before each ([ADR 0069](../decisions/0069-ask-before-a-mockup.md)), shown as a private artifact page; the approved one saved in the repository.
7. **Lenses, walked by Claude alone before writing part 1:** does it need building at all, or does a library cover it; cost (AWS and tokens); data migration; future debt.
8. **The acceptance criteria review** of `/phase-tracking` stays.
9. **The spec's review before the approval,** at one of three levels; Claude proposes the level in 1.7 with a reason, the owner approves it with part 1:
   1. **`self`**: no subagent; Claude's own self-review of the plan only, which every spec gets. For a small spec on patterns the code already has, where the plan restates what exists and a fresh reader would find nothing a builder would not. Costs nothing.
   2. **`standard`**: one subagent on Sonnet 5.5 reads the spec and the code it touches, as if it were to build it, and returns the questions it could not build without and the plan's claims the code contradicts. For any spec that brings something new to the code. Catches the gaps a builder would stop at, before the owner leaves.
   3. **`critical`**: `standard`, plus a second subagent on Opus 5.5 that reads only parts 1 and 2 of the spec, without the code or the conversation, and restates in its own words what will be built; Claude compares it with the decisions file. For the data model, security or AWS, where a misread intent is costly to undo. Catches a spec that says something other than what was agreed.

   Claude corrects the spec alone; what changes part 1 goes to the owner in one message before the approval.

### 2.4 The build

1. **The coordinator** is the main session. A task goes to a subagent with its own review when it is risky or separable, and runs natively when it is simple or coupled to others; native needs a reason in part 3.
2. **Always:** TDD; a commit and push after each task; the boxes ticked and part 4 updated in that commit.
3. **The ledger** (`.sessions/sdd/`) stays the engine's working memory outside git; the coordinator copies its rulings and findings into part 4 with each task.
4. **Mutation testing** only when the phase touches logic where a bug is costly: one narrow run after the last task with logic, on the files the plan names. A survivor's question is answered by Claude from the requirements; only one that changes what the user sees goes to the owner.
5. **No stop at 150k.** A subagent-driven build keeps the coordinator's context small; auto-compact at 200k is the net, and the spec holds the state.

### 2.5 Stops

The engine's four stops stay. Beyond them, Claude judges each case against these examples and writes its call into part 4.

| Claude decides and reports | Claude stops |
|---|---|
| A gap in a criterion where a pattern exists | Two criteria in conflict where either way changes what the user sees |
| A column or index in a table the phase changes | |
| A new table or changed relations, with proper migrations and a regression run of the existing code | |
| A development dependency; a small, popular runtime dependency (reported "for a look") | A runtime dependency that brings a new concept |
| An `infra/` change that creates no resource | A new AWS resource, IAM, secrets, security headers |
| Scope growing by about 20% | Scope growing clearly beyond |
| A small bug outside the scope fixed; a bigger one filed | |

At a stop with the owner away: set the thread aside, build everything that does not depend on it, collect the questions into one message, notify by phone.

### 2.6 Limits, sessions and models

1. **Models:** Opus 5.5 for the brainstorm, the spec and coordination; subagents on Sonnet 5.5 (Opus 5.5 with a reason), Haiku for small, well-defined tasks; Fable only in exceptional, hard cases.
2. **The 5-hour window:** at about 85 to 90% (from `~/.claude/usage-log.csv`) Claude finishes the task, commits, writes the state into part 4, sets a one-shot task for the reset time plus 10 minutes that resumes from the spec, and notifies with that time. If the session does not survive, the owner resumes with `/session-handoff resume`.
3. **The weekly limit:** a note at the start and in the summary: "on track" or "at this pace it runs out on <day>".
4. **Sessions:** a new one when the context nears 150k or the next step would cross it, not one per stage. The reminder at 150k stays when the owner is in the conversation.
5. **The status line** logs `rate_limits.five_hour.resets_at` as a new column; auto-compact goes from 300k to 200k.

### 2.7 Finishing

`/finish-phase` keeps the checks on the final head, the token usage report, `/phase-tracking` and the PR template. It changes in four places:

1. **The whole-branch review** also checks the changed code against the living docs the phase touches. Its model is the one part 1 names.
2. **The findings:** no triage message. Claude fixes, files or drops each, and lists all of them in part 4; only a finding past the line of [2.5](#25-stops) is asked, in one message.
3. **The ADR** is written here, from part 1's key decisions and part 4's log.
4. **The summary** goes into part 4 and the PR links it: delivered; decided alone; deviations; up to 10 significant code changes or structure decisions; the findings list; the weekly-limit note. Then a phone notification.

### 2.8 Documentation and ADRs

1. **Living docs stay:** requirements, architecture, threat model, AWS resources, visual design, glossary, roadmap, `stack-overview.md`, `phase-walkthrough.md`.
2. **Tool pages** are updated only when configuration changes, without the explaining part.
3. **One ADR per implementation,** shorter: the decision, the reason, the rejected options. "Settled while building" is gone: the ADR is written after the building.
4. **The roadmap** stays the base; its size rule becomes "set each time", and a row links the spec instead of a superpowers spec and a plan.

### 2.9 What happens to superpowers and EGM

1. **Used from superpowers:** `subagent-driven-development`, `executing-plans`, `test-driven-development`, `systematic-debugging`, `verification-before-completion`, `requesting-code-review`, `receiving-code-review`.
2. **Taken into Szop's own rules:** the builder check, the approval gate, the task format, the plan's self-review.
3. **Not used:** `brainstorming`, `writing-plans`, `dispatching-parallel-agents`, `using-git-worktrees`, `finishing-a-development-branch`, `writing-skills`.
4. **The session-start hook stays;** `CLAUDE.md` says in one sentence that `/start-phase` runs the brainstorm and the plan.
5. **EGM:** not installed. Its ideas are in [2.3](#23-the-brainstorm) (points 2, 4, 7 and 9) and [2.7](#27-finishing) (point 1).

### 2.10 Earlier decisions this changes

The ADR gets the next free number, checked again before the PR (0087 today). `/new-adr` decides each note's kind; the list as known now:

| ADR | Decision | What changes |
|---|---|---|
| [0004](../decisions/0004-implementation-process.md) | 8 | The full and bounded paths are replaced by one document that scales |
| [0014](../decisions/0014-roadmap.md) | 6 | The size of a phase is set each time; phases may be bundled |
| [0052](../decisions/0052-working-with-claude.md) | 2, 3, 4, 6 | Sessions by context, not by stage; no stop in a build; auto-compact 200k; models per task |
| [0054](../decisions/0054-leaner-documentation.md) | 2, 3, 10, 11 | The ADR at the end; spec and plan rules replaced by the spec's |
| [0059](../decisions/0059-session-skills.md) | 6, 7 | The findings are handled by Claude, without a triage message |
| [0072](../decisions/0072-phase-approach-per-phase.md) | 1, 2, 3 | The approach, the rhythm and the stop at 150k are replaced |
| [0085](../decisions/0085-mutation-questions-in-the-conversation.md) | 1, 2 | Only a mutant's question that changes what the user sees is asked |

## 3. Plan and progress

Part 1 approved on 2026-12-11. All tasks are native ([1.7](#17-how-it-is-built-time-and-risks)); each ends with a commit and a push.

### Task 1: Tracking and the specs' home

- [x] File the `adr` issue through `/phase-tracking` ("an ADR made outside a phase")
- [x] Write `docs/specs/CLAUDE.md`: the four parts, the brainstorm's output, the build rules, the stops, the repo-wide rules moved from `docs/superpowers/plans/CLAUDE.md`
- [x] Shrink `docs/superpowers/specs/CLAUDE.md` and `plans/CLAUDE.md` to a pointer

### Task 2: `/start-phase`

- [x] Write `.claude/skills/start-phase/SKILL.md` from [2.1](#21-a-phase-from-start-to-end), [2.2](#22-the-spec) and [2.3](#23-the-brainstorm), with the builder check and the plan's self-review from superpowers 7.0.2

### Task 3: `/finish-phase` and `/session-handoff`

- [x] Rewrite `/finish-phase` steps 2 to 5 and 8 as [2.7](#27-finishing) says
- [x] `/session-handoff`: the file as [1.4](#14-refinements-against-the-conversation) point 5 says; the limit stop of [2.6](#26-limits-sessions-and-models)
- [x] `/demo-check`: reads the spec's 1.6 list ([1.4](#14-refinements-against-the-conversation) point 6)
- [x] `/phase-tracking`, `/new-adr`, `/demo-check`: the references to spec, plan, paths and "Settled while building"

### Task 4: `CLAUDE.md`

- [x] Rewrite "Project purpose", the phase line of "Git workflow", "Working with Claude" and the documentation list

### Task 5: The ADR

- [x] Write the ADR with `/new-adr`, and the notes on the decisions of [2.10](#210-earlier-decisions-this-changes)

### Task 6: Process docs

- [x] `working-with-claude.md`, `phase-walkthrough.md`, `definition-of-done.md`, `git-workflow.md`, `project-tracking.md`, `testing.md` (mutation testing), `.github/pull_request_template.md`
- [x] `roadmap.md`: the size rule and the columns for the spec
- [x] `glossary.md`: EGM and any new term

### Task 7: The remaining mentions

- [x] Search the living docs, tool pages and skills for the retired terms (criterion 5) and bring each in line; trim the explaining part of a tool page only when it is touched anyway

### Task 8: Status line and settings

- [x] `~/.claude/statusline-command.sh`: the reset-time column in the log; `scripts/token-usage.py` still reads the log
- [x] `~/.claude/settings.json`: auto-compact 200k (the owner consented on 2026-12-11), superpowers enabled again
- [x] `sandbox/`: the settings fragment, `sandbox-notes.md` and `docs/operations/docker-sandbox.md` in line

### Task 9: Checks and the whole-branch review

- [x] `pnpm check`
- [x] The review on Sonnet 5.5 against parts 1 and 2; findings handled as [2.7](#27-finishing) says

### Task 10: Summary and PR

- [x] The summary in part 4; the PR from the template, labelled `skip-changelog`

## 4. Log

1. **Decided alone:**
   1. The `adr` issue is #512, set to 🚧 In progress with its Started and Spec fields (task 1).
   2. `docs/specs/CLAUDE.md` carries the builder check of superpowers as the `standard` review's task, adapted to also report the plan's claims the code contradicts (task 1).
   3. `/start-phase` tells Claude never to start `superpowers:brainstorming` or `writing-plans`, since the session-start hook still points to them; at the approval it starts the build at once, reminding the owner to start it in a fresh session (`/session-handoff`) when the context holds 60k or more (task 2).
   4. `/finish-phase` gets a step 10 for the owner's remarks, and its question about `/demo-check` is asked only when the owner is in the conversation; otherwise the notification and the summary name it (task 3).
   5. `/session-handoff`: on resume during a build it goes on without waiting for the owner's go; the files moved to `.sessions/session-handoff/`, ignored by git (task 3).
   6. `/phase-tracking`: a bug found during a build is triaged by Claude alone against the stops and listed in part 4; the project's Plan field stays empty for a spec under ADR 0087 (task 3).
   7. `CLAUDE.md`'s "Working with Claude" drops the line "Implementers on Sonnet; the whole-branch review on Opus": the models now follow decision 10 and the spec's 1.7. The tool pages' line says "without an explaining part" (task 4).
   8. ADR 0087's notes: superseded, refined and revisited as its header lists; three more than 2.10 named, since the handoff's folder and the hand checks changed with the corrections of part 1: ADR 0059, decision 3; ADR 0064, decision 5; ADR 0067, decision 1. ADR 0087's header, not 2.10, is the final list of what it changes and of each note's kind (task 5).
   9. The roadmap's 62 "Expected path" lines stay as written: the "How it works" list now says they predate ADR 0087 and are only a hint of a phase's weight. Rewriting each would touch every future phase for no gain. The Plan column says "➖ N/A: in the spec" for a new spec (task 6).
   10. The project's Path field is not removed from GitHub (a change outside the repository): `project-tracking.md` says it is left empty since ADR 0087 (task 6).
   11. `definition-of-done.md`, item 2, and `testing.md` now describe the narrow mutation run that part 1 asks for, with `pnpm test:mutation` kept as the whole run (task 6).
   12. The search of criterion 5 found far fewer mentions than the 30 files expected: tasks 3 to 6 had covered them. What is left are references to the "Settled while building" sections of earlier ADRs (history), the roadmap's rows of bounded phases (history), and unrelated uses of "bounded" and "full path". Changed in task 7: `visual-design.md`'s section 7, where mockups are now artifacts committed as HTML. No tool page was touched, so none lost its explaining part (task 7).
   13. The status line logs `five_hour_resets_at` (UTC) as an 8th column; the existing log's header was extended in place, and old rows simply lack it. `scripts/token-usage.py` reads columns by position, so it needed no change beyond its peak-context target, now "below 200k" (task 8).
   14. `~/.claude/settings.json` already had `autoCompactWindow` 200000 for Opus 5.5 and Sonnet 5.5 when task 8 ran; only superpowers was enabled again. Both reach the sbx through the backup hook's `user/settings.json`, not through `sandbox/`, so `sandbox/` changed only in `sandbox-notes.md` (mockups are artifacts; the visual companion only on request). That note takes effect when the owner rebuilds the sbx (task 8).
2. **Deviations:**
   1. Task 8 changed no settings fragment in `sandbox/`: the owner's settings reach the sbx through the backup hook, so criterion 6's "the settings in `sandbox/` match the owner's" holds without a change there.
3. **Findings:**
   1. ✅ A broken anchor in task 2 (`#22-the-phase-document`, the heading is now "2.2 The spec"): fixed (the whole-branch review, ⚪ Minor).
   2. ✅ 2.3 point 9 said the `critical` level's second subagent reads "the spec", while `docs/specs/CLAUDE.md` says parts 1 and 2: fixed to parts 1 and 2 (the whole-branch review, ⚪ Minor).
   3. ✅ Part 4 did not say that ADR 0087's header supersedes the list in 2.10: a sentence added to "Decided alone", item 8 (the whole-branch review, ⚪ Minor, a matter of taste).
   4. ✖️ `scripts/token-usage.py`'s docstring links the frozen spec of ADR 0052: dropped, the link is history and still valid (the whole-branch review, ⚪ Minor).
   5. ✖️ The first `pnpm check` timed out in one web test file (a `waitFor`); the next two runs passed all 1530 tests. The branch changes no application code, so the flake is not this branch's; not filed, since it did not repeat (task 9).
4. **Settled with the owner's corrections of 2026-12-11:** the name "spec" and `docs/specs/`; the review levels `self`, `standard`, `critical`; mockups as files published as artifacts; the handoff file kept; the hand checks through `/demo-check`; no fixed hour for the validation. The commit scope stays `spec`.
5. **Questions waiting for the owner:** none. Part 1 approved on 2026-12-11, with `critical`'s second subagent on Opus 5.5, the artifact folders `projects/szop/<spec-name>/`, the handoff folder `.sessions/session-handoff/`, and the consent to the auto-compact change.

### Summary

**Delivered.** The process of ADR 0087, across all 10 tasks, in one 5-hour window: `docs/specs/` with its rules, `/start-phase`, the changed `/finish-phase`, `/session-handoff`, `/phase-tracking`, `/new-adr` and `/demo-check`, `CLAUDE.md`, ADR 0087 with notes on ten earlier ADRs, the process docs, the roadmap's size rule, the glossary, the status line's reset-time column, and superpowers enabled again. Criteria 1 to 7 of 1.5 are met: `pnpm check` is green on the final head, and no deny rule, hook or workflow permission is touched.

**Decided alone:** 14 calls, listed above. The ones worth a look: the roadmap's "Expected path" lines kept as hints (9), the project's Path field left in place on GitHub (10), and the narrow mutation run now in the definition of done (11).

**Deviations:** one. `sandbox/` changed only in `sandbox-notes.md`, since the settings reach the sbx through the backup hook.

**Significant changes:**

1. `docs/specs/CLAUDE.md`: the spec's four parts, the review levels, the build, the stops, the limits, and the repo-wide rules moved from the frozen plans folder.
2. `.claude/skills/start-phase/SKILL.md`: the brainstorm's rules, mockups as artifacts, the approval, and then the build without asking again.
3. `.claude/skills/finish-phase/SKILL.md`: findings fixed, filed or dropped by Claude, the ADR and this summary written here, a notification, and a step for the owner's remarks.
4. `.claude/skills/session-handoff/SKILL.md`: the file moved to `.sessions/session-handoff/`, holding only what the spec does not once a spec exists; a resume during a build goes on without waiting.
5. `CLAUDE.md`: the testbed identity, a phase in three moves, limits first, and sessions by context.
6. `docs/decisions/0087-autonomous-phases.md`, with its notes on ADRs 0004, 0014, 0052, 0054, 0059, 0064, 0067, 0072 and 0085.
7. `docs/development/working-with-claude.md`: the moves, opening prompts, restart rules, models, the usage log's new column, auto-compact at 200k.
8. `docs/roadmap.md`: the size is set each time, and bundles are allowed.
9. `~/.claude/statusline-command.sh` (outside the repo): the `five_hour_resets_at` column.

**Findings:** five, listed above: three ✅ fixed, two ✖️ dropped.

**For the owner to validate:** read the diff of `CLAUDE.md` and skim `.claude/skills/start-phase/SKILL.md`. There is no app behavior and no hand check, so `/demo-check` has nothing to run. After the merge, rebuild the sbx so `sandbox-notes.md` takes effect. The real test is the first phase run with `/start-phase`.

**Weekly limit:** 🟢 on track, 3% of the week used on 2026-12-11.
