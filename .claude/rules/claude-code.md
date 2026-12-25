# Rules for Claude Code only

`AGENTS.md` in the root and in the folders holds the rules for every agent; this file adds what only Claude Code has. Claude Code loads it at the start of a session. Another agent skips it.

## Models

The roles the instructions and skills name ([ADR 0087](../../docs/decisions/0087-autonomous-phases.md)):

| Role | Claude's model | Used for |
|---|---|---|
| The main model | Opus 5.6 | The brainstorm, the spec and coordinating the build; a subagent only with a reason, written in the spec's part 3 |
| The standard model | Sonnet 5.6 | Subagents |
| The small model | Haiku 5.5 | Small, well-defined tasks |
| The exceptional model | Fable 5.2 | Only an exceptional, hard case, named in the spec's part 1 |

## Limits

- **The Pro plan's limits come before the owner's time.** The numbers are in the last row of `~/.claude/usage-log.csv`: `five_hour_pct`, `five_hour_resets_at`, `seven_day_pct`.
- **The 5-hour window:** at about 95%, stop as [Limits](../../docs/specs/AGENTS.md#limits) says: finish the task, commit and push, write the state into 4.5. Then set a one-shot task (`CronCreate`) for the reset time plus 2 minutes whose prompt resumes from the spec, and send a phone notification (`PushNotification`) with that time. The scheduled resume first checks that no other agent took over ([Taking over](../../docs/specs/AGENTS.md#taking-over)). If the session does not survive, the owner resumes with `/session-handoff resume <branch>`.
- **Under T3 Code** (the session has `mcp__t3-code__` tools) the stop at 95% does not hold, since nothing writes the log there: work on, and T3 resumes the thread after the reset ([ADR 0101](../../docs/decisions/0101-t3-code.md), decision 5). After such a resume, first check that no other agent took over, and look at `git status` for the work left uncommitted.
- **The weekly limit:** the note in part 1 and in the summary, "🟢 on track" or "at this pace it runs out on <day>", comes from `seven_day_pct`; under T3 Code, where the log is not written, leave it out rather than take it from an old row.

## Sessions and context

- **Sessions by context, not by stage:** a new session when the context nears 150k tokens or the next step would cross it. When the owner is in the conversation, remind them at 150k to run `/compact` or `/session-handoff`, and at the approval of a spec when the context holds 60k or more: then the owner runs `/session-handoff` and the build starts in a fresh session; below 60k it goes on in the same one, if that one was started in the branch's worktree. Say in which folder to start the new session: the hooks are taken from there.
- **Into the branch's worktree:** after `pnpm worktree:add`, move the session with `EnterWorktree` and its `path`, never with a `name`, which would make another worktree under `.claude/worktrees/`.
- **During a build, no stop for the context:** auto-compact at 200k is the net and the spec holds the state.
- **Before a break longer than an hour with the owner in the conversation,** end the session or hand it off: the prompt cache lives one hour.
- **In the cloud** (`CLAUDE_CODE_REMOTE` is set) a local file does not survive the session: a handoff goes into the prompt, as the session-handoff skill says.

## Tools

- **Questions to the owner** that a skill asks as a choice go through `AskUserQuestion`; a phone notification is `PushNotification`.
- **Mockups** are published from their file as private artifacts titled `Szop - <spec-name> - <element>`, and the owner comments there; read the comments with the artifact tools. The publishing tools cannot place an artifact in a library folder: ask the owner to move it to `projects/szop/<spec-name>/` under Artifacts.
- **`.claude/rules/docs-style.md` and `file-summaries.md` load by themselves** when the Read, Edit or Write tool touches a file they cover. Bash does not load them: before writing such a file through Bash, read them.
- **Token usage in the PR of a phase:** the output of `python3 scripts/token-usage.py --branch <branch>`.

## Commits

A commit message ends with `Co-Authored-By: <the model that wrote the commit> <noreply@anthropic.com>` and the executing session's `Claude-Session:` line.
