# Token usage evaluations

Each evaluation checks how well the habits of [working with Claude](working-with-claude.md) keep the work within the weekly limit: the phases and the whole period since the last evaluation, against the baseline of the [token usage audit](../audits/2026-10-26-token-usage.md) and the targets of [ADR 0052](../decisions/0052-working-with-claude.md), decision 14. The rules are in [ADR 0061](../decisions/0061-token-usage-evaluations.md). This page holds each evaluation's findings, newest first; the numbers are in [`evaluations.csv`](../audits/token-usage/evaluations.csv), one row per phase and per period, so evaluations can be compared and charted.

## Contents

- [Running an evaluation](#running-an-evaluation)
- [The data file](#the-data-file)
  - [The weights](#the-weights)
- [Evaluation 2026-12-15](#evaluation-2026-12-15)
  - [Phases](#phases)
  - [The period](#the-period)
  - [Handoffs and auto-compacts in PH-26](#handoffs-and-auto-compacts-in-ph-26)
  - [Targets](#targets)
  - [Findings](#findings)
- [Evaluation 2026-11-02](#evaluation-2026-11-02)
  - [Phases](#phases-1)
  - [The period](#the-period-1)
  - [Targets](#targets-1)
  - [Findings](#findings-1)

## Running an evaluation

Every few phases, or when the weekly limit looks tight:

1. The period starts the day after the last evaluation's period ends. List the phases with calls in it: `python3 scripts/token-usage.py --by-phase`.
2. Run `python3 scripts/token-usage.py --phase PH-NN` for each of them, and `python3 scripts/token-usage.py --since <start> --until <end>` for the period.
3. Split the period's cost into phases and the rest: the sum of the phases' costs, against the period's total cost of all main sessions and their subagents. The script does not print the total yet, so it is computed from its `load_calls` function.
4. Read the weekly percentages of the period from `~/.claude/usage-log.csv`: where they start, where they end, and every reset.
5. Append the rows to `evaluations.csv` and add a section here, above the last one.

Check the model prices first: when `PRICES` in the script changes, `BASELINE` and every row of `evaluations.csv` have to be computed again.

## The data file

`docs/audits/token-usage/evaluations.csv` has one row per phase and one per period of each evaluation. The baseline is evaluation `2026-10-26-baseline`; its phases are the 18 complete phases of the audit, and its period row is recomputed over the same transcripts.

| Column | What it holds |
|---|---|
| `evaluation` | the evaluation's date, or `2026-10-26-baseline` |
| `scope` | `phase` or `period` |
| `id` | the phase ID, or the period's dates |
| `first_call`, `last_call` | the dates of the first and the last call |
| `cost_units` | the cost in units; for a period, all its sessions |
| `nonphase_units` | for a period, the cost of the sessions on no phase branch |
| `median_context` | the median context per main-session call, in tokens |
| `share_above_200k_pct` | the share of main-session cost spent above 200k of context |
| `peak_context` | the largest context of one call, in tokens |
| `main_sessions` | the number of main sessions |
| `idle_rebuild_pct` | the share of cost spent rebuilding the cache after an hour idle |
| `opus_implementer_pct` | the Opus share of the implementer subagents' cost; empty when there were none |
| `weekly_limit_pct` | the weekly limit used, in percentage points, from the usage log; empty before the log existed |
| `plan_tasks` | the number of tasks in the phase's plan; empty without a plan |
| `note` | anything the numbers do not say |

### The weights

The costs in `evaluations.csv` and on this page are in [cost units](working-with-claude.md#cost-units) at the list prices of 2026-12-15. Until that day the script used other weights: a cache write 1.25, a cache read 0.1, Sonnet 0.6× and Haiku 0.2× of Opus, and Fable 0. When the weights changed, every row, the baseline's too, was computed again from the same transcripts, so the evaluations still compare. The audit and the ADRs keep the figures of their day: the audit's 9.9M for the median phase is 6.7M here.

Every version of a model family counts at the price of its current model. Months with older versions are therefore in today's prices, not in what they cost then.

## Evaluation 2026-12-15

The period from 2026-11-02 to 2026-12-14. [ADR 0087](../decisions/0087-autonomous-phases.md), merged on 2026-12-11, changed the way of working inside it: PH-39 and PH-26 are the two autonomous phases. PH-26 is the bundle of PH-23, PH-24 and PH-26.

### Phases

One row per phase here, as there are 17.

| Phase | Cost in units | Median context | Cost above 200k | Peak context | Main sessions | Rebuilds after idle | Opus share of implementers | Weekly limit used | Plan tasks |
|---|---|---|---|---|---|---|---|---|---|
| PH-42 | 2.1M | 99k | 7.3% | 215k | 3 | 0% | — | 3% | — |
| PH-44 | 3.6M | 105k | 0% | 153k | 6 | 0% | 0% | 6% | 6 |
| PH-43 | 1.9M | 101k | 0% | 153k | 2 | 13.2% | — | 3% | — |
| PH-16C | 7.6M | 116k | 0% | 194k | 7 | 0% | 0% | 14% | 7 |
| PH-16D | 7.7M | 112k | 1.1% | 202k | 9 | 0% | 0% | 13% | 6 |
| PH-17 | 15.2M | 111k | 0% | 193k | 11 | 1.4% | 0% | 31% | 12 |
| PH-46 | 6.6M | 112k | 0% | 188k | 8 | 5.8% | — | 12% | — |
| PH-47 | 2.9M | 126k | 0% | 193k | 5 | 6.9% | — | 7% | — |
| PH-48 | 4.6M | 96k | 0% | 183k | 7 | 7.9% | — | 9% | — |
| PH-49 | 10.7M | 117k | 2.4% | 217k | 18 | 2.5% | — | 17% | 8 |
| PH-18A | 6.4M | 111k | 0% | 200k | 9 | 0% | — | — | 5 |
| PH-18B | 9.7M | 121k | 5.7% | 222k | 7 | 4.7% | 0% | — | 10 |
| PH-18C | 11.7M | 144k | 19.5% | 248k | 10 | 2.4% | 0% | 19% | 9 |
| PH-19 | 14.1M | 118k | 10.2% | 234k | 14 | 6.6% | 0% | 31% | 6 |
| PH-50 | 26.2M | 131k | 11.2% | 266k | 11 | 4.5% | 0% | 45% | 14 |
| PH-39 | 16.0M | 123k | 0% | 167k | 6 | 3.2% | 33.7% | 30% | 16 |
| PH-26 | 31.8M | 134k | 0% | 171k | 3 | 4.2% | 33.3% | 64% | 22 |
| Baseline | 6.7M | 202k | 60% | 396k | 2.0 | 10.8% | 47% | — | 6.5 |
| Target | at least 25% lower | below 120k | below 20% | below 300k | 3 or more | lower | near 0 | informational | — |

The weekly limit used is the sum of the rises in each session's log rows; phases 18A and 18B have no log, and 47, 49 and 18C miss some sessions.

### The period

| Indicator | 2026-11-02 to 2026-12-14 | Before ADR 0087, to 12-10 | After, from 12-11 |
|---|---|---|---|
| Cost in units, all sessions | 198.3M | 144.7M | 53.6M |
| Of which outside phases | 19.5M (10%) | 13.7M (9%) | 5.8M (11%) |
| Median context per main-session call | 117k | 114k | 130k |
| Share of main-session cost above 200k | 4.3% | 4.6% | 3.2% |
| Peak context | 266k | 266k | 248k |
| Main sessions | 174 | 159 | 15 |
| Cache rebuilds after idle, share of cost | 3.4% | 3.4% | 3.5% |
| Opus share of implementer subagents' cost | 14.5% | 0% | 33.4% |

The weekly limit's highest logged value is 88%, on 2026-11-08. Fable's 66 calls on 2026-12-10 cost 2.7M.

### Handoffs and auto-compacts in PH-26

The phase had 2 handoffs, 31 auto-compacts in its three main sessions and no manual `/compact`. Ten of its 68 subagents also compacted, 19 times in all.

| Indicator | After a handoff | After an auto-compact |
|---|---|---|
| Context of the first call | 63k and 64k | median 103k (91k to 116k) |
| Calls until the next auto-compact | 23 and 21 | median 11.5 (3 to 27) |
| Context after 8 calls | 121k and 100k, once the spec and the state are read | — |

### Targets

- ✅ **Median context per main-session call below 120k:** 117k over the period. Six of 17 phases are above it, both autonomous ones among them, and the median since ADR 0087 is 130k.
- ✅ **Share of main-session cost above 200k below 20%:** 4.3%. The highest phase is PH-18C, at 19.5%.
- ❌ **Per-phase cost at least 25% below the baseline median:** the median of the 12 planned phases is 11.2M, 67% higher. The plans are bigger too, but that explains only a part: per plan task the median is 1.28M against the baseline's 1.03M, 24% higher.
- ✅ **The weekly limit not running out before its reset:** no logged value reached 100%. The log has a gap from 2026-11-15 to 2026-11-26.

### Findings

- **An auto-compact frees less than it seems.** **Problem:** it is expected to make room, but the first call after it already holds about 103k, and the next one fires at about 170k. The summary is only about 39k; the rest is attached again each time: the system prompt and tools, the instructions (about 47,000 characters), the skill list (45,000) and the skills already loaded (28,000). So a main session has about 67k to work in. Writing that context to the cache after the 31 compacts cost 5.0M, 16% of the phase and 30% of its main sessions; the cost of generating the summaries is not in the transcripts.
- **Reading files in batches causes the series of compacts.** **Problem:** on 2026-12-13 five fired in 14 minutes and on 2026-12-14 five in 9 minutes (times 22:36 to 22:50 and 18:12 to 18:21 UTC), because calls with several Bash reads added 15k to 27k each.
- **To decide: how to give a main session more room.** (a) Recommended: shorten what is attached every time, starting with plugins and skills Szop does not use. (b) Give large reads in the spec and documentation work to a subagent that returns a summary. (c) Raise the auto-compact threshold, which makes every call after it dearer.
- **The autonomous phases cost about as much per task as the others.** PH-39 took 1.00M and PH-26 1.45M per plan task, against a median of 1.28M for the 12 planned phases. A bundle uses much more of one week, though: PH-26 took about 64 points of the weekly limit, where its spec estimated 40 to 50%.
- **The 5-hour limit set the length of the build.** PH-26's build took 21 hours, about 13 of them in four pauses that ended with the window's reset.
- **Subagents are about half of a big phase:** 15.3M of PH-26's 31.8M. Opus implementers are back at 33% of the implementers' cost, against a target near 0: the specs planned them for the hardest tasks.
- ✅ **The script is repaired.** It skipped the log rows with the newer eighth column, so its weekly figure for recent phases was wrong, and it stopped on an empty `.meta.json` file. It now reads both.
- ✅ **The cost weights follow the list prices again** ([The weights](#the-weights)). With the old ones this evaluation read differently in three places: the phase cost was 49% above the baseline's median and 9% above it per task, not 67% and 24%; the context rebuilt after auto-compacts was 8% of PH-26, not 16%; and subagents were 59% of it, not 48%.

## Evaluation 2026-11-02

The first evaluation, [OP-110](https://github.com/luiki-dev/szop/issues/298): the period from 2026-10-27 to 2026-11-01, the first week worked with the habits.

### Phases

| Indicator | PH-41 | PH-15A | PH-15B | PH-16A | PH-16B | Baseline | Target |
|---|---|---|---|---|---|---|---|
| Phase cost in units | 0.9M | 8.4M | 2.7M | 10.9M | 5.1M | 6.7M | at least 25% lower |
| Median context per main-session call | 110k | 107k | 92k | 124k | 116k | 202k | below 120k |
| Share of main-session cost above 200k | 0% | 1.9% | 0% | 7.7% | 0% | 60% | below 20% |
| Peak context | 146k | 209k | 156k | 232k | 157k | 396k | below 300k |
| Main sessions | 1 | 10 | 5 | 12 | 6 | 2.0 | 3 or more |
| Cache rebuilds after idle, share of cost | 0% | 3.3% | 0% | 1.7% | 4.8% | 10.8% | lower |
| Opus share of implementer subagents' cost | — | 0% | — | 0% | 0% | 47% | near 0 |
| Weekly limit used | 1% | 19% | 5% | 20% | 8% | — | informational |
| Plan tasks | — | 7 | 6 | 8 | 7 | 6.5 (median) | — |

PH-15A includes a 1.3M brainstorm on 2026-10-25, before the habits. PH-41 took the light path, without a plan.

### The period

| Indicator | 2026-10-27 to 2026-11-01 | Baseline period, up to 2026-10-26 |
|---|---|---|
| Cost in units, all sessions | 37.0M | 198.4M |
| Of which outside phases | 10.4M (28%) | 60.9M (31%) |
| Median context per main-session call | 107k | 198k |
| Share of main-session cost above 200k | 2.9% | 59% |
| Peak context | 232k | 700k |
| Cache rebuilds after idle, share of cost | 1.9% | 10.6% |
| Opus share of implementer subagents' cost | 0% | 47% |
| Weekly limit | from 11% to 75% in six days, no reset | ran out before its reset several weeks in a row |

The work outside phases: the security audit (3.01M), [ADR 0056](../decisions/0056-claude-code-tooling.md) (2.55M), [ADR 0054](../decisions/0054-leaner-documentation.md) (1.36M), sessions on `main` (1.36M), [ADR 0058](../decisions/0058-bug-reports.md) (0.78M) and [ADR 0059](../decisions/0059-session-skills.md) (0.84M).

### Targets

- ✅ **Median context per main-session call below 120k:** 107k over the period; four of five phases below it, PH-16A at 124k.
- ✅ **Share of main-session cost above 200k below 20%:** 2.9%, from 60%.
- ⏳ **Per-phase cost at least 25% below the baseline median:** depends on which phases count. The median of the four planned phases is 6.7M, the same as the baseline's; without PH-15A's brainstorm from before the habits, 6.1M, 9% lower; with PH-41, 5.1M, 25% lower. The plans have 6 to 8 tasks, like the baseline's, so the phases compare. Left to the next evaluation.
- ✅ **The weekly limit not running out before its reset:** 75% at the last row, with a quarter left.

### Findings

- **Short sessions work.** The median context fell by almost half, and the cost spent above 200k nearly disappeared. Implementers run on Sonnet.
- **Phase cost fell less than context.** Each new session starts at about 53k and spends about 43k in its first 20 calls reading the spec, the plan and the code again; PH-16A ran in 12 main sessions and cost the most. The [threshold analysis](working-with-claude.md#why-150200k) puts the threshold within about 4% of the cheapest point, so the remaining gap is not the threshold.
- **Over a quarter of the cost is outside phases,** as in the baseline. The per-phase reports do not see it; the period rows and the weekly limit do.
- **The weekly percentages in the log are approximate.** On some days the weekly percentage dips and comes back (23, 19, 23), with the 5-hour percentage jumping with it; the cause is not known, possibly a second account writing to the same log.
