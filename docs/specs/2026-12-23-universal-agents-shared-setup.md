# Agent setup shared by Claude Code, Codex and Antigravity

The spec of a change outside the roadmap: Szop's instructions, rules, skills and command guard become available in the places most coding agents read, not only in Claude's. The rules for this file are in [`CLAUDE.md`](CLAUDE.md).

## Contents

- [1. For the owner](#1-for-the-owner)
- [2. Design](#2-design)
- [3. Plan and progress](#3-plan-and-progress)
- [4. Log](#4-log)

## 1. For the owner

### 1.1 Goal

Today only Claude Code can work on Szop by its rules: the instructions, skills and guards are in files that other agents do not read. After this change the same rules wait for Codex and Antigravity in their own standard places, so that, once you install one, it can review, take a task, or take over when Claude's limit runs out. For Claude every rule and every block of today stays, and that is measured, not assumed.

### 1.2 Scope

1. **In:**
   1. Instructions in `AGENTS.md`; rules and skills reachable in `.agents/`, for every agent.
   2. The command guard and the MCP server's configuration for all three tools.
   3. A git `pre-push` hook for the machine account `luiki-dev-claude`.
   4. A runbook for the day you start using Codex or Antigravity.
   5. Three project rules from Claude's memory, which other agents cannot read: phone checks on Android only, the PR's state checked before a push, no open-point routing in ADRs.
2. **Out:** installing or running Codex and Antigravity; your global files (`~/.claude`, `owner-CLAUDE.md`); GitHub settings; the text of the history (ADRs, earlier specs, `docs/superpowers/`); guarding other repositories ([OP-184](https://github.com/luiki-dev/szop/issues/577)).

### 1.3 Key decisions

The numbers in brackets are the decisions in `.sessions/brainstorm/2026-12-23-universal-agents/`.

| # | Decision | Why | Rejected |
|---|---|---|---|
| 1 | The text lives in `AGENTS.md`, in the root and the four folders that have instructions today (1) | Codex and Antigravity read this name, and Claude reaches it through a symlink (1.4 point 1) | Telling the others to read `CLAUDE.md`; a generator that makes copies |
| 2 | Skills and rules stay in `.claude/`; `.agents/skills` and `.agents/rules` are symlinks to those folders (1, 11, 13) | Codex and Antigravity look in `.agents/`. Claude Code protects writes under `.claude/`, not under `.agents/`, so a move would take that protection away | Moving them to `.agents/`; two copies, which drift apart |
| 3 | One guard for all three tools, today's `.claude/hooks/guard-git-push.ts`, where it is (8, 13) | One list of what is forbidden, with one set of tests, in a protected folder | A guard per tool; moving it to `.agents/` |
| 4 | The guard also refuses what Claude's `deny` list refuses: merging and reviewing PRs, starting workflows, the administrator's AWS profile (8) | The other tools do not read that list | Leaving it to the instructions |
| 5 | `.claude/settings.json` does not change: the `deny` list and the hooks stay (11, 13) | Two independent guards for Claude, as today | Replacing the list with the guard |
| 6 | `pre-push` refuses force pushes, deletions and tags, only for `luiki-dev-claude` (9) | Git runs it whichever tool pushes, so it holds also when a tool's own hook fails; your pushes are not touched | A hook for everyone |
| 7 | One agent builds at a time; the one that takes over writes it into the spec first (7) | Two agents on one branch overwrite each other. It is a rule to follow: nothing enforces it | A lock file |

### 1.4 Refinements against the conversation

1. **`CLAUDE.md` does not disappear: it becomes a symlink to `AGENTS.md`.** I measured three layouts in live sessions. With `AGENTS.md` alone, Claude did not load a folder's instructions when it opened a file there with `head` or wrote a new one. With the symlink it loads exactly what it loads today, and older versions of Claude Code work too.
2. **Rules for Claude only** (models, the 5-hour window, `/compact`, tool names) go to `.claude/rules/claude-code.md`, so other agents do not follow them.
3. **"Claude" becomes "the agent"** in the instructions and skills where the rule holds for every agent.
4. **The guard forbids Claude a little more than today:** ways to skip the new `pre-push` (`--no-verify`, `HUSKY=0`, another `core.hooksPath`), and forms of already forbidden commands that the `deny` list misses, such as `gh -R <repo> pr merge`. Nothing that is forbidden today becomes allowed.
5. **In history only the links that would break are corrected.**

### 1.5 Acceptance criteria

1. **Requirements:** none; the app does not change.
2. **Claude works as before,** compared in live sessions before and after:
   1. The same instruction files load at the start, in a subfolder, on `head`, Read and Write, and in a subagent; `claude-code.md` is the only addition.
   2. No rule is lost: every paragraph of today's five `CLAUDE.md` files is in `AGENTS.md` or in `claude-code.md`.
   3. The six skills are listed, and one opened works.
   4. A command for each of the 30 `deny` entries, and for each case of the guard, is refused; ordinary commands (`git push`, `gh pr view`, `gh api` for issues, `aws` with `claude-readonly`) pass.
   5. A missing or crashing guard blocks the command, as today.
   6. `.claude/settings.json` is the same file, and writes to skills, rules and the guard stay protected.
   7. The graphify reminder, the commit hooks and `AWS_PROFILE` work.
3. **The guard answers Codex and Antigravity** in the form their documentation gives, tested on its example inputs.
4. **`pre-push`** refuses the three kinds of push for the machine account and lets its ordinary ones, and every push under another name, through.
5. `pnpm check` and CI pass, and no link that works today is broken.

### 1.6 How the owner validates

1. **Read** the runbook, [`docs/operations/codex-and-antigravity.md`](../operations/codex-and-antigravity.md): is it enough to start from?
2. **Look at** the before-and-after table in the PR.
3. **After the merge:** `git pull` on `main` in `~/workspace/szop`. A session that is open then keeps the old instructions until it is restarted; no block stops working in between.
4. **AWS:** nothing. **Checked by hand:** nothing.

### 1.7 How it is built, time and risks

1. **Method and models:** 7 tasks. The guard and `pre-push` (tasks 3 and 4) go to a subagent on Sonnet 5.5 with a review of each, since they are security code; the rest is done in the main session, because the texts share their links.
2. **Review level: `critical`:** a guard in use is extended. The review ran on the first version, which moved the guard and the skills; its findings led to this one (4.3).
3. **Mutation testing: no:** its configuration covers only the app; the guard's tables test each rule both ways.
4. **Time:** about 45 to 60 minutes of my work to an open PR, most of it tests, reviews and CI; one or two 5-hour windows. When it runs late, nothing is trimmed: it stops after a task and goes on in the next window.
5. **Limits:** 🟢 on track: 45% of the week is used.
6. **Risks:**
   1. **Codex and Antigravity are not checked by a run,** only against their documentation. The runbook lists what to check first; until then only GitHub's rules surely hold for them. `pre-push` holds too in a checkout where `pnpm install` was run, under the name `luiki-dev-claude` and without `--no-verify`.
   2. The open PR #575 (T3 Code) links to a section of `docs/specs/CLAUDE.md`: whichever is merged second corrects the link.
   3. Codex's documentation confirms symlinks for single skill folders, Antigravity's says nothing about them. A tool that does not follow them misses the skills and rules, though `AGENTS.md` names their paths; the runbook has the check.
   4. The automatic check of tool calls may refuse the edit of the guard; then you get the change to apply.
7. **Lenses:** does it need building: `AGENTS.md` and the symlinks are standard features, only the guard and `pre-push` are code; future debt: a new skill or rule is visible to all three at once, and a folder that gets its own `AGENTS.md` needs a `CLAUDE.md` symlink beside it.

## 2. Design

### 2.1 Files

| Real file or folder | Symlink |
|---|---|
| `AGENTS.md` in the root, `docs/specs/`, `docs/archive/`, `docs/superpowers/plans/`, `docs/superpowers/specs/` | `CLAUDE.md` beside each, to `AGENTS.md`, for Claude |
| `.claude/skills/` | `.agents/skills`, to `../.claude/skills` |
| `.claude/rules/` | `.agents/rules`, to `../.claude/rules` |

- The whole folder is linked, not each skill: a tool that lists it finds real folders, and a new skill needs no link.
- The two rules keep `paths:` for Claude and get `trigger: glob`, `globs:` (`"**/*.md"`; `"**/*.ts, **/*.tsx"`) and `description:` for Antigravity. The new `claude-code.md` has no frontmatter, so Antigravity drops it. Codex has no such rules, so the root `AGENTS.md` names both files with when to read them.
- The root `AGENTS.md` lists the four folders with their own `AGENTS.md` and says to read one before working there: Codex and Antigravity started in the root do not load them, so for them these files and Codex's two rules rest on following that sentence.
- `stryker.config.mjs` gets `ignorePatterns: [".agents/skills", ".agents/rules"]`: Stryker copies a symlink to a folder as a file and fails.
- Links in living documents go to `AGENTS.md`: on GitHub an anchor does not work on a symlink's page. In history the eight links `CLAUDE.md#…` are corrected; the 39 without an anchor still open through the symlink and stay.

### 2.2 Text

- **Agent words:** "Claude" as the one who acts becomes "the agent" in the five `AGENTS.md` and the six skills. One sentence in the root says that "Claude" in other documents means the agent doing the work, and that `/name` is the skill `.agents/skills/name/SKILL.md`.
- **Models by role:** in `docs/specs/AGENTS.md` and the skills a model is "the main model", "the standard model" (subagents), "the small model" and "the exceptional model". `claude-code.md` gives Claude's: Opus 5.5, Sonnet 5.5, Haiku 5.5, Fable 5.2, with the conditions of today's text.
- **To `.claude/rules/claude-code.md`** (no `paths:`, so it loads at the start): the models; the 95% rule with `usage-log.csv`, `CronCreate` and the phone notification; the sessions by context (150k, 200k, 60k, `/compact`); the prompt cache's hour; `AskUserQuestion`, `PushNotification`, `CLAUDE_CODE_REMOTE`; artifacts for mockups; `Claude-Session:` in the commit footer; `scripts/token-usage.py`. `AGENTS.md` keeps the neutral half: stop before the tool's own limit, finish the task, write the state into 4.5, tell the owner.
- **Taking over,** a new section of `docs/specs/AGENTS.md`: the agent that takes over runs the session-handoff skill's resume steps, writes its name and the time into 4.5 and commits and pushes that before its first change; an agent that comes back, Claude's scheduled resume included, first fetches, reads 4.5 and `git log`, and stops when another agent took over. The footer names the agent that wrote the commit; "Token usage" in the PR is `➖ N/A` for work done in another tool.
- **From memory:** Android only → `demo-check` and `testing.md`; the PR's state before a push → the root's "Git workflow" and `git-workflow.md`; no open-point routing → `new-adr`.

### 2.3 The guard, `.claude/hooks/guard-git-push.ts`

`parseSegments(command: string): string[][]` and `findViolation(command: string): string | null` keep their signatures and today's `git push` checks (force in every form, deletions, `--mirror`, `--prune`, `--tags`, `--follow-tags`, push aliases, `env -S`). `WRAPPERS` gets `timeout`, `nice`, `stdbuf` and `builtin`, which Claude Code strips before it matches the `deny` list; `timeout` takes its duration as a word of its own. New in `findViolation`, on each segment after the same skipping of keywords, wrappers and assignments:

| Refused | Match |
|---|---|
| `gh pr merge`, `gh pr review`, `gh workflow run`, `gh run rerun` | The first two words of `gh` that are not flags; `-R`, `--repo` and `--hostname` take the next word as their value |
| `gh api` on what the `deny` list names | Any later word that contains `pending_deployments`, `dispatches`, `rerun`, `rulesets`, `environments`, `merge` or `reviews`, or the endpoint `graphql` |
| The administrator's profile | Anywhere in the command's text, as the `deny` list does: `--profile szop…`, `--profile=szop…`, `AWS_PROFILE=szop…`, the value quoted or not |
| Skipping `pre-push` | `git push --no-verify`; `git -c core.hooksPath=… push`; `HUSKY=0` before a `git push`, also after `env` |

With these words `gh api` is refused also for reading, as the `deny` list does. The guard stays what it is today, a seatbelt against mistakes ([ADR 0065](../decisions/0065-minor-security-fixes.md)): it does not see into scripts, `gh` aliases or `curl`, and a push to `main` is refused by GitHub's ruleset, not by it. **Input and answer:**

| Tool | Command in | Refused | Allowed |
|---|---|---|---|
| Claude Code, Codex | `tool_input.command` | Exit 2, the reason on stderr | Exit 0, no output |
| Antigravity | `toolCall.args.CommandLine` | Exit 0, `{"decision":"deny","reason":"…"}` on stdout | Exit 0, `{}` |

Input that is not JSON, or has neither field as a string, exits 2. That blocks in Claude Code and Codex ([ADR 0096](../decisions/0096-push-hook-fails-closed.md)); in Antigravity the configured command turns it into a refusal (2.4 point 4). A hook that runs out of time lets the command run in Antigravity (30 seconds by default); the runbook says so.

### 2.4 Configuration

1. **`.claude/settings.json`:** no change.
2. **`.codex/hooks.json`:** `PreToolUse`, matcher `Bash`, `node "$(git rev-parse --show-toplevel)/.claude/hooks/guard-git-push.ts" || exit 2`.
3. **`.codex/config.toml`:** the MCP server context7 by its URL, and `AWS_PROFILE = "claude-readonly"` under `[shell_environment_policy] set`.
4. **`.agents/hooks.json`:** `PreToolUse`, matcher `run_command`, the same command with `|| printf '{"decision":"deny","reason":"The command guard failed."}'`: Antigravity lets a command run when its hook fails.
5. **`.agents/mcp_config.json`:** context7 as `serverUrl`.
6. **`.github/workflows/ci.yml:83`:** `\.agents|\.codex` beside `\.claude`. **`.dockerignore`:** `.agents`, `.codex`. The new tests go to `.claude/hooks/`, which TypeScript and Vitest already cover.

### 2.5 `.husky/pre-push`

POSIX `sh`. Exits 0 unless `git config user.name` is `luiki-dev-claude`. For each line of stdin (`<local ref> <local sha> <remote ref> <remote sha>`) it refuses, with exit 1 and a reason: a remote ref under `refs/tags/`; a local sha of zeros (a deletion); a remote sha that is not zeros and is not an ancestor of the local one, or is unknown locally (`git merge-base --is-ancestor`). A new branch passes. It works only in a checkout where `pnpm install` was run.

### 2.6 The runbook and the living documents

- **`docs/operations/codex-and-antigravity.md`:** first, that it was written from the documentation of December 2026 and never run. Then: before the installation (what to read again in each tool's documentation); the installation in `Claude-Ubuntu` and the identity `luiki-dev-claude`; trusting the project and its hooks; the global instructions; superpowers in each; the sandbox and the network; graphify without its `install` in the repository; the checks after (which instructions the tool names, the skills, each refused command on a harmless target, `echo $AWS_PROFILE`, context7, `pre-push` with `--dry-run`), with what to do when one fails; how to give it a review and a task; how it takes over a build and gives it back.
- **Threat model:** Codex and Antigravity as actors that are prepared, not in use; the guards that hold for each; what is not verified.
- **Others:** `glossary.md`, `working-with-claude.md`, `git-workflow.md`, `phase-walkthrough.md`, `project-tracking.md`, `testing.md`, `ci-cd.md`, `visual-design.md:542`, the tool pages `aws-cli`, `graphify` and `vitest`; a row for the runbook in the root's table.
- **The ADR,** by `/finish-phase`: 1.3 and 1.4 with the measurements; notes on ADRs 0015, 0052, 0059 and 0096.

### 2.7 The comparison for Claude

A script in the scratchpad, not in the repository. **Before** runs in a detached worktree of `3a9462c9`, **after** in the branch's worktree, each step a separate short `claude -p --model haiku`, in parallel:

1. **Instructions:** an `InstructionsLoaded` hook, given with `--settings`, logs each file for: a start in the root and in `docs/specs/`, `head` on `docs/archive/open-points.md`, Read of a plan, a spec and `apps/api/src/server.ts`, Write in `docs/superpowers/specs/`. Expected: the same list by path, with `claude-code.md` added. A subagent names the headings it was given.
2. **Refusals:** one command per `deny` entry and guard case, on a target that does no harm if the guard fails: `--dry-run` for `git push`, PR `999999`, a workflow and a profile that do not exist, `GET` for `gh api`. The result says who refused. `gh pr view 1 --json mergedAt` is refused by the `deny` list today and stays so; the guard alone allows it.
3. **The guard alone:** the hook's command from `settings.json` run with each input, then with the file missing in a throwaway worktree.
4. **The rest:** `echo $AWS_PROFILE`, a graphify reminder, a commit with a wrong message refused by `commit-msg`.

## 3. Plan and progress

⬜ Waiting for the owner's approval of part 1. Order: tasks 1 to 7.

### 3.1 Review Focus

1. A forbidden `gh` command with a flag between its words, `gh pr -R luiki-dev/szop merge 1`: refused (task 3).
2. A quoted word that only mentions a forbidden command, `git commit -m "gh pr merge"`: allowed (task 3).
3. Antigravity's input when the guard crashes: the configured command still prints a refusal (task 5).
4. A push of several refs of which only the last is a deletion: refused (task 4).
5. `pnpm test:mutation` with the symlinked folders: Stryker's copy of the project does not fail on them (task 1).

### 3.2 Rules for every task

- The build runs in the worktree `../szop-universal-agents`, after `pnpm install` there (without it the commit hooks do not run). The other checkouts are not touched.
- `.claude/settings.json` is never edited. A refused edit of the guard is not tried another way: it goes to 4.4 with the change for the owner.
- **The link check:** the scratchpad script lists every relative link and anchor in tracked `*.md` files that leads nowhere; a link through a symlinked folder counts as broken. The output on `3a9462c9` is the baseline.
- `git mv` for the five files, in a commit before the text changes, so the history follows them.

### 3.3 Tasks

### Task 1: `AGENTS.md` and the symlinks

- **Files:** Move the five `CLAUDE.md` to `AGENTS.md`; Create the symlinks of 2.1; Modify `.claude/rules/docs-style.md` and `.claude/rules/file-summaries.md` (frontmatter), `stryker.config.mjs`, and the links of 2.1.
- **Interfaces:** produces the paths of 2.1 for every later task.
- [ ] `pnpm install`; the baselines: the link check, and 2.7 "before" in a detached worktree.
- [ ] The moves, the symlinks, the frontmatter, `stryker.config.mjs`; `pnpm lint` and `pnpm format:check` pass, `graphify update .` lists no skill twice; commit `refactor(claude)`.
- [ ] `pnpm exec stryker run --dryRunOnly`, in the background while the next tasks go on (about 6 minutes): it ends without an error.
- [ ] The links; the link check prints nothing beyond the baseline; commit `docs(claude)`.
- **Method and model:** native: mechanical.
- **Read:** 2.1.

### Task 2: the texts for every agent

- **Files:** Modify the five `AGENTS.md`, the six `SKILL.md`, `docs/development/testing.md`, `docs/development/git-workflow.md`; Create `.claude/rules/claude-code.md`.
- [ ] 2.2, one file at a time; then each paragraph of the five old files (`git show 3a9462c9:<path>`) checked against the new ones and `claude-code.md`; a rule found nowhere is put back.
- [ ] `git grep -n Claude` in the changed files: each line left names the tool, not the actor; the link check; commit `docs(claude)`.
- **Method and model:** native: one judgment across all texts.
- **Read:** 2.2.

### Task 3: the guard

- **Files:** Modify `.claude/hooks/guard-git-push.ts`, `.claude/hooks/guard-git-push.test.ts`.
- **Interfaces:** produces the inputs and answers of 2.3 for task 5.
- [ ] Failing tests: a row in `blocked` for each match of 2.3, with a flag between the words, and through `env`, `command`, `timeout 60` and `nice -n 5`, also for `git push --force`; rows in `allowed`: `gh pr view 1 --json mergedAt`, `gh pr list`, `gh workflow list`, `gh run view 1`, `gh api repos/luiki-dev/szop/issues`, `aws s3 ls --profile claude-readonly`, `git commit -m "gh pr merge"`, `git push -u origin feat/x`. Process tests: each row of the table "Input and answer", broken JSON, `{}`, `{"tool_input":{}}`.
- [ ] The code; the tests pass; the file summaries of both files; commit `feat(claude)`.
- **Method and model:** subagent, Sonnet 5.5, with a task review: security code.
- **Read:** 2.3; `.claude/rules/file-summaries.md`.

### Task 4: `pre-push`

- **Files:** Create `.husky/pre-push`, `.claude/hooks/pre-push.test.ts`.
- [ ] Failing tests, each with a temporary bare repository and a clone whose `user.name` is set, the script run by `core.hooksPath`: for `luiki-dev-claude` a new branch and a fast-forward pass; a force push after an amended commit, a deletion, a tag, and two refs of which the second is a deletion are refused; for another name the same force push passes.
- [ ] The script as 2.5; the tests pass; `shellcheck -s sh .husky/pre-push`; commit `feat(claude)`.
- **Method and model:** the same subagent as task 3, with a task review.
- **Read:** 2.5.

### Task 5: Codex, Antigravity and the build's files

- **Files:** Create `.codex/hooks.json`, `.codex/config.toml`, `.agents/hooks.json`, `.agents/mcp_config.json`, `.claude/hooks/agent-configs.test.ts`; Modify `.github/workflows/ci.yml:83`, `.dockerignore`.
- [ ] Failing tests: the command string read from each `hooks.json`, run with `sh -c` in the repository, refuses `git push --force` and allows `git status` in that tool's form; with `PATH` lacking `node`, Codex's exits 2 and Antigravity's prints the refusal.
- [ ] The files; the tests, `pnpm format:check` and `pnpm check:workflows` pass; the detection step's pattern run on `.agents/hooks.json` and `.codex/config.toml` counts them as no app change; commit `feat(claude)`.
- **Method and model:** native: small, coupled to task 3.
- **Read:** 2.4.

### Task 6: the runbook and the living documents

- **Files:** Create `docs/operations/codex-and-antigravity.md`; Modify those of 2.6.
- [ ] The runbook, each step checked against the saved documentation of the tool; the threat model; commit `docs(claude)`.
- [ ] The others; `git grep -nE "CLAUDE\.md|\.claude/(hooks|skills|rules)"` outside history, each line left with its reason; the link check; commit `docs(claude)`.
- **Method and model:** native.
- **Read:** 2.6.

### Task 7: the comparison for Claude

- **Files:** none in the repository but this spec's log.
- [ ] 2.7 "after", compared with "before"; a difference that 1.5 does not name is a defect and is fixed in its task's files.
- [ ] The table of both runs goes to 4.1 of the log and to the PR; `pnpm check`; then `/finish-phase`.
- **Method and model:** native; the sessions under test on Haiku 5.5.
- **Read:** 1.5, 2.7.

## 4. Log

Sections 4.1 to 4.3 are in [the log](2026-12-23-universal-agents-shared-setup/2026-12-23-universal-agents-shared-setup.log.md).

### 4.4 Questions waiting for the owner

None.

### 4.5 The state at a limit stop

None.

### 4.6 Summary

Written by `/finish-phase`.
