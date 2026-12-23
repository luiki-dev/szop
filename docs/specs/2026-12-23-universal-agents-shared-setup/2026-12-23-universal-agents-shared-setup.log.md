# Log: Agent setup shared by Claude Code, Codex and Antigravity

Sections 4.1 to 4.3 of [the spec](../2026-12-23-universal-agents-shared-setup.md).

## 4.1 Decided alone

1. **Before the approval:** skills, rules and the guard stay in `.claude/`, with symlinks from `.agents/`, instead of moving there. Claude Code [protects writes under `.claude/`](https://code.claude.com/docs/en/permission-modes.md#protected-paths), not under `.agents/`, so the move would have weakened a safeguard. It also leaves `.claude/settings.json` unchanged.
2. **With the owner's worktree rule:** databases per worktree in the shared containers, `pnpm db:reset` limited to its own database, a script that makes and removes a worktree, and, after the owner's question, a lock that makes a second end-to-end run or image check wait (2.8). The rule alone would have let two sessions delete each other's test databases. Claude checked this addition alone; the spec's review ran before it.
3. **Task 5, `project_doc_max_bytes = 65536` in `.codex/config.toml`:** Codex reads at most 32 KiB of `AGENTS.md` files together and leaves out what comes after. The root file (16 KB), `docs/specs/AGENTS.md` (16 KB) and a global file are past that, so the rules for a build would be cut without a word.

## 4.2 Deviations

1. **2.7, one session per refused command:** the comparison gives nine commands to one Haiku session, in up to three rounds, and reads each refusal from the tool's result. About 40 single sessions would use the limits for the same evidence.

## 4.3 Findings

The spec's review (`critical`), 2026-12-23, on the version that moved the skills, the rules and the guard to `.agents/`. The version after it was checked by Claude alone.

1. ✅ 🟠 The guard, skills and rules would lose Claude Code's protection of `.claude/`: they stay there (4.1 point 1).
2. ✅ 🟠 Stryker copies a symlink to a folder as a file and fails: `ignorePatterns` and a dry run in task 1.
3. ✅ 🟠 The guard would miss `timeout 60 gh pr merge 1` and a profile inside `docker run -e` or `bash -c`, which the `deny` list refuses: 2.3.
4. ✅ 🟠 `HUSKY=0` and `core.hooksPath` skip `pre-push` as `--no-verify` does: the guard refuses all three (2.3).
5. ✅ 🟠 Moving the guard could block the building session's own Bash: nothing moves now.
6. ✅ ⚪ 1.4 point 4 called `--no-verify` the only new prohibition, but the guard also refuses forms the `deny` list misses: corrected.
7. ✅ ⚪ 2.7 expected `gh pr view 1 --json mergedAt` to pass, but the `deny` list refuses it today: corrected.
8. ✅ ⚪ Task 6's search missed `.claude/hooks/`: added.
9. ✅ ⚪ A reader of parts 1 and 2 alone found wording that promised more than the design gives (what holds for Codex and Antigravity before a run, what the guard does not see, the steps after the merge): corrected.
