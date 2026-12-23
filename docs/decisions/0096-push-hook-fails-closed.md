# ADR 0096 — The push hook blocks when it cannot run

- **Status:** ✅ Accepted
- **Date:** 2026-12-23
- **Refines:** [ADR 0015](0015-git-push-guard-hook.md), decision 2 (what happens when the hook cannot run)

## Context

**Problem:** the hook that guards `git push` protected nothing when it could not run. Claude Code blocks a command only on the hook's exit code 2. A missing `node` ends with 127 and a crash with 1, and after both Claude Code only reported a hook error and ran the command. The deny rules still caught the common forms, but not the ones the hook exists for, such as `git push origin :branch`, which deletes a remote branch.

**Problem:** a missing `node` is a likely case. nvm puts Node on the `PATH` in `~/.bashrc`, which only an interactive shell reads. A program that starts Claude Code without such a shell, for example a graphical interface over SSH, gives it no `node`. The owner is considering one (T3 Code), which is how this came up.

Claude Code has had a setting for this since 2.1.295: `"onFailure": "block"` on a hook.

## Decisions

| # | Decision | Options considered | Outcome |
|---|---|---|---|
| 1 | What a hook that cannot run does | Let the command through, as before; a shell wrapper that looks for `node` first; the hook rewritten in shell; `"onFailure": "block"` | **`"onFailure": "block"` on the push hook in `.claude/settings.json`.** It is one line and covers every failure: a missing `node`, a crash and a timeout. A wrapper would catch only the missing `node`, and a parser of git's options in shell was rejected in ADR 0015, decision 3. Claude's proposal, approved by the owner. <br>➕ **Extended by [ADR 0098](0098-agent-setup-shared-by-three-tools.md), decision 5:** in Codex and Antigravity the hook's command turns a failure into a refusal. |
| 2 | Which hooks | Every hook; the push hook only | **The push hook only.** `graphify-guard.ts` gives hints and protects nothing, so it stays silent when it fails ([ADR 0056](0056-claude-code-tooling.md), decision 5). Claude. |
| 3 | `node` where no interactive shell runs | The full path to Node in `settings.json`; nvm loaded in `~/.profile`; a link in `~/.local/bin` | **On the `Claude-Ubuntu` machine, a link `~/.local/bin/node` to nvm's Node 24** ([setup guide](../operations/claude-wsl.md#3-the-users-tools)). A full path holds a user name and a version, so it cannot be committed. Loading nvm in `~/.profile` runs its script in every login shell, only to put the same `node` on the `PATH`. Claude's proposal, approved by the owner. |

Tried in Claude Code 2.1.357 with a harmless `git log`: without `node`, and with a `node` that exits with 1, the command is refused and the message names the hook and the cause. With a working `node` it runs. With the old settings and no `node` it ran.

## Consequences

- **Without a working `node`, Claude cannot run any shell command in Szop,** not only a push: the hook sees every Bash call, and Claude Code cannot know which one the hook would have refused. The message says what is missing.
- **A mistake in the hook's own code stops Claude's shell too.** The owner, or Claude with its editing tools, repairs the file.
- **A Claude Code older than 2.1.295 does not have the setting,** so the old behavior is what to expect there.
- **The link helps login shells only,** since `~/.profile` is what puts `~/.local/bin` on the `PATH`. Claude started from a shell that is neither a login nor an interactive one still has no `node`; now that shows as a refusal, not as a missing guard.
- **The link needs a new target when Node is updated;** the setup guide's update step does it.
- **In a login shell the link comes before nvm's own folder on the `PATH`.** There `nvm current` says `system`, `nvm use <another version>` leaves `node` at version 24, and `npm install -g` installs for the Node the link points to. Szop uses only Node 24. A project that needs another version has to take this into account.
- **One gap stays:** on some Node versions, 23.11.1, 24.1.0 and 24.2.0 among those tried, `import.meta.main` is not set, so the hook ends with 0 without checking anything, and Claude Code sees no failure. `engines.node` (`>=24.12 <25`) rules these versions out.
