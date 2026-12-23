# Log: PH-55 Remove the Docker Sandbox

Sections 4.1 to 4.3 of [the spec](../2026-12-23-PH-55-remove-docker-sandbox.md).

## 4.1 Decided alone

1. The spec's review (Sonnet 5.5) found one gap, corrected before the approval: `strip-transcripts.test.ts` finds `token-usage.py` by a path that the move breaks. Its two questions change nothing: the owner confirmed on 2026-12-23 that the runbook's steps 1 and 10 are done, and `localhost` resolves to `127.0.0.1` in `Claude-Ubuntu`, an address WSL already forwards to Windows for the SSH server. Task 2 now checks for that address.

## 4.2 Deviations

1. Six documents of task 4 linked to the two moved files, so they were changed in task 3's commit, to keep every commit's links whole.
2. The backup hook stages only `memory/`, `transcripts/`, `usage-log/` and `user/`, so it does not commit `README.md` of the configuration repository, as 2.7 assumed. The change is committed there by hand; the hook pushes the commit at the session's end.
3. The threat model's row of the compromised dependency names the credentials of `claude` too, which 2.5 did not list.

## 4.3 Findings
