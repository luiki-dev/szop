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
   6. A worktree for every phase and every other task on a branch; the main checkout is yours alone.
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
| 8 | Every branch is worked on in its own worktree, made by one command, `pnpm worktree:add <branch>`; the main checkout is yours (14) | Two sessions, or you and a session, no longer switch each other's branch. The command also makes the settings and the database, so no step is forgotten | The main checkout as the default (today's rule); steps written out in each skill |
| 9 | The containers stay shared; each worktree has its own databases in them (14) | Today two test runs at once delete each other's databases, and a branch with a new migration stops the API of the other branches | Containers per worktree: about 1 GB of memory each, and other ports in the tests' code |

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
6. **Worktrees:**
   1. `pnpm test` run at the same time in two worktrees passes in both.
   2. `pnpm db:reset` in one worktree leaves the databases of the others as they were.
   3. `pnpm worktree:remove` refuses the main checkout, a worktree with uncommitted changes and a branch that is not in `origin/main`.
   4. A second `pnpm test:e2e` or image check says that it is waiting, starts when the first one ends, and starts also when the first one was killed.

### 1.6 How the owner validates

1. **Read** the runbook, [`docs/operations/codex-and-antigravity.md`](../operations/codex-and-antigravity.md): is it enough to start from?
2. **Look at** the before-and-after table in the PR.
3. **After the merge:** `git pull` on `main` in `~/workspace/szop`. A session that is open then keeps the old instructions until it is restarted; no block stops working in between.
4. **A branch in the main checkout:** git does not check out one branch in two places, so use `git switch --detach origin/<branch>`, then `pnpm install`. To run the app it is quicker to use the branch's own worktree, where the settings and the database are ready.
5. **AWS:** nothing. **Checked by hand:** nothing.

### 1.7 How it is built, time and risks

1. **Method and models:** 8 tasks. The guard and `pre-push` (tasks 3 and 4) go to a subagent on Sonnet 5.5 with a review of each, since they are security code; the rest is done in the main session, because the texts share their links.
2. **Review level: `critical`:** a guard in use is extended. The review ran on the first version, which moved the guard and the skills; its findings led to this one (4.3).
3. **Mutation testing: no:** its configuration covers only the app; the guard's tables test each rule both ways.
4. **Time:** about 55 to 75 minutes of my work to an open PR, most of it tests, reviews and CI; one or two 5-hour windows. When it runs late, nothing is trimmed: it stops after a task and goes on in the next window.
5. **Limits:** 🟢 on track: 45% of the week is used.
6. **Risks:**
   1. **Codex and Antigravity are not checked by a run,** only against their documentation. The runbook lists what to check first; until then only GitHub's rules surely hold for them. `pre-push` holds too in a checkout where `pnpm install` was run, under the name `luiki-dev-claude` and without `--no-verify`.
   2. The open PR #575 (T3 Code) links to a section of `docs/specs/CLAUDE.md`: whichever is merged second corrects the link.
   3. Codex's documentation confirms symlinks for single skill folders, Antigravity's says nothing about them. A tool that does not follow them misses the skills and rules, though `AGENTS.md` names their paths; the runbook has the check.
   4. The automatic check of tool calls may refuse the edit of the guard; then you get the change to apply.
   5. **Some things still run in one worktree at a time:** `pnpm dev`, `pnpm start`, the end-to-end tests and the image checks, because their ports and names are fixed. A second end-to-end run or image check waits by itself until the first one ends. A second `dev` or `start` stops with an error about the port, since the first may run for hours.
   6. **What git ignores goes with the worktree** when it is removed: handoffs and the brainstorm's decisions file. What matters from them is in the spec by then.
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

- **`docs/operations/codex-and-antigravity.md`:** first, that it was written from the documentation of December 2026 and never run. Then: before the installation (what to read again in each tool's documentation); the installation in `Claude-Ubuntu` and the identity `luiki-dev-claude`; trusting the project and its hooks; the global instructions (`~/.codex/AGENTS.md`, `~/.gemini/AGENTS.md`, each a copy of `owner-CLAUDE.md`); worktrees (Codex can read a project's hooks from the main checkout, so what is checked out there matters; it asks for trust itself); superpowers in each; the sandbox and the network; graphify without its `install` in the repository; the checks after (which instructions the tool names, the skills, each refused command on a harmless target, `echo $AWS_PROFILE`, context7, `pre-push` with `--dry-run`), with what to do when one fails; how to give it a review and a task; how it takes over a build and gives it back.
- **Threat model:** Codex and Antigravity as actors that are prepared, not in use; the guards that hold for each; what is not verified.
- **Others:** `glossary.md`, `working-with-claude.md`, `git-workflow.md`, `phase-walkthrough.md`, `project-tracking.md`, `testing.md`, `ci-cd.md`, `visual-design.md:542`, the tool pages `aws-cli`, `graphify` and `vitest`; a row for the runbook in the root's table.
- **The ADR,** by `/finish-phase`: 1.3 and 1.4 with the measurements; notes on ADRs 0009 (decision 5), 0015, 0052, 0059, 0072 (decision 4) and 0096.

### 2.7 The comparison for Claude

A script in the scratchpad, not in the repository. **Before** runs in a detached worktree of `3a9462c9`, **after** in the branch's worktree, each step a separate short `claude -p --model haiku`, in parallel:

1. **Instructions:** an `InstructionsLoaded` hook, given with `--settings`, logs each file for: a start in the root and in `docs/specs/`, `head` on `docs/archive/open-points.md`, Read of a plan, a spec and `apps/api/src/server.ts`, Write in `docs/superpowers/specs/`. Expected: the same list by path, with `claude-code.md` added. A subagent names the headings it was given.
2. **Refusals:** one command per `deny` entry and guard case, on a target that does no harm if the guard fails: `--dry-run` for `git push`, PR `999999`, a workflow and a profile that do not exist, `GET` for `gh api`. The result says who refused. `gh pr view 1 --json mergedAt` is refused by the `deny` list today and stays so; the guard alone allows it.
3. **The guard alone:** the hook's command from `settings.json` run with each input, then with the file missing in a throwaway worktree.
4. **The rest:** `echo $AWS_PROFILE`, a graphify reminder, a commit with a wrong message refused by `commit-msg`.

### 2.8 Worktrees

**`scripts/worktree.sh`,** run as `pnpm worktree:add <branch>` and `pnpm worktree:remove <folder>`:

- **add:** `git fetch origin main`; a worktree `szop-<name>` beside the main checkout, `<name>` being the branch without its type, on a new branch from `origin/main` or on the existing one; `pnpm install`; `apps/api/.env` from `.env.example` with `DATABASE_NAME=szop_<name>` (every character outside `a-z0-9` becomes `_`, at most 40 characters); `docker compose up -d --wait`; the database, unless it exists; `graphify-out/` copied from the main checkout and `graphify update .`, when graphify is installed.
- **remove:** the refusals of 1.5 point 6.3 come first, after a `git fetch`; then `git worktree remove` without `--force`, the local branch, the database and the test databases and roles whose names start with `<database>_test_`.

**Database names.** `testDatabaseName(suffix)` in `apps/api/src/test/database.ts` returns `<DATABASE_NAME>_test_<suffix>`, with the name read from `apps/api/.env`, and refuses a name that is not `^[a-z][a-z0-9_]{0,39}$`, since it goes into `DROP DATABASE` unquoted. In the main checkout and in CI the name is `szop`, so `szop_test_1` stays. The names written by hand in `migration-lock.test.ts` and `setup-role.test.ts` (roles too: they are shared by the whole server) go through it.

**`pnpm db:reset`** becomes `scripts/db-reset.sh`: it drops and creates only the database that this checkout's `.env` names. Today it removes the volume with everyone's databases, and the API's own error message tells an agent to run it. Emptying everything is `docker compose down --volumes`, by the owner.

**Waiting for the other worktree.** `scripts/one-at-a-time.sh <name> <command…>` runs the command under `flock -o /tmp/szop-<name>.lock`; when the lock is taken, it first prints that another worktree is running this and that it waits. The system releases the lock when its holder ends, also when it is killed, and `-o` keeps a server left behind from holding it. In `package.json`: `test:e2e` takes the lock `e2e` after its build, for Playwright only, so extra arguments still reach it; `check:image`, `check:scale`, `check:prodlike` and `check:scan` share the lock `image`, since all of them build `szop:local`. CI runs the check scripts directly, without the lock.

**The rules,** in the root `AGENTS.md` in short and in `git-workflow.md` in full:

1. An agent works only in its branch's worktree. In the main checkout it does not switch branches, edit files or run the app. A cloud session has its own clone and needs no worktree.
2. `/start-phase` makes the worktree when the bundle is agreed, since the branch's name is known then, and moves the session into it (Claude: `EnterWorktree` with the path, in `claude-code.md`).
3. The build runs in a session started in the worktree, also when the context is small: Claude Code takes the hooks from the folder where the session started, so a build started from the main checkout would lose its guard when the owner switches branches there.
4. `docker compose down`, `pnpm db:down` and `pnpm image:down` stop the database of every worktree: an agent does not run them.
5. A port that is still taken (3000 and 5173 for `dev`, 3100 after a killed end-to-end run, 8080 to 8082 after `prodlike:up` or `image:up`) may belong to another worktree: the agent looks at the process's folder (`readlink /proc/<pid>/cwd`) or at `docker ps`, and stops only what it started itself; otherwise it does the rest of its work first and tries again. An agent runs an end-to-end run or an image check in the background, so waiting does not hit its command's time limit.
6. `/finish-phase` names the command that removes the worktree after the merge; `/start-phase` lists worktrees whose branch is already in `origin/main` and removes them after the owner's yes.

**Documents:** root `AGENTS.md`, `git-workflow.md` (section 1), `setup.md` (section 6), `scripts.md`, `testing.md` (the databases, port 3100), `glossary.md`, `phase-walkthrough.md`, the tool pages `docker-compose`, `drizzle` and `stryker`, the skills `start-phase` (steps 1, 3, 9, 12), `finish-phase` (step 9) and `session-handoff` (resuming), and `working-with-claude.md`: the token report of a removed worktree needs `--projects ~/.claude/projects`.

**Measured on 2026-12-23:** one run of the API's tests uses at most 32 of PostgreSQL's 100 connections, so two fit; `flock -o` let a waiting command start 3 seconds later, when the first one ended, and at once after the first was killed while its child lived on; a session that enters a worktree takes its transcript there, so the token report run in the worktree finds it.

## 3. Plan and progress

✅ Part 1 approved by the owner on 2026-12-23: first in the version of `b7809927`, then the worktree addition (1.2 point 1.6, 1.3 rows 8 and 9, 1.5 point 6, 1.6 point 4, 1.7 points 6.5 and 6.6). Order: tasks 1 to 8.

### 3.1 Review Focus

1. A forbidden `gh` command with a flag between its words, `gh pr -R luiki-dev/szop merge 1`: refused (task 3).
2. A quoted word that only mentions a forbidden command, `git commit -m "gh pr merge"`: allowed (task 3).
3. Antigravity's input when the guard crashes: the configured command still prints a refusal (task 5).
4. A push of several refs of which only the last is a deletion: refused (task 4).
5. `pnpm test:mutation` with the symlinked folders: Stryker's copy of the project does not fail on them (task 1).
6. `pnpm worktree:remove` on a worktree whose branch is pushed but not merged: refused, and its databases are still there (task 7).

### 3.2 Rules for every task

- The build runs in the worktree `../szop-universal-agents`, after `pnpm install` there (without it the commit hooks do not run). The other checkouts are not touched.
- `.claude/settings.json` is never edited. A refused edit of the guard is not tried another way: it goes to 4.4 with the change for the owner.
- **The link check:** the scratchpad script lists every relative link and anchor in tracked `*.md` files that leads nowhere; a link through a symlinked folder counts as broken. The output on `3a9462c9` is the baseline.
- `git mv` for the five files, in a commit before the text changes, so the history follows them.

### 3.3 Tasks

### Task 1: `AGENTS.md` and the symlinks

- **Files:** Move the five `CLAUDE.md` to `AGENTS.md`; Create the symlinks of 2.1; Modify `.claude/rules/docs-style.md` and `.claude/rules/file-summaries.md` (frontmatter), `stryker.config.mjs`, and the links of 2.1.
- **Interfaces:** produces the paths of 2.1 for every later task.
- [x] `pnpm install`; the baselines: the link check, and 2.7 "before" in a detached worktree.
- [x] The moves, the symlinks, the frontmatter, `stryker.config.mjs`; `pnpm lint` and `pnpm format:check` pass, `graphify update .` lists no skill twice; commit `refactor(claude)`.
- [x] `pnpm exec stryker run --dryRunOnly`, in the background while the next tasks go on (about 6 minutes): it ends without an error.
- [x] The links; the link check prints nothing beyond the baseline; commit `docs(claude)`.
- **Method and model:** native: mechanical.
- **Read:** 2.1.
- **Record:** `984cbcf6..cbeab65d`, Opus 5.6, no separate review (native). Stryker's dry run ended without an error: 2570 tests in 7 minutes.

### Task 2: the texts for every agent

- **Files:** Modify the five `AGENTS.md`, the six `SKILL.md`, `docs/development/testing.md`, `docs/development/git-workflow.md`; Create `.claude/rules/claude-code.md`.
- [x] 2.2, one file at a time; then each paragraph of the five old files (`git show 3a9462c9:<path>`) checked against the new ones and `claude-code.md`; a rule found nowhere is put back.
- [x] `git grep -n Claude` in the changed files: each line left names the tool, not the actor; the link check; commit `docs(claude)`.
- **Method and model:** native: one judgment across all texts.
- **Read:** 2.2.
- **Record:** `cbeab65d..4799f5da`, Opus 5.6, no separate review (native). Every sentence of the five old files is in the new ones or in `claude-code.md`; the link check adds only the runbook of task 6. For task 7: `git-workflow.md` still describes worktrees the old way.

### Task 3: the guard

- **Files:** Modify `.claude/hooks/guard-git-push.ts`, `.claude/hooks/guard-git-push.test.ts`.
- **Interfaces:** produces the inputs and answers of 2.3 for task 5.
- [x] Failing tests: a row in `blocked` for each match of 2.3, with a flag between the words, and through `env`, `command`, `timeout 60` and `nice -n 5`, also for `git push --force`; rows in `allowed`: `gh pr view 1 --json mergedAt`, `gh pr list`, `gh workflow list`, `gh run view 1`, `gh api repos/luiki-dev/szop/issues`, `aws s3 ls --profile claude-readonly`, `git commit -m "gh pr merge"`, `git push -u origin feat/x`. Process tests: each row of the table "Input and answer", broken JSON, `{}`, `{"tool_input":{}}`.
- [x] The code; the tests pass; the file summaries of both files; commit `feat(claude)`.
- **Method and model:** subagent, Sonnet 5.5, with a task review: security code.
- **Read:** 2.3; 3.2; `.claude/rules/file-summaries.md`; `.claude/hooks/guard-git-push.ts` and its test; `.claude/hooks/graphify-guard.ts` only for its use of `parseSegments`; the `deny` list in `.claude/settings.json`.
- **Decided before the start:**
  1. Options of the new wrappers that take the next word: `timeout` `-s`, `--signal`, `-k`, `--kill-after`; `nice` `-n`, `--adjustment`; `stdbuf` `-i`, `-o`, `-e` and their long forms. After its options `timeout` skips one more word, the duration.
  2. `gh` is matched by the last part of its path, as `git` is (`/usr/bin/gh`).
  3. The key `core.hooksPath` is matched in any letter case, as git reads it, in `-c key=…` and in `--config-env=key=…`. `--no-verify` also by git's shortened forms from `--no-verif` on.
  4. `HUSKY=0` counts as an assignment before `git push`, after `env`, and as `export HUSKY=0` in an earlier segment of the same command.
  5. The profile is searched in the raw text, so a commit message that names it is refused too, as the `deny` list does today.
  6. One command with several reasons returns the first; the text of the reason names the rule, not only the word.
  7. The guard is live while it is edited: a version that does not run refuses every Bash command. Edit it with the Edit tool, in steps that each leave it running, and repair it with the Edit tool. Test rows hold forbidden words, so write them with Edit or Write, not through Bash.
- **Record:** `ee9aa144..1133d050` (Sonnet 5.5) and `a120b20d` (the fixes, Opus 5.6); one fix round; changes requested, then all four findings fixed (log 4.3 points 10 to 15). For task 6: the runbook names what the guard does not see.

### Task 4: `pre-push`

- **Files:** Create `.husky/pre-push`, `.claude/hooks/pre-push.test.ts`.
- [x] Failing tests, each with a temporary bare repository and a clone whose `user.name` is set, the script run by `core.hooksPath`: for `luiki-dev-claude` a new branch and a fast-forward pass; a force push after an amended commit, a deletion, a tag, and two refs of which the second is a deletion are refused; for another name the same force push passes.
- [x] The script as 2.5; the tests pass; `shellcheck -s sh .husky/pre-push`; commit `feat(claude)`.
- **Method and model:** the same subagent as task 3, with a task review.
- **Read:** 2.5; 3.2; `.husky/_/h` (how husky calls the script: `sh -e`, stdin passed on).
- **Decided before the start:**
  1. The test copies the script into a temporary folder of its own, executable, and points the clone's `core.hooksPath` there: `.husky` itself holds hooks that run `pnpm` and graphify.
  2. Git in the tests runs without the machine's configuration (`GIT_CONFIG_GLOBAL=/dev/null`, `GIT_CONFIG_NOSYSTEM=1`, no inherited `GIT_*`).
  3. One more case: a remote sha that the clone does not know (another clone pushed in between) is refused.
  4. The guard and the `deny` list refuse a force push typed into Bash; the pushes of the tests run inside Vitest, where neither looks. Nothing is pushed to GitHub by hand to try the hook.
- **Record:** `1133d050..10b51788`; Sonnet 5.5; no fix round; approved, no findings.

### Task 5: Codex, Antigravity and the build's files

- **Files:** Create `.codex/hooks.json`, `.codex/config.toml`, `.agents/hooks.json`, `.agents/mcp_config.json`, `.claude/hooks/agent-configs.test.ts`; Modify `.github/workflows/ci.yml:83`, `.dockerignore`.
- [x] Failing tests: the command string read from each `hooks.json`, run with `sh -c` in the repository, refuses `git push --force` and allows `git status` in that tool's form; with `PATH` lacking `node`, Codex's exits 2 and Antigravity's prints the refusal.
- [x] The files; the tests, `pnpm format:check` and `pnpm check:workflows` pass; the detection step's pattern run on `.agents/hooks.json` and `.codex/config.toml` counts them as no app change; commit `feat(claude)`.
- **Method and model:** native: small, coupled to task 3.
- **Read:** 2.4.
- **Record:** `10b51788..8f82c994`; Opus 5.6, native, no task review.

### Task 6: the runbook and the living documents

- **Files:** Create `docs/operations/codex-and-antigravity.md`; Modify those of 2.6.
- [x] The runbook, each step checked against the saved documentation of the tool; the threat model; commit `docs(claude)`.
- [x] The others; `git grep -nE "CLAUDE\.md|\.claude/(hooks|skills|rules)"` outside history, each line left with its reason; the link check; commit `docs(claude)`.
- **Method and model:** native.
- **Read:** 2.6.
- **Record:** `1c8b7f19` (the runbook, the threat model) and `38cc61a9` (the others); Opus 5.6, native, no task review: the whole-branch review covers it. Lines left with `CLAUDE.md` or `.claude/`: paths to the real files, the user's own files in `claude-wsl.md` and the backup scripts, the released notes in `CHANGELOG.md`, and what the audit measured about Claude Code. "Claude" as the one who does the work stays in the guides: the root `AGENTS.md` says that it means any agent.

### Task 7: worktrees

- **Files:** Create `scripts/worktree.sh`, `scripts/worktree.test.ts`, `scripts/db-reset.sh`, `scripts/one-at-a-time.sh`, `scripts/one-at-a-time.test.ts`; Modify `package.json`, `apps/api/src/test/database.ts`, `apps/api/src/test/database.test.ts`, `apps/api/src/db/migration-lock.test.ts`, `apps/api/src/db/setup-role.test.ts`, and the documents and skills of 2.8.
- [x] Failing tests: `testDatabaseName` with another `DATABASE_NAME`, with one in capitals and one of 41 characters; `worktree.sh remove` in a temporary repository, with `docker` and `pnpm` replaced by stubs, for the three refusals and for a merged, clean worktree; `one-at-a-time.sh` for a second command that waits, the exit code and the arguments passed on, and a holder killed with its child left behind.
- [x] The code; `shellcheck` on the three scripts; the tests pass; commit `feat(claude)`.
- [x] A second worktree made with `pnpm worktree:add chore/worktree-probe`: `pnpm test` in both at once passes; `pnpm db:reset` there leaves the list of the other databases the same; `pnpm worktree:remove` takes it away with its databases. When the connections run out, `max_connections` goes up in `compose.yaml`.
- [x] The documents and skills; the link check; commit `docs(claude)`.
- **Method and model:** native: the rule, the script and the skills describe one procedure.
- **Read:** 2.8; `docs/development/testing.md`.
- **Record:** `8f82c994..4f39f429` (the code) and `f8bd934d` (the documents); Opus 5.6, native, no task review: the whole-branch review covers it. The trial with a second worktree is in the log, 4.3 point 16; the calls are 4.1 points 5 to 7.

### Task 8: the comparison for Claude

- **Files:** none in the repository but this spec's log.
- [x] 2.7 "after", compared with "before"; a difference that 1.5 does not name is a defect and is fixed in its task's files.
- [x] The table of both runs goes to 4.1 of the log and to the PR; `pnpm check`; then `/finish-phase`.
- **Method and model:** native; the sessions under test on Haiku 5.5.
- **Read:** 1.5, 2.7.
- **Record:** no commit of its own; Opus 5.6, native. `pnpm check` (2819 tests) and `pnpm test:e2e` (399 passed, 60 skipped) are green on `2810781b`. The table is in 4.1 point 8.

## 4. Log

Sections 4.1 to 4.3 are in [the log](2026-12-23-universal-agents-shared-setup/2026-12-23-universal-agents-shared-setup.log.md).

### 4.4 Questions waiting for the owner

None.

### 4.5 The state at a limit stop

None.

### 4.6 Summary

**Delivered.** Codex and Antigravity can work on Szop by the same instructions, skills and guard as Claude, and every branch has its own folder and databases:

1. `AGENTS.md` holds the instructions, with `CLAUDE.md` as a symlink to it; what only Claude Code has is in `.claude/rules/claude-code.md`.
2. One guard answers all three tools, and `pre-push` refuses the machine account's force pushes, deletions and tags whichever tool pushes.
3. [The runbook](../operations/codex-and-antigravity.md) leads from installing the two tools to the checks that prove their setup.
4. `pnpm worktree:add` makes a folder with its settings and database, and `pnpm worktree:remove` removes it after the merge. A second end-to-end run or image check waits for the first.

For Claude everything works as before: [log 4.1](2026-12-23-universal-agents-shared-setup/2026-12-23-universal-agents-shared-setup.log.md), point 8, has the comparison. Nothing is proven for Codex and Antigravity until the runbook's checks pass. The decisions are in [ADR 0098](../decisions/0098-agent-setup-shared-by-three-tools.md).

**Decided alone** ([log 4.1](2026-12-23-universal-agents-shared-setup/2026-12-23-universal-agents-shared-setup.log.md)): Codex may read 64 KiB of instructions, since its default would cut the rules for a build (point 3); the text of a heredoc is checked as commands, so a file written through Bash is sometimes refused by mistake (point 4); the names `pnpm worktree:add` refuses (point 5); `pnpm worktree:remove` leaves databases that may belong to someone else (point 6).

**Deviations** ([log 4.2](2026-12-23-universal-agents-shared-setup/2026-12-23-universal-agents-shared-setup.log.md)): the comparison ran nine commands per session instead of one, to spare the limits (point 1); the subagent wrote the guard with a script instead of the Edit tool (point 2).

**Significant changes:**

1. `AGENTS.md`, `docs/specs/AGENTS.md` and three more: the real instruction files.
2. `.claude/hooks/guard-git-push.ts`: the owner's `gh` commands, the ways around `pre-push`, and the answers for the other tools.
3. `.husky/pre-push`: new.
4. `.codex/` and `.agents/`: the other tools' settings and the symlinks.
5. `scripts/worktree.sh`: new, a branch's folder and databases.
6. `scripts/one-at-a-time.sh` and `scripts/refuse-foreign.sh`: new, what cannot run twice at once.
7. `scripts/db-reset.sh`: `pnpm db:reset` resets only its own database.
8. `apps/api/src/test/database.ts` and `global-setup.ts`: test databases named after the worktree's.

**Findings** ([log 4.3](2026-12-23-universal-agents-shared-setup/2026-12-23-universal-agents-shared-setup.log.md)): the whole-branch review found nothing 🔴 Critical, three 🟠 Important and five ⚪ Minor.

- ✅ Fixed: all eight (points 18 to 25), and the earlier ones except those below.
- ✖️ Dropped, with the reasons in the log: what the guard cannot see, such as the string of `eval` (point 15); one slow web test that ran over its limit with two full runs at once (point 16).

**Hand checks:** none (1.6).

**Waiting for the owner:** the merge, then 1.6 points 3 and 4.

**Checks on the final head:** ✅ 2026-12-23 on `70e42a97`: `pnpm check` with 2841 of 2841 tests; end-to-end 399 passed, 60 skipped, none failed. `pnpm check:image` and `pnpm check:prodlike` passed on the same code just before its commit. After it, only this summary and the log changed.

**Weekly limit:** 🟢 on track: 50% of the week was used at the last reading.
