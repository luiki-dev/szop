# ADR 0090 — The spec's log file and what each task reads

- **Status:** ✅ Accepted
- **Date:** 2026-12-16
- **Refines:** [ADR 0087](0087-autonomous-phases.md), decisions 1 and 7

## Context

**Problem:** the main session of a build reads far more than it needs, and its context is paid for again on every turn. In the build of PH-23, PH-24 and PH-26 it read about 975 KB from the spec in 142 calls (an approximate count, taken from its commands). Only two of them were the first full reading; the rest were parts read again before a dispatch, while checking the log, and after 20 compacts.

**Problem:** the spec did not hold everything the build needed. What the coordinator decided just before a task stood only in its dispatch prompt, and each task's commits, fix rounds and deferred remarks only in the ledger, which is outside git. Losing the session or the machine lost them.

**Problem:** superpowers' `task-brief` cuts a task at the next `Task` heading, so the last task's brief took the whole log with it: 67 KB instead of about 0.6 KB.

A copy of that spec filled in with the missing content grew from 119 KB to 173 KB; 74 KB of it were the log's three growing sections.

## Decisions

| # | Decision | Options considered | Outcome |
|---|---|---|---|
| 1 | Where the log lives | The whole part 4 in the spec; the whole part 4 in a second file; only its growing sections | **Decided alone, deviations and findings (4.1 to 4.3) in `<spec-name>.log.md` beside the spec;** the questions, the state and the summary (4.4 to 4.6) stay in the spec. Nobody needs the first three whole during a build, while the rest is what a resumed session and the owner start from. The numbering goes on across both files _(proposed by Claude, the owner's choice)_. |
| 2 | Where a task's details live | The dispatch prompt and the ledger (today); the spec | **In the task's section of the spec:** what it reads, what was decided before its start, and its record after the review. The ledger stays as the engine's working memory and may be lost _(the owner's choice; the three fields by Claude)_. |
| 3 | Who reads the sources | The coordinator reads and describes them in the prompt; the subagent reads the places it is pointed to | **The subagent.** The prompt carries the task's number and paths, and the task's section names the exact places, so what is read stays in the subagent's context. Section reads by heading replace `task-brief` _(the owner's choice; the replacement by Claude)_. |

## Consequences

- The rules are in [`docs/specs/CLAUDE.md`](../specs/CLAUDE.md#who-reads-what); they override the superpowers skill without changing the plugin.
- They are instructions, not a lock: the next phase's token usage evaluation shows whether the coordinator's spec reading went down.
- One more `docs(spec)` commit per task, holding the last task's record and the next one's decisions.
- Earlier specs are not split.
