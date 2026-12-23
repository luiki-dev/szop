# ADR 0098 — One agent setup for Claude Code, Codex and Antigravity, and a worktree per branch

- **Status:** ✅ Accepted
- **Date:** 2026-12-23
- **Extends:** [ADR 0015](0015-git-push-guard-hook.md), decision 1 (what the guard refuses, and for which tools); [ADR 0096](0096-push-hook-fails-closed.md), decision 1 (a guard that cannot run, in the other tools); [ADR 0059](0059-session-skills.md), decision 1 (where the skills are found)
- **Refines:** [ADR 0052](0052-working-with-claude.md), decision 6 (where the rule about models stands); [ADR 0033](0033-app-ready-for-the-cloud-details.md), decision 4 (what `pnpm db:reset` resets)
- **Supersedes:** [ADR 0009](0009-git-workflow.md), decision 5, and [ADR 0072](0072-phase-approach-per-phase.md), decision 4 (where a branch is worked on)

## Context

**Problem:** only Claude Code could work on Szop. The owner wants to give reviews and tasks to Codex and Antigravity too, and to let one of them go on with a build when Claude's limit is used up. Neither reads `CLAUDE.md`, `.claude/skills/`, the `deny` list of `.claude/settings.json` or its hooks, so both would work without Szop's rules and without a guard against a merge, a force push or a deploy.

**Problem:** two sessions at once got in each other's way. Both worked in the main checkout and could switch the other's branch, two test runs deleted each other's databases, and a new migration on one branch stopped the API of the other.

Neither tool is installed yet. What is decided for them here rests on their documentation of December 2026.

## Decisions

| # | Decision | Options considered | Outcome |
|---|---|---|---|
| 1 | Where the instructions stand | The other tools told to read `CLAUDE.md`; copies made by a generator; `AGENTS.md` alone; `AGENTS.md` with a symlink | **`AGENTS.md` is the real file, and `CLAUDE.md` beside it a symlink,** in the root and in the four folders with instructions. Codex and Antigravity read this name. With `AGENTS.md` alone, Claude Code did not load a folder's instructions when it opened a file there with `head` or wrote a new one; with the symlink it loads what it did before. The owner chose the name, Claude the symlink, after a trial in live sessions. |
| 2 | Rules for one tool | Everything in `AGENTS.md`; a file per tool | **What only Claude Code has (its models, its limits, its tool names) is in `.claude/rules/claude-code.md`.** `AGENTS.md` names the roles of the models, not the models. Claude. |
| 3 | Skills and rules | Moved to `.agents/`; two copies; symlinks | **They stay in `.claude/`, and `.agents/skills` and `.agents/rules` are symlinks to them.** Claude Code protects writes under `.claude/`, not under `.agents/`, so a move would have weakened a safeguard. Claude's proposal, approved by the owner. |
| 4 | The guard | One per tool; one shared, in `.agents/`; the present one for all | **`.claude/hooks/guard-git-push.ts` serves all three tools.** It recognizes each tool's input and answers in its format. It also refuses what so far only the `deny` list did: merging and reviewing a PR, starting a workflow, the `gh api` calls the list names, and the administrator's AWS profile; and each way to skip `pre-push`: `--no-verify`, `HUSKY=0`, another `core.hooksPath`, also when `git config` sets it for good. For Claude the `deny` list stays, so it has two independent guards. The owner's choice. |
| 5 | A guard that cannot run, in the other tools | Nothing; the hook's command turns the failure into a refusal | **The command does:** `\|\| exit 2` in `.codex/hooks.json`, a printed refusal in `.agents/hooks.json`. Both tools let a command run when a hook fails. A timeout is not covered. Claude. |
| 6 | A check that does not depend on a tool's hooks | None; a `pre-push` hook for everyone; for the machine account only | **`.husky/pre-push` refuses force pushes, deletions and tags when git's user is `luiki-dev-claude`.** Git runs it whichever tool pushes, also from a script. The owner's pushes are not touched. The owner's choice. |
| 7 | Several agents on one branch | A lock file; a rule | **One agent builds at a time; the one that takes over writes it into the spec first.** It is a rule, nothing enforces it. The owner's choice. |
| 8 | Where a branch is worked on | The main checkout, with a worktree on request (before); a worktree always | **Every branch has its own worktree,** made by `pnpm worktree:add` and removed by `pnpm worktree:remove`; the main checkout is the owner's. The command also makes the settings and the database, which was the cost that spoke against worktrees in ADR 0009. The owner's choice. |
| 9 | Containers and databases | Containers per worktree; shared containers with shared databases; shared containers with a database per worktree | **One set of containers, and in it a development database and test databases per worktree.** Containers per worktree would take about 1 GB of memory each and need other ports in the tests. `pnpm db:reset` therefore resets only its own database, where it used to remove the volume with everyone's. Claude's proposal, approved by the owner. |
| 10 | What cannot run twice at once | An error; other ports; waiting | **A second end-to-end run or image check waits for the first,** under a lock the system releases when its holder ends (`scripts/one-at-a-time.sh`). An image check refuses to start when another worktree left the same environment up, since it would replace what someone may be looking at (`scripts/refuse-foreign.sh`). A second `pnpm dev` stops with an error about the port, since the first may run for hours. Claude, after the owner's question. |

Compared in live sessions before and after the change: Claude Code loads the same instructions, lists the same skills and refuses everything it refused. The table is in [the spec's log](../specs/2026-12-23-universal-agents-shared-setup/2026-12-23-universal-agents-shared-setup.log.md).

## Consequences

- **Nothing is proven for Codex and Antigravity** until the checks of [the runbook](../operations/codex-and-antigravity.md#7-the-checks) pass. Until then only GitHub's rules surely hold for them, and `pre-push` in a checkout where `pnpm install` was run. Codex skips the repository's hooks until the owner trusts the project, and Antigravity probably does too.
- **The guard is still a seatbelt.** It does not see into scripts or the string of `eval`, and it now refuses a little more by mistake: a file or a commit message written through Bash with a line that starts with a refused command, and any command that names the administrator's profile.
- **A folder that gets its own `AGENTS.md` needs a `CLAUDE.md` symlink beside it.** A new skill or rule is visible to all three tools at once.
- **Links go to `AGENTS.md`:** on GitHub, an anchor does not work on a symlink's page.
- **What git ignores is lost with the worktree:** the handoffs and the brainstorm's files.
- **To see a branch in the main checkout,** the owner uses `git switch --detach origin/<branch>`, since git does not check out one branch in two places.
