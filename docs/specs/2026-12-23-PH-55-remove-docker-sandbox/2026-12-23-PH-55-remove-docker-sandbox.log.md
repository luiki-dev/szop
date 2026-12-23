# Log: PH-55 Remove the Docker Sandbox

Sections 4.1 to 4.3 of [the spec](../2026-12-23-PH-55-remove-docker-sandbox.md).

## 4.1 Decided alone

1. The spec's review (Sonnet 5.5) found one gap, corrected before the approval: `strip-transcripts.test.ts` finds `token-usage.py` by a path that the move breaks. Its two questions change nothing: the owner confirmed on 2026-12-23 that the runbook's steps 1 and 10 are done, and `localhost` resolves to `127.0.0.1` in `Claude-Ubuntu`, an address WSL already forwards to Windows for the SSH server. Task 2 now checks for that address.

## 4.2 Deviations

1. Six documents of task 4 linked to the two moved files, so they were changed in task 3's commit, to keep every commit's links whole.
2. The backup hook stages only `memory/`, `transcripts/`, `usage-log/` and `user/`, so it does not commit `README.md` of the configuration repository, as 2.7 assumed. The change is committed there by hand; the hook pushes the commit at the session's end.
3. The threat model's row of the compromised dependency names the credentials of `claude` too, which 2.5 did not list.

## 4.3 Findings

The whole-branch review (Opus, on `7f004b25`) found nothing 🔴 Critical. All nine findings are ✅ fixed in `d5b020e4`:

1. 🟠 **A planted hook survived the setup.** The threat model says no hook comes from `user/`, but the runbook's `jq '. * {…}'` merges deeply, so a hook under another event than the two backup hooks stayed and would run in every session after a rebuild. The command now starts with `del(.hooks)`, checked on the owner's settings with a planted `PreToolUse`. The threat model also names the two paths that stay: the status line script and the plugins.
2. 🟠 **The AWS login could be the owner's.** The runbook said only "open the link on Windows". A normal browser window approves the login as the owner's own user, whose token can open the administrator's role too, and then lies in `claude`'s home. The step now says a private window, and what to do after `No access`.
3. 🟠 **The threat model did not say that a branch of Claude's runs with the owner's rights in `Ubuntu`,** though the owner applies `infra/base` from such branches. It is now among the accepted risks. The guard is not new: ADR 0075, decision 5, already asked to review a branch before running it.
4. ⚪ **"None of the owner's credentials" was untrue:** the claude.ai login is the owner's. Three places say so now.
5. ⚪ **A rebuild overwrote the usage log's backup** with a new, short one, though the setup guide promises that the statistics are kept. Step 5 brings the old log back first.
6. ⚪ **Two rows of the GitHub settings described Claude with the owner's credentials,** one of them as the reason for a security setting. Both give the reason that holds today.
7. ⚪ **"Kit" and "Workload" in the glossary were in the present tense,** unlike "Mixin".
8. ⚪ **The runbook explained commands marked "Ubuntu",** and none is left.
9. ⚪ **"Before a rebuild" checked Szop only,** though it warns about every project, and its last step deletes the disk. It now covers every project and worktree, and names hooks of the owner's own, which the backup leaves out.

What the reviewer set aside stays as it is. One of these is older than the branch: `docker.md` names `postgres:18.6` while Compose runs 18.7.
