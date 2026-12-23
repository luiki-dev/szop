# PH-55 Remove the Docker Sandbox

The spec of one roadmap phase: the Docker Sandbox (sbx) leaves the repository, and the documents describe the WSL distribution `Claude-Ubuntu`, where Claude Code works now. The rules for this file are in [`CLAUDE.md`](CLAUDE.md).

## Contents

- [1. For the owner](#1-for-the-owner)
- [2. Design](#2-design)
- [3. Plan and progress](#3-plan-and-progress)
- [4. Log](#4-log)

## 1. For the owner

### 1.1 Goal

Claude Code works in `Claude-Ubuntu`, but the repository still builds, tests and describes sbx, which is uninstalled. Anyone who checks the security boundary or sets up a machine reads about a setup that no longer exists. After this phase the repository holds one setup, the current one, and the runbook is written for creating `Claude-Ubuntu` again.

### 1.2 Scope

1. **In:** [PH-55](../roadmap.md#ph-55-remove-the-docker-sandbox) with its open points:
   1. The removal of `sandbox/`, `compose.sandbox.yaml`, the CI job `kits`, and what scripts and settings do only for sbx.
   2. [OP-178](https://github.com/luiki-dev/szop/issues/552): the living documents and the ADR.
   3. [OP-144](https://github.com/luiki-dev/szop/issues/430) (narrowing sbx's network) and [OP-146](https://github.com/luiki-dev/szop/issues/437) (sbx for other projects): ✖️ dropped. OP-146's two parts that also concern WSL go to a new open point: the memory of projects other than Szop has no backup, and nothing guards `git push` outside Szop.
   4. [OP-152](https://github.com/luiki-dev/szop/issues/463): closed; the mutation testing PH-18b skipped moves to [PH-29](../roadmap.md#ph-29-password-reset-and-change).
   5. [OP-147](https://github.com/luiki-dev/szop/issues/438): closed, Claude Code is out of `Ubuntu`.
2. **Out:** any change to how `Claude-Ubuntu` works; the documents of other sandboxes (SES, Stryker); the history (ADRs, audits, `docs/superpowers/`, earlier specs and roadmap entries), which keeps its words.

### 1.3 Key decisions

The numbers in brackets are the decisions in `.sessions/brainstorm/2026-12-23-PH-55-remove-docker-sandbox/`.

| # | Decision | Why | Rejected |
|---|---|---|---|
| 1 | The backup scripts and their tests stay, in `scripts/claude-backup/` (3) | `Claude-Ubuntu` uses them at every session | Removing them with `sandbox/` |
| 2 | The tag `rip-sandbox` marks the last commit that still has `sandbox/`; you push it (10, 15) | The files open under the tag with one link | The commit that removes them, as the roadmap said: they are already gone there |
| 3 | The sbx runbook and tool page move to `docs/archive/docker-sandbox/` (16) | Easy to find, and marked as frozen | Deleting them and linking to the tag |
| 4 | All 75 `sbx` rules (72 `deny`, 3 `ask`) leave `.claude/settings.json`; the `git`, `gh` and AWS rules stay as they are (13) | sbx is uninstalled, and `Claude-Ubuntu` runs no Windows program | Keeping them in case sbx returns |
| 5 | An accepted risk, written into the threat model: any process of the user `claude` can read the token of `luiki-dev-claude` and Claude's login, and nothing limits the network (14) | The token cannot merge into `main` or approve a deployment, and it expires | A proxy of our own with a list of hosts, which rebuilds part of sbx |
| 6 | The runbook is not checked, by a run or a read-through (17) | Your decision | Running its checks in the current distribution; a trial rebuild |
| 7 | Docker Desktop leaves the living documents; the setup guide describes Docker Engine in `Ubuntu` (19) | It is uninstalled, and its API would open Windows' files to `claude` | — |
| 8 | Vite's development server listens on `localhost` only (20) | Every interface was needed for sbx alone, and it shows the server to the local network | — |

### 1.4 Refinements against the conversation

1. **The backup script no longer knows the environment `sandbox`.** A name it does not know never writes `user/`, so an old hook setting cannot overwrite your settings.
2. **Section 14 of the setup guide becomes a link to the runbook.** It describes the backup hook for a Claude Code in `Ubuntu`, which is gone.
3. **The steps of the runbook are renumbered from 1,** since the first and the last go. Links to them are corrected, one in [ADR 0096](../decisions/0096-push-hook-fails-closed.md) included.
4. **Glossary:** the terms of sbx stay, marked as history, because the ADRs use them.

### 1.5 Acceptance criteria

1. **Requirements:** none; the app does not change.
2. **Outside the requirements:**
   1. Outside the history, "sbx", "Docker Sandbox" and "Docker Desktop" appear only where a document says that they are gone or must not come back.
   2. `pnpm check`, `pnpm test` and CI pass without the job `kits`.
   3. The backup's tests pass from the new place, and the hook copies for `claude-ubuntu` what it copies today.
   4. No relative link or anchor in `docs/` that works today is broken.
   5. The deny rules other than `sbx`'s are the same before and after.

### 1.6 How the owner validates

1. **Push the tag, before the merge:** `git tag rip-sandbox 5e0c5369 && git push origin rip-sandbox`, in `Ubuntu`. Claude may not push tags. The archived documents link to it.
2. **Read** the accepted risks in the [threat model](../architecture/threat-model.md#risks-accepted-on-purpose).
3. **After the merge:** copy the hook scripts again, with the command from the runbook; Claude gives it in the PR.
4. **AWS:** nothing. **Checked by hand:** nothing.

### 1.7 How it is built, time and risks

1. **Method and models:** 5 tasks, all natively in the main session: they are edits of the same documents and links, so a subagent would read everything again.
2. **Review level: `standard`:** the threat model and Claude's rules change, but no guard that is still in use.
3. **Mutation testing: no,** no logic is added.
4. **Time:** about 30 to 45 minutes to an open PR, most of it tests, reviews and CI; one 5-hour window. When it runs late, nothing is trimmed: the build stops after a task and goes on in the next window.
5. **Limits:** 🟢 on track: 41% of the week is used.
6. **Risks:**
   1. The runbook is not checked (decision 6), so a mistake in it would show only when you create the distribution again.
   2. The open PR #575 (T3 Code) changes the runbook too: whichever is merged second needs its links to the runbook's steps corrected.
   3. The automatic check of tool calls may refuse the edit of `.claude/settings.json`; then you get the command to run.
7. **Lenses:** cost: CI loses one job; data: the backup's repository keeps the statistics from sbx, which `token-usage.py` reads.

## 2. Design

### 2.1 The backup scripts

`git mv` from `sandbox/base/files/` to `scripts/claude-backup/`: `claude-backup.sh`, `claude-backup.test.ts`, `strip-transcripts.py`, `strip-transcripts.test.ts`, `fixtures/`. `vitest.config.ts` and `tsconfig.json` already take `scripts/**`, so their `sandbox/**` entries only go. `strip-transcripts.test.ts:33` finds `token-usage.py` by a relative path, which becomes `../token-usage.py`.

In `claude-backup.sh`: `CLAUDE_KIT_SETTINGS`, `kit_settings` and the comparison with the kit go, so `copy_user` writes `jq 'del(.hooks)'` of `settings.json`; only `claude-ubuntu` calls `copy_user`; `wsl` stays the default name, which never writes `user/`. The header comment says the same. The shebang, the lock, the conflict handling and the output lines do not change.

### 2.2 What goes

| Where | What |
|---|---|
| `sandbox/` | The rest of the folder |
| `compose.sandbox.yaml`, `scripts/check-prodlike.sh:12-16` | The file, and the branch on `$SANDBOX_NAME` |
| `.github/workflows/ci.yml` | The output `sandbox` and its detection, `sandbox\|` in the E2E pattern, the job `kits`, its line in `ci-ok`'s `needs` |
| `apps/web/vite.config.ts` | `host: true` and its comment |
| `commitlint.config.js`, `.github/ISSUE_TEMPLATE/bug.yml` | The scope and the area `sandbox` |
| `.claude/settings.json` | Every `ask` and `deny` rule whose command is `sbx`, `sbx.exe` or its full Windows path; an empty `ask` list goes too |
| `compose.yaml:64` | "Docker Desktop" in the comment becomes "Docker" |

### 2.3 The runbook, `docs/operations/claude-wsl.md`

1. The introduction no longer names sbx as what it replaces, except in one sentence that links to the archive.
2. "Progress", with the paragraph on the pilot, step 1 and step 10 go; steps 2 to 9 become 1 to 8, and every link to them follows.
3. A new section **"Before a rebuild"**, after "The design": what is lost with the distribution and has no copy elsewhere (unpushed branches and worktrees, `.sessions/`, the full transcripts, notes in `~/.claude/CLAUDE.md` below the import, the local database), the last session ended so its backup is pushed, the machine account's token at hand in the password manager; then `wsl --unregister Claude-Ubuntu` as **⚠️**, and `ssh-keygen -R "[127.0.0.1]:2201"` on Windows, since the new SSH server has another host key.
4. **Step 2 (Docker):** the part on Docker Desktop becomes one warning not to install it, with the reason in the design table; the commands for `Ubuntu` move to the setup guide's section 7.
5. **Step 5 (configuration):** the paths of `scripts/claude-backup/`; the plugin loop of `claude-setup.sh` written out as commands, without its `step` function; the sentences on sbx's kit go.
6. **"The backup hook",** a new section from the tool page's section of that name, for `claude-ubuntu`; the design table links to it.
7. **"Keeping the tools current"** gets a row: the hook scripts are copied again after a change in `scripts/claude-backup/`, with the `cp` and a `cmp` that shows whether they are current.
8. The design table: the owner's `Ubuntu` has no Claude Code; the row on the network says that no list of hosts limits what leaves and links to the threat model.

### 2.4 The archive

`docs/operations/docker-sandbox.md` and `docs/development/tools/docker-sandboxes.md` move with `git mv` to `docs/archive/docker-sandbox/`. Each gets one line under its title: archived by PH-55, the files it names are under the tag `rip-sandbox` (`https://github.com/luiki-dev/szop/tree/rip-sandbox/sandbox`), the current setup is the runbook. Their relative links are corrected, links into `sandbox/` point to the tag, and nothing else changes. `docs/archive/CLAUDE.md` lists the folder. No frozen document links to the two files (they name them as paths), so none is edited.

### 2.5 The threat model

1. **Actors:** the two Claude rows become one, Claude Code in `Claude-Ubuntu` as `luiki-dev-claude`. Entry points: `git push` and `gh` with the account's token, `aws` with `claude-readonly`, Remote Control, the SSH server on `127.0.0.1:2201`. What it reaches: what the machine account reaches today; every service on `Ubuntu`'s and Windows' `localhost` and on the local network; a port taken before its owner takes it; Windows' clipboard through WSLg. Guards: no `sudo`, no Windows drives or programs, rootless Docker, GitHub's rulesets and the `demo` reviewer, the deny rules and the push hook.
2. **Claude Code's configuration repository:** the flows of one environment, `claude-ubuntu`, both ways; hook scripts are copied by hand from reviewed `main`.
3. **Accepted risks:** the five on sbx go or change:
   1. New: tokens readable by any process of `claude`, with no limit on the network. A hostile npm package could send out the GitHub token, which can write to Szop and to `claude-config`, so also to Claude's memory. What limits it: no merge into `main`, no approval of `demo`, the token's expiry, pnpm's install-script allowlist.
   2. New: the shared network and the clipboard.
   3. Changed: Remote Control, the memory and `user/`, for `Claude-Ubuntu`.
   4. Changed: "The deny rules are the only guard" says that sessions use the machine account's token, not the owner's login.

### 2.6 The other living documents

- `docs/architecture/stack-overview.md`: section 24 becomes "Claude Code in its own WSL distribution": a distribution against a virtual machine (one kernel and one network shared), rootless Docker, Remote-SSH, a machine account.
- `docs/development/setup.md`: section 7 "Docker and the database" with Docker Engine for `Ubuntu`; the introduction sends the reader to the runbook for Claude's distribution; line 297; section 14 as in 1.4 point 2, its heading kept.
- `docs/development/`: `ci-cd.md` (the `kits` row, the detection, the E2E list), `git-workflow.md:140`, `github-settings.md` (lines 47, 144, 206 to 215, 254; the token goes in with `gh auth login --with-token`), `scripts.md` (26, 38), `testing.md` (57, 102, 112, 122), `working-with-claude.md` (102, 114, 239, 249).
- `docs/development/tools/`: `docker-compose.md`, `docker.md:112`, `mailpit.md:23`, `vite.md:25`.
- `docs/operations/demo-environment.md:342`: the administrator signs in in `Ubuntu`, out of Claude's reach, since each distribution has its own `~/.aws`. `.claude/skills/demo-check/SKILL.md:58` says the same.
- `docs/glossary.md`: the terms of sbx in the past tense; `README.md:54`; the root `CLAUDE.md`: the table's row for `docker-sandbox.md` becomes `claude-wsl.md`, updated when a step of `Claude-Ubuntu`'s setup or a script in `scripts/claude-backup/` changes.
- `docs/roadmap.md`: PH-55's **Delivers** and **Owner steps** as decided here; PH-29 gets the mutation testing of OP-152 under **Also**.

### 2.7 Outside the repository

In `~/claude-config`: `README.md` for `claude-ubuntu`, with `transcripts/sandbox/`, `usage-log/sandbox.csv` and the `wsl` ones named as history; the memory note `sbx-vs-sandbox-wording.md` says that sbx is gone and the word is for its history. The hook pushes them at the session's end.

### 2.8 The ADR

Written by `/finish-phase`, from the runbook's design table and 1.3. It supersedes [ADR 0076](../decisions/0076-docker-sandbox-setup-phase-details.md), decision 13, and says which of its other decisions end with sbx (2 to 4, 6, 8, 9, 14 to 16) and which go on in `Claude-Ubuntu` (5, 7, 10 to 12), and what stays of [ADR 0082](../decisions/0082-remote-control-in-the-sandbox.md) (Remote Control at every start, auto-updates). The living documents then link to it.

## 3. Plan and progress

✅ The owner approved part 1 on 2026-12-23. Order: tasks 1 to 5.

### 3.1 Review Focus

1. A hook still set to `CLAUDE_BACKUP_ENV=sandbox` runs the new script: `user/` is not written (task 1).
2. `settings.json` with a theme, a status line and `hooks`, backed up as `claude-ubuntu`: all but the hooks arrive (task 1).
3. A PR that changes only Markdown: `changes` still sets every output `ci-ok` and the jobs read (task 2).
4. A `deny` rule for `git`, `gh` or AWS lost with the `sbx` ones (task 2).
5. A link into the renumbered runbook that leads to another step, which a check for missing anchors does not see (task 3).

### 3.2 Rules for every task

- No commit uses the scope `sandbox`: task 2 removes it, and CI checks every commit of the PR with the final list.
- History is not edited, except the two links named in 1.4 point 3 and 2.4.
- **The link check:** a script in the scratchpad, not in the repository, lists every relative link and anchor in tracked `*.md` files that leads nowhere. Its output on `5e0c5369` is the baseline; tasks 3 and 4 end with no line that is not in it.

### 3.3 Tasks

### Task 1: the backup scripts move

- **Files:** Move the five of 2.1; Modify `scripts/claude-backup/claude-backup.sh`, `scripts/claude-backup/claude-backup.test.ts`, `scripts/claude-backup/strip-transcripts.test.ts:33`, `scripts/token-usage.test.ts:32`.
- **Interfaces:** produces the paths `scripts/claude-backup/claude-backup.sh` and `strip-transcripts.py`, used by task 3.
- [x] `git mv`, and the two paths, in `token-usage.test.ts` and `strip-transcripts.test.ts`; `pnpm test scripts` passes.
- [x] Tests: "never writes user/" runs for `wsl`, `sandbox` and `Claude-Ubuntu`; the test for sbx's kit goes and its checks of the status line, the themes and the transcripts' folder join the one for `claude-ubuntu`; "no credential" runs as `claude-ubuntu`; the summary comment follows. Run, see `sandbox` fail.
- [x] The script as 2.1 says; run, see it pass; `shellcheck scripts/claude-backup/claude-backup.sh`; commit `refactor(claude)`.
- **Method and model:** native, the main model: small.
- **Record:** `refactor(claude): move the backup scripts out of sandbox`; Opus 5.6; the `sandbox` case of "never writes user/" failed before the script changed; 37 tests in 3 files and `shellcheck` pass.

### Task 2: sbx leaves the code, CI and Claude's settings

- **Files:** Delete and Modify as the table in 2.2; Modify `vitest.config.ts`, `tsconfig.json`.
- [x] The table's rows, except `.claude/settings.json`; `pnpm check`, `pnpm check:workflows` and `pnpm test` pass; commit `chore(claude)`.
- [x] The detection step's shell run on two lists of files, one of Markdown only and one with `apps/web/vite.config.ts`: every output has a value, `true` where it should.
- [x] `pnpm dev`: `ss -ltn` shows port 5173 on `127.0.0.1` only (WSL forwards that address to Windows, as it does for the SSH server, but `::1` is not proven), and the page answers on `http://localhost:5173`.
- [x] `.claude/settings.json`: before and after, `jq '.permissions.deny'` without the entries that match `sbx` is the same list, and no entry matches `sbx`; commit `chore(claude)` on its own. If the edit is refused, it is not tried another way: it goes to 4.4 with the command for the owner.
- **Method and model:** native: one search drives it.
- **Record:** `chore(claude): remove the Docker Sandbox from the code and CI` and `chore(claude): drop the sbx permission rules`; Opus 5.6; `pnpm check` (2694 tests) and `pnpm check:workflows` pass; the detection step gives every output a value for Markdown only, `vite.config.ts`, a backup script, `ci.yml` and a push; Vite listens on `127.0.0.1:5173` only and answers 200 [OK] on `localhost`; the other 30 `deny` rules and the rest of the settings are the same. The edit of the settings was not refused.

### Task 3: the runbook, the archive and the setup guide

- **Files:** Modify `docs/operations/claude-wsl.md`, `docs/development/setup.md`, `docs/archive/CLAUDE.md`, `docs/decisions/0096-push-hook-fails-closed.md` (the link), `docs/development/tools/node-and-nvm.md` (its link, if it breaks); Move the two documents of 2.4.
- [x] The link check's baseline.
- [x] 2.3, 2.4, and `setup.md` of 2.6; each link into the runbook read against the step it means; the link check; commit `docs(claude)`.
- **Method and model:** native: the texts share their links.
- **Record:** the runbook has steps 1 to 8, "Before a rebuild" and "The backup hook"; each of the 23 links into it read against its step; `node-and-nvm.md`'s link did not break. The plugin loop tried without its two installing commands: it finds the five marketplaces and six plugins. `cmp` shows that the installed hook is still the old one, as expected before the merge. **Changed against the plan:** six documents of task 4 linked to the moved files, so `stack-overview.md` (section 24), `ci-cd.md`, `scripts.md`, `mailpit.md`, `working-with-claude.md` and `demo-environment.md` are done here; in the last one "The profile" now says that Claude's login is made in `Claude-Ubuntu`, not in the owner's terminal. The link check prints nothing beyond the baseline; Prettier passes.

### Task 4: the other living documents

- **Files:** Modify those of 2.5 and 2.6 that task 3 does not.
- [x] The threat model as 2.5; commit `docs(claude)`.
- [x] The rest of 2.6; `git grep -niE "sbx|docker sandbox|docker desktop|sandbox/"` outside the history, each line left with its reason under criterion 1.5 point 2.1; the link check; commit `docs(claude)`.
- **Method and model:** native, as task 3.
- **Record:** the threat model has one actor for Claude Code, the configuration repository's flows for one environment and the new accepted risks (commit `68bef375`), the rest of 2.6 follows. Beyond the plan's list: in the threat model, the row of the compromised dependency names `claude`'s credentials too. The mentions the search leaves, each with its reason: `stack-overview.md` (one sentence with the archive's link: it is gone), `setup.md` and `claude-wsl.md` (Docker Desktop must not come back; the introduction says what the distribution replaced), the glossary (terms of the ADRs, in the past), `roadmap.md` (this phase, and the finished PH-03 to PH-49). "Sandbox" elsewhere is SES's, Stryker's, or part of a link's address; `claude-wsl.md` and `working-with-claude.md` name the old backup folders. The link check prints nothing beyond the baseline; Prettier passes.

### Task 5: outside the repository, and the tracking

- **Files:** Modify `~/claude-config/README.md`, `~/claude-config/memory/szop/sbx-vs-sandbox-wording.md`, its line in `MEMORY.md`.
- [x] 2.7.
- [x] GitHub, by `/phase-tracking`: the new open point; [OP-144](https://github.com/luiki-dev/szop/issues/430) and [OP-146](https://github.com/luiki-dev/szop/issues/437) closed as not planned with the reason; PH-29's **Also** on [#58](https://github.com/luiki-dev/szop/issues/58) with the files OP-152 lists. OP-147, OP-152 and OP-178 close with the PR.
- [x] `pnpm check` and `pnpm test` on the final head; then `/finish-phase`.
- **Method and model:** native.
- **Record:** `README.md`, the memory note and its line in `MEMORY.md` committed in `~/claude-config` (`540c1c3`). GitHub: [OP-184](https://github.com/luiki-dev/szop/issues/577) filed (⬜ Backlog, no phase), OP-144 and OP-146 ✖️ dropped with the reason, PH-29's issue has the mutation testing with its files. The checks on the final head are `/finish-phase`'s.

## 4. Log

Sections 4.1 to 4.3 are in [the log](2026-12-23-PH-55-remove-docker-sandbox/2026-12-23-PH-55-remove-docker-sandbox.log.md).

### 4.4 Questions waiting for the owner

None.

### 4.5 The state at a limit stop

None.

### 4.6 Summary

**Delivered.** The repository holds one setup, the current one:

1. `sandbox/`, `compose.sandbox.yaml`, the CI job `kits` and all 75 `sbx` permission rules are gone.
2. The backup hook's scripts and tests are in `scripts/claude-backup/`.
3. The [runbook](../operations/claude-wsl.md) is written for creating `Claude-Ubuntu` again, with what to save first; the two documents about sbx are in the [archive](../archive/docker-sandbox/docker-sandbox.md).
4. The [threat model](../architecture/threat-model.md), the stack overview, the setup guide and the other living documents describe `Claude-Ubuntu` and Docker Engine.
5. On GitHub: [OP-144](https://github.com/luiki-dev/szop/issues/430) and [OP-146](https://github.com/luiki-dev/szop/issues/437) are ✖️ dropped, [OP-184](https://github.com/luiki-dev/szop/issues/577) is new, and PH-18b's mutation testing is in [PH-29](../roadmap.md#ph-29-password-reset-and-change).

The decisions are in [ADR 0097](../decisions/0097-claude-in-its-own-wsl-distribution.md). It says that your reason for leaving sbx is not written down anywhere; tell Claude if you want it there.

**Decided alone** ([log 4.1](2026-12-23-PH-55-remove-docker-sandbox/2026-12-23-PH-55-remove-docker-sandbox.log.md)): one gap in the spec, closed before your approval. The ADR also notes the change on ADR 0005 (Docker Desktop) and ADR 0075, which 2.8 did not list.

**Deviations** ([log 4.2](2026-12-23-PH-55-remove-docker-sandbox/2026-12-23-PH-55-remove-docker-sandbox.log.md)): six documents changed one task earlier; the README of `claude-config` is committed by hand, since the hook does not cover it; one more row of the threat model.

**Significant changes:**

1. `scripts/claude-backup/claude-backup.sh`: only `claude-ubuntu` writes `user/`; the environment `sandbox` is gone.
2. `.claude/settings.json`: only the `sbx` rules left it.
3. `.github/workflows/ci.yml`: no job `kits`.
4. `apps/web/vite.config.ts`: the development server listens on `localhost` only.
5. `docs/operations/claude-wsl.md`: the settings are merged without any hook from `user/`, and the usage log is brought back.
6. `docs/architecture/threat-model.md`: the actor, the accepted risks and the configuration repository.

**Findings** ([log 4.3](2026-12-23-PH-55-remove-docker-sandbox/2026-12-23-PH-55-remove-docker-sandbox.log.md)): the whole-branch review found nothing 🔴 Critical, three 🟠 Important and six ⚪ Minor; all nine are ✅ fixed. The Important ones were places where the documents promised more isolation than the steps gave.

**Hand checks:** none planned (1.6). Not checked: the runbook (decision 6), and that a browser on Windows opens the development server at `http://localhost:5173` now that it listens on `localhost` only.

**Waiting for the owner:**

1. Before the merge, in `Ubuntu`: `git tag rip-sandbox 5e0c5369 && git push origin rip-sandbox`.
2. Read the [accepted risks](../architecture/threat-model.md#risks-accepted-on-purpose), the new one about running Claude's branches in `Ubuntu` among them.
3. The merge; then, in `Claude-Ubuntu`: `cd ~/workspace/szop && git switch main && git pull && cp scripts/claude-backup/{claude-backup.sh,strip-transcripts.py} ~/.claude/hooks/`.

**Checks on the final head:** ✅ 2026-12-23 on `9b18ceb7`: `pnpm check` (2694 of 2694 unit tests) and `pnpm check:workflows`. The E2E tests ran on `7f004b25`: 399 passed, 60 skipped, none failed; after it only documents changed.

**Weekly limit:** 🟢 on track: 43% of the week was used at the last reading.
