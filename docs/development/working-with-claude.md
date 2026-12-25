# Working with Claude within the weekly limit

How to coordinate Claude Code so that one Pro subscription lasts the week: how a phase is split into sessions, when to restart or compact, how to handle breaks, which model each subagent runs on, and how to tell whether it works. Coordinating the work well is a skill of its own, so this guide explains the reasons and the mechanics behind each habit, not only the habit. The decisions are in [ADR 0052](../decisions/0052-working-with-claude.md), and the numbers come from the [token usage audit](../audits/2026-10-26-token-usage.md).

## Contents

- [Why this matters](#why-this-matters)
- [How usage builds up](#how-usage-builds-up)
  - [Context and the prompt cache](#context-and-the-prompt-cache)
  - [Why a long session costs more than its length](#why-a-long-session-costs-more-than-its-length)
  - [Compaction](#compaction)
  - [Cost units](#cost-units)
- [A phase in sessions](#a-phase-in-sessions)
  - [The stages](#the-stages)
  - [The brainstorm's decisions file](#the-brainstorms-decisions-file)
  - [Opening prompts](#opening-prompts)
  - [Restart or compact](#restart-or-compact)
  - [Why 150–200k](#why-150200k)
  - [Remote Control](#remote-control)
- [Reading the status line](#reading-the-status-line)
- [Breaks and the cache](#breaks-and-the-cache)
- [Choosing models](#choosing-models)
- [Measuring](#measuring)
  - [The usage log](#the-usage-log)
  - [The report script](#the-report-script)
  - [Reading the indicators](#reading-the-indicators)
  - [The report in a phase PR](#the-report-in-a-phase-pr)
  - [The evaluation](#the-evaluation)
- [The settings involved](#the-settings-involved)

## Why this matters

A Claude Code Pro subscription has two limits: a 5-hour window and a weekly limit. Szop's weekly limit ran out before the week ended several weeks in a row. The work runs through one main session, the **coordinator**: the session the owner talks to, which brainstorms, writes the spec and the plan, dispatches the subagents and reviews their work. It runs on Opus and spends most of the limit, 79% in the audit. When the limit runs out, the coordinator stops, and so does everything it would have dispatched.

The audit's main finding decides every habit below: **cost tracks how long a session runs, not how big the phase is.** A phase with few tasks run in one long session cost more than a bigger phase split into several sessions. So the habits are about the length of sessions, not about doing less work.

## How usage builds up

### Context and the prompt cache

Every API call sends the model the whole conversation so far: the system prompt, CLAUDE.md, the skills' text, every message and every tool result. That is the call's **context**, counted in tokens. The **context of a call** in the audit and the script is its input tokens plus its cache write tokens plus its cache read tokens: everything the model read for that call.

The API keeps no session between calls: Claude Code builds the whole request again each time and sends all of it, so a context of 200k is 200k tokens sent with every call. What costs is not sending the text but processing it: before the model writes its first word, it computes an internal state for every token of the input. Processing the whole conversation again on every call would be expensive, so the API keeps a **prompt cache**: the processed state of the beginning of the context, stored for a while after a call. When the next call comes, the API:

1. compares the beginning of its context with what is stored; the two must match exactly, byte for byte;
2. reads the processed state of the matching part back from the cache, at a tenth of the price of new input: a **cache read**, for everything up to the end of the previous call;
3. processes what is new since then (the last tool result, the last message) and stores it for the next call, at a quarter more than plain input: a **cache write**;
4. writes the answer, including its thinking: **output**.

Two things follow. The cache matches a beginning, it does not compute a difference: when something early in the context changes, nothing after that point matches any more, and all of it is written again. And a cache read is cheap, not free: every call pays a tenth for the whole matching part again, which is why a long session costs more than its length ([the next section](#why-a-long-session-costs-more-than-its-length)).

On a subscription the cache entry lives one hour. A call that comes later than that finds nothing, and writes the whole context to the cache again ([Breaks and the cache](#breaks-and-the-cache)).

### Why a long session costs more than its length

A cache read is cheap per token, but every call reads the whole context again. In a session that adds a similar amount to the context with each call, the context grows in a straight line, and the sum of all the reads grows with the square of the number of calls. Twice as long a session costs roughly four times as much. Cache reads were 46% of all cost in the audit, at [today's weights](#cost-units), and the audit's median cost per call shows the effect:

| Context of the call | Median cost per call |
|---|---|
| below 100k | 11k units |
| 100–200k | 13k units |
| 200–300k | 18k units |
| 300–500k | 24k units |
| above 500k | 34k units |

The same work done at 400k of context costs about twice what it costs at 80k. The median main-session call ran at 202k, and 60% of main-session cost was spent at 200k or more.

### Compaction

**Compaction** replaces the conversation with a summary written by the model, so the next call starts from a small context again. `/compact` does it on demand, and can take an instruction about what the summary should keep (`/compact Task 3 is committed; the failing test in list.spec.ts is next`). Auto-compact does it by itself when the context reaches a threshold, set to 200k here ([The settings involved](#the-settings-involved)).

A summary is lossy: details of the working state can go, and the session goes on with what the summary kept. A compacted session restarts at about 57–68k of context, a new session at about 48k: the system prompt, CLAUDE.md and the skills' descriptions (the tracking and ADR rules load only with their skills, `/phase-tracking` and `/new-adr`, and the rules in `.claude/rules/` only when the Read, Edit or Write tool touches a matching file, not through Bash, [ADR 0091](../decisions/0091-leaner-claude-md.md)). A new session that reads a committed spec or plan starts with less and carries a better hand-off than a summary, which is why a stage boundary is a restart, not a compaction.

### Cost units

The audit and the script measure cost in **cost units**: the price of one Opus input token. Each token counts at its model's list price relative to that:

| Model | Input | Cache write, 5 minutes | Cache write, 1 hour | Cache read | Output |
|---|---|---|---|---|---|
| Fable | 2 | 2.5 | 4 | 0.05 | 10 |
| Opus | 1 | 1.25 | 2 | 0.05 | 5 |
| Sonnet | 0.5 | 0.625 | 1 | 0.025 | 2.5 |
| Haiku, prompt up to 100k | 0.025 | 0.03125 | 0.05 | 0.0025 | 0.125 |
| Haiku, longer prompt | 0.125 | 0.15625 | 0.25 | 0.0125 | 0.625 |

Main sessions write the cache for an hour, subagents for five minutes. The prices are `PRICES` in the script, as of 2026-12-15; the audit used [other weights](token-usage-evaluations.md#the-weights), so its own figures differ from the ones on this page. The units only approximate how the subscription meters usage; the limit's own percentage, recorded in [the usage log](#the-usage-log), is the ground truth.

## A phase in sessions

### The stages

A phase has three moves ([ADR 0087](../decisions/0087-autonomous-phases.md)), and sessions follow the context, not the moves ([ADR 0087](../decisions/0087-autonomous-phases.md), decision 10).

| Move | Who is there | Starts from | Ends with |
|---|---|---|---|
| Start | the owner | `/start-phase` and the roadmap, the issues, the requirements | the spec committed, part 1 approved |
| Build | Claude alone | the spec's part 3 | every task committed and pushed, part 4 kept |
| Finish | Claude, then the owner | `/finish-phase` | the PR with the summary; the owner validates and merges |

The build starts in the same session as the approval when its context is small and it was started in the branch's worktree, otherwise in a new one, started there, with `/session-handoff resume <branch>` ([why](git-workflow.md#1-start-a-branch), rule 3). During a build Claude does not stop for the context: a subagent-driven build keeps the coordinator's context small, auto-compact at 200k is the net, and the spec's part 4 holds the state.

**The 5-hour window:** at about 95% of it, Claude finishes the task, writes the state into part 4, sets a one-shot task (`CronCreate`) for the reset time plus 2 minutes, and sends a phone notification with that time. The task lives only in the session: a closed terminal, a restart of WSL or a sleeping machine drops it, and then the owner resumes with `/session-handoff resume <branch>` ([Limits](../specs/AGENTS.md#limits)). Under T3 Code there is no such stop: T3 resumes the thread after the reset ([runbook](../operations/t3-code.md#resuming-after-a-limit)).

### The brainstorm's decisions file

A brainstorm takes many decisions over a long conversation, and a `/compact` or a lost session would leave them only in a summary ([ADR 0078](../decisions/0078-sending-email-phase-details.md), decision 10). So during a brainstorm Claude keeps a decisions file, `.sessions/brainstorm/<session>/<phase>-decisions.md`, git-ignored like the rest of `.sessions/`:

- **Each decision the owner approves is appended at once,** when it is taken, not at the end; each line says whether it is the owner's choice or Claude's call.
- **The spec is written from it,** its part 1's key decisions first, and the ADR at the end with them.
- **Before a `/compact` or a `/session-handoff`,** Claude points to it, so the next context reads the decisions from the file instead of the summary.

### Opening prompts

A new session needs only a short prompt naming the stage and its document. The instructions (`AGENTS.md`, through the symlink `CLAUDE.md`), the memory and the skills load by themselves. The memory lives in `~/claude-config/memory/szop/`, a clone of the private configuration repository that `.claude/settings.json` names in `autoMemoryDirectory`; [the backup hook](../operations/claude-wsl.md#the-backup-hook) pulls it at a session's start and pushes it at its end.

| Move | Opening prompt | What the session reads first |
|---|---|---|
| Start | `/start-phase PH-NN` (or a topic) | the phase's entry in `docs/roadmap.md`, its issue and open-point issues, the requirements it delivers |
| Build, or any session after a handoff | `/session-handoff resume <branch>`, then a second line: the stage and the next step | the handoff file `.sessions/session-handoff/<branch>.md` (with `/` replaced by `-`), then the documents it lists under **Read first**: the spec, whose part 4 holds the state |
| Finish | `/finish-phase` | the branch's diff, the spec's part 4, `/phase-tracking`'s "Before opening the PR" |

A subagent-driven build also keeps superpowers' ledger in `.sessions/sdd/<plan>/`, outside git; its rulings and findings go into the spec's part 4 and each task's outcome into the task's **Record**, so the build can go on without it. The session that dispatches an implementer tells it to read `docs/specs/CLAUDE.md` and then its task's section, which names the places to read; the coordinator does not read them itself ([Who reads what](../specs/AGENTS.md#who-reads-what), [ADR 0090](../decisions/0090-spec-log-and-task-reads.md)). `/finish-phase` handles every finding itself, fixing, filing or dropping it, and lists them in part 4; only a finding past the line of the stops goes to the owner ([ADR 0087](../decisions/0087-autonomous-phases.md), decision 4).

### Restart or compact

- **With the owner in the conversation** (the start, the finish): when the context passes 150k, Claude reminds the owner to run `/compact` or `/session-handoff`, and a new session starts with `/session-handoff resume <branch>`. Before the spec exists, the handoff file holds the whole state; after, the spec's part 4 does. At the approval of part 1, a context of 60k or more gets the same reminder, so the build starts in a fresh session; below 60k it starts in the same one, if that one was started in the branch's worktree.
- **During a build:** no stop and no reminder; auto-compact at 200k is the net. A new session is fine whenever the last task was just committed and pushed.
- **Never in the middle of an edit** that is not committed: finish the step or the task first.

### Why 150–200k

A restart has a price, and so does a long session; the threshold sits where the two balance ([ADR 0061](../decisions/0061-token-usage-evaluations.md), decision 3). The figures come from the 46 main sessions of the first week with these habits ([Evaluation 2026-11-02](token-usage-evaluations.md#evaluation-2026-11-02)):

- a new session starts at about 53k of context: 27k of it, the system prompt and the tools, is already in the cache from other sessions, and 26k is written again;
- the context grows by about 2k per call;
- in its first 20 calls a session adds about 43k, part of it reading the spec, the plan and the code again.

A session of *n* calls pays for its growth on every call: call *i* reads about *i·g* more than the first, at 0.05 a token, so the growth costs about `0.025·g·n` per call on average. A restart costs *R* once, `R/n` per call. Their sum is lowest at `n = √(40R/g)`:

| A restart costs *R* | Cheapest session length | Context at the restart |
|---|---|---|
| about 53k units, the cache alone | about 33 calls | about 120k |
| about 100k units, with the documents read again | about 45 calls | about 145k |

The curve is flat around its lowest point. With the documents read again, and about 10k units a call for everything else, a restart at about 100k costs about 7% more per call (restarts too often), at 200k about 4% more, and at about 300k about 17% more. So 150–200k is at or close to the cheapest point; the saving came from cutting the sessions of 300k and more, not from the exact threshold. A lower one would save nothing and add hand-offs, which lose working state and take the owner's attention. The model assumes steady growth and leaves out what a hand-off costs in quality, so its numbers are an order of magnitude, not a measurement. A `/compact` costs more than a restart: it reads the whole context once and writes the summary as output.

### Remote Control

With Remote Control, a local session can be followed and driven from the phone or the web. `/clear` and `/compact` work from there, and the connection to the session stays. `/resume` works only in the local terminal, so a session to come back to from the phone is better compacted than ended.

## Reading the status line

The status line shows the context of the last call after its percentage of the window: `[#         ] 13% 131k`. The bar's fill is the percentage of the window (1M tokens for Opus 5.6); the color follows the tokens, by absolute thresholds ([ADR 0052](../decisions/0052-working-with-claude.md), decisions 3 and 7):

| Context | Color | What to do |
|---|---|---|
| below 150k | green | work on |
| 150–200k | yellow | with the owner in the conversation: finish the current task, then restart or `/compact`; during a build: go on |
| 200k | red | auto-compact steps in (the safety net of a build) |

The colors are absolute because a percentage of a 1M window says little: 50% is 500k, far past the point where calls become expensive.

The status line is a script outside the repository, `~/.claude/statusline-command.sh`, run by Claude Code through the `statusLine` setting with the session's state as JSON on its input. The tokens are the sum of the `context_window.current_usage` fields, and the color is chosen from them:

```bash
tok_in=$(parse "context_window.current_usage.input_tokens")
tok_create=$(parse "context_window.current_usage.cache_creation_input_tokens")
tok_read=$(parse "context_window.current_usage.cache_read_input_tokens")
tokens=""
if [ -n "$tok_in$tok_create$tok_read" ]; then
    tokens=$(( ${tok_in:-0} + ${tok_create:-0} + ${tok_read:-0} ))
fi
# …
    if [ -n "$tokens" ]; then
        if [ "$tokens" -gt 200000 ]; then
            color="$RED"
        elif [ "$tokens" -ge 150000 ]; then
            color="$YELLOW"
        else
            color="$GREEN"
        fi
        tok_str=$(printf ' %dk' $(( (tokens + 500) / 1000 )))
    fi
```

The tokens shown are rounded to the nearest thousand, so a context of 149.6k shows `150k` in green. The same script also writes [the usage log](#the-usage-log).

## Breaks and the cache

The prompt cache lives one hour on a subscription. After a longer pause, the next call finds nothing in the cache and writes the whole context again, at 2× the price of input: a session idle at 300k pays about 600k units for its first call back. In the audit, 73 such rebuilds cost 10.8% of the total.

So, before a break longer than an hour ([ADR 0052](../decisions/0052-working-with-claude.md), decision 5):

- finish the stage, so the next session starts new from its document; or
- note where the work stands (a commit, or a line in the spec's part 4) and end the session.

A build runs while the owner is away, so this applies to the start and the finish, when the owner is in the conversation.

A short session left idle costs little to rebuild; a long one costs a lot. That is one more reason to keep sessions short.

## Choosing models

**The coordinator** runs on Opus at high effort: it holds the phase together, and a wrong call there costs more than the tokens it saves. Effort is set per model in the user settings (`modelSettings`); higher effort means more thinking, which is billed as output.

**Subagents** run on the model the dispatch asks for. The spec's part 1 names the method and model of each group of tasks, proposed by Claude and approved by the owner ([ADR 0087](../decisions/0087-autonomous-phases.md), decisions 9 and 10):

- **Implementers, task reviews, small searches:** Sonnet 5.6, the default.
- **Small, well-defined tasks:** Haiku 5.5.
- **A task part 3 marks as hard** (a tricky design, a security-sensitive change), **the whole-branch review** when part 1 names it, **the second reader of a `critical` spec review:** Opus 5.6, named explicitly in the dispatch (`model: opus`).
- **An exceptional, hard case:** Fable 5.2, only when part 1 names it.
- **When an implementer on Sonnet fails a task twice:** retry it on Opus, and note it in part 4 and the PR's token usage section.

In the audit, 13 implementers on Opus cost 3.6% of the total, and 80 on Sonnet cost 4.0%. Moving implementers to Sonnet saves only a few percent, but it keeps the Opus share of the limit for the coordinator.

A subagent's model is chosen in this order, first match wins:

1. the `model` named in the dispatch;
2. the `model` in the agent's definition (`.claude/agents/*.md`);
3. the default subagent model, `CLAUDE_CODE_SUBAGENT_MODEL`, set to `sonnet` in the project's `.claude/settings.json`;
4. the coordinator's own model.

The default catches a dispatch that forgets the rule; the explicit `model: opus` still wins over it.

## Measuring

### The usage log

The status line appends a row to `~/.claude/usage-log.csv`, a comma-separated values (CSV) file, at most once a minute, whenever Claude Code passes it the rate-limit percentages:

```csv
timestamp,session_id,branch,model,five_hour_pct,seven_day_pct,context_tokens,five_hour_resets_at
2026-12-11T10:02:12Z,741bab66-14c3-4d6e-8ff4-826a30684841,docs/autonomous-phases-process,claude-opus-5-5,50,11,155554,2026-12-11T13:00:00Z
```

The timestamp and the reset time of the 5-hour window (`five_hour_resets_at`, added by [ADR 0087](../decisions/0087-autonomous-phases.md), decision 10, for the resume after a limit stop) are in Coordinated Universal Time (UTC); rows written before it have no reset time. The 5-hour and weekly percentages are the limit's own meter, which Claude Code shows but does not keep; the log ties them to a session and a branch. The minute between rows is shared by every open session, so when several sessions run at once, the log holds one row per minute from whichever refreshed first. A failure to write the log never breaks the status line.

### The report script

`scripts/token-usage.py` reads the transcripts of the repository it runs in, `~/.claude/projects/` plus the repository's root with every character other than a letter or digit replaced by `-` (`-home-claude-workspace-szop` in `Claude-Ubuntu`; the subagents' too) and the usage log, and prints a Markdown report. It needs only `python3`.

| Run | Reports |
|---|---|
| `python3 scripts/token-usage.py --phase PH-NN` | one phase: its main sessions and their subagents |
| `python3 scripts/token-usage.py --branch <name>` | the sessions on one branch, for work outside a phase |
| `python3 scripts/token-usage.py --since 2026-10-27 --until 2026-11-02` | a period, by date or by UTC timestamp (`--until 2026-10-26T21:37:47`); combines with `--phase` and `--branch` |
| `python3 scripts/token-usage.py --by-phase` | one row per phase: cost, main sessions, peak context, first and last call |
| `python3 scripts/token-usage.py` | everything in the transcripts |

`--projects` and `--usage-log` point it at another transcript directory or log. `--projects ~/claude-config/transcripts` reads the stripped copies the backup hook keeps, those of the earlier setups (`wsl`, `sandbox`) included, the same report on fewer bytes ([ADR 0076](../decisions/0076-docker-sandbox-setup-phase-details.md), decision 10). A call found in two transcripts, as after a resumed session, counts once, for the transcript first in path order. A main session belongs to the phase whose `ph-NN` branch it was on most often, and its subagents go with it; a session on no phase branch counts in the totals but in no phase. Each worktree has its own folder of transcripts, so run the script in the branch's worktree; once that is removed, add `--projects ~/.claude/projects`, which reads the folders of all of them. Sessions on another machine or in the cloud are in none of them, so a phase worked there is under-counted.

An example, for [PH-37](../roadmap.md#ph-37-two-tasks):

```markdown
Sessions: 1 main, 2 subagent transcripts · calls from 2026-10-21 to 2026-10-21

| Indicator | This selection | Baseline | Target |
|---|---|---|---|
| Phase cost in units | 3.3M | 6.7M | ≥25% lower |
| Median context per main-session call | 217k | 202k | below 120k |
| Share of main-session cost above 200k | 63% | 60% | below 20% |
| Peak context | 343k | 396k | below 200k (auto-compact) |
| Main sessions per phase | 1.0 | 2.0 | 3 or more |
| Cache rebuilds after idle, share of cost | 0.0% | 11% | lower |
| Opus share of implementer subagents' cost | — | 47% | near 0 |
| Weekly limit used during the phase | 0% | — | from the CSV, informational |

Notes:
- The usage log covers 0 of 1 main sessions.
```

The script stops with an error, naming the file and line, when a transcript lacks a field it needs, when a call's model has no price in `PRICES`, and when no session matches the phase or branch: a report of zeros would look like a saving.

### Reading the indicators

The baseline column holds the audit's values ([Baseline](../audits/2026-10-26-token-usage.md#baseline)), stored as constants in the script so that a later change to it cannot move them.

| Indicator | What it shows | When it is off |
|---|---|---|
| Phase cost in units | the result: what the phase cost against the median of the 18 complete baseline phases | a phase bigger than usual costs more; read it with the next rows |
| Median context per main-session call | whether sessions stayed short | the restarts did not happen, or happened late |
| Share of main-session cost above 200k | how much was spent where calls are expensive | a stage ran past red |
| Peak context | the longest a session got | a session ran into auto-compact |
| Main sessions per phase | whether the stages ran as sessions of their own | a phase ran in one session |
| Cache rebuilds after idle, share of cost | breaks taken with a session open | a long session was left idle |
| Opus share of implementer subagents' cost | whether implementers ran on Sonnet | a dispatch named Opus, or retries moved to Opus |
| Weekly limit used during the phase | the limit's own meter: the increases of the weekly percentage over the phase's rows, counted again from 0 after a reset | informational; the notes say when the log covers only part of the phase |

The first rows are leading indicators: they show whether the habits were followed before the weekly totals can move.

### The report in a phase PR

Before opening a phase's PR, Claude runs `python3 scripts/token-usage.py --branch <the phase branch>` and puts its output in the PR description under a "Token usage" heading ([ADR 0052](../decisions/0052-working-with-claude.md), decision 10). CI cannot do it: the transcripts live only on the machine that ran the sessions. A PR outside a phase leaves the section out, as the PR template says. The section also notes any implementer retried on Opus, and any part of the phase worked in the cloud or on another machine.

### The evaluation

Every few phases, the reports of the phases since the last evaluation, and of the whole period with the sessions outside phases, are compared with the baseline and with the targets of [ADR 0052](../decisions/0052-working-with-claude.md), decision 14 ([ADR 0061](../decisions/0061-token-usage-evaluations.md)):

- median context per main-session call below 120k;
- share of main-session cost above 200k below 20%;
- per-phase cost at least 25% below the baseline median;
- the owner not running out of the weekly limit before its reset.

The period counts because about a quarter of the cost is spent outside phases (ADRs, audits, tooling), which the per-phase reports do not see. [Token usage evaluations](token-usage-evaluations.md) holds the steps, each evaluation's findings, and the data file that collects the numbers for comparing and charting them. If the targets need to change, that is recorded in a new ADR.

The first evaluation, on 2026-11-02, met three targets: median context 107k, 2.9% of main-session cost above 200k, and the weekly limit at 75% with no reset. The per-phase cost was between the baseline median and 25% below it, depending on which phases count, so that target was left to the next evaluation. The second, on [2026-12-15](token-usage-evaluations.md#evaluation-2026-12-15), met the same three; the per-phase cost was 67% above the baseline median, and 24% above it per plan task.

## The settings involved

| Setting | Where | Value | Why |
|---|---|---|---|
| `autoCompactWindow` | user settings, `~/.claude/settings.json`, under `modelSettings` for `claude-opus-5-6` | `200000` | the safety net of a build, which does not stop for the context ([ADR 0087](../decisions/0087-autonomous-phases.md), decision 10, revisiting [ADR 0052](../decisions/0052-working-with-claude.md), decision 4) |
| `cleanupPeriodDays` | user settings, `~/.claude/settings.json` | `365` | the baseline and every report are computed from transcripts; the default of 30 days would delete them (decision 11) |
| `statusLine` | user settings, `~/.claude/settings.json` | `bash ~/.claude/statusline-command.sh` | runs the status line, which shows the context and writes the usage log, with the 5-hour reset time (decisions 7 and 8; ADR 0087, decision 10) |
| `CLAUDE_CODE_SUBAGENT_MODEL` | project settings, `.claude/settings.json`, under `env` | `sonnet` | a dispatch that names no model runs on Sonnet (decision 6; ADR 0087, decision 10); versioned, so it also applies in cloud sessions |

The user settings and the status line script are not in the repository; this guide is their record. `env` is read when a session starts, so a change to it applies from the next session.
