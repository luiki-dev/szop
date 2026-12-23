# Log: PH-55 Remove the Docker Sandbox

Sections 4.1 to 4.3 of [the spec](../2026-12-23-PH-55-remove-docker-sandbox.md).

## 4.1 Decided alone

1. The spec's review (Sonnet 5.5) found one gap, corrected before the approval: `strip-transcripts.test.ts` finds `token-usage.py` by a path that the move breaks. Its two questions change nothing: the owner confirmed on 2026-12-23 that the runbook's steps 1 and 10 are done, and `localhost` resolves to `127.0.0.1` in `Claude-Ubuntu`, an address WSL already forwards to Windows for the SSH server. Task 2 now checks for that address.

## 4.2 Deviations

## 4.3 Findings
