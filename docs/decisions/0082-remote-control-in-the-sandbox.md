# ADR 0082 — Remote Control in the sandbox

- **Status:** ✅ Accepted
- **Date:** 2026-11-28
- **Refines:** [ADR 0076](0076-docker-sandbox-setup-phase-details.md), decision 8 (telemetry turned off by four variables in place of `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC`, `claude.remoteControl` on, two hosts allowed, see decisions 1 to 3)

## Context

The owner wanted to drive Claude Code's sessions in the Docker Sandbox (`sbx`) from a phone or a browser through Remote Control, in every session. Three things stopped it:

- **The image's `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1`**, set by ADR 0076, decision 8, to turn telemetry off at the source. It also turns off feature-flag fetching, and without the flags Claude Code offers no Remote Control: no `/remote-control`, no option in `/config`. Claude Code's documentation says so, and that `DISABLE_TELEMETRY` alone keeps Remote Control available since v2.1.283.
- **The proxy's credential injection.** With the variable unset, the session was created, but every request to `api.anthropic.com/v1/code/sessions/<id>/worker` got `403`: the proxy put the owner's login in place of the session's own token. `sbx` keeps that token since 0.53.0 when the host setting `claude.remoteControl` is on ([docker/sbx-releases#695](https://github.com/docker/sbx-releases/issues/695)). With `sbx` 0.54.1 and the setting on, Remote Control worked.
- **Hosts:** `claude.ai` and `code.claude.com` waited for approval.

## Decisions

| # | Decision | Options considered | Outcome |
|---|---|---|---|
| 1 | How Claude Code's telemetry stays off | Four variables in place of the catch-all; the catch-all removed, the network's deny rules alone; the catch-all kept and unset only in `claude-start` | **Four variables in the base layer's `ENV`: `DISABLE_TELEMETRY`, `DISABLE_ERROR_REPORTING`, `DISABLE_AUTOUPDATER` and `DISABLE_BUG_COMMAND`.** They keep off what the catch-all kept off and leave the feature flags on. The deny rules alone would let the metrics through to `api.anthropic.com`, which cannot be blocked, and unsetting the catch-all in `claude-start` does the same less visibly. Release notes, the PR status badge and the fast-mode check come back with the flags. `check-sandbox` checks telemetry and error reports off and both flag-stopping variables unset. Claude's recommendation; the owner chose it. |
| 2 | `sbx`'s side | — | **`claude.remoteControl` `true` in `sandbox/host/settings.sh`.** It is a host setting, so it holds for every sandbox. Claude also added `browser-intake-us5-datadoghq.com`, Claude Code's error-report host, to the deny rules beside the Datadog host already there. The owner asked for the setting; Claude added the host. |
| 3 | Hosts | — | **`claude.ai` and `code.claude.com` on 443 in the base layer** (`base.yaml`), since any project needs them: the claude.ai account Remote Control works through, and Claude Code's documentation, which Claude read to settle decision 1. The owner asked for them. |
| 4 | Remote Control in every session | `--remote-control` on demand; at every start | **At every start,** through `remoteControlAtStartup: true` in the owner's `user/settings.json`, already set. The owner's choice. |

## Consequences

- The base kit moves to 0.9.0; the variables and the hosts reach a sandbox at its next rebuild.
- Until then, the sandbox `szop` unsets the catch-all and sets the four variables in `/etc/sandbox-persistent.sh`, a change by hand lost at the rebuild. It covers a `claude` started from a shell (VS Code's terminal, `sbx exec`), not a session started by `sbx env run`. Until the rebuild, the sandbox still runs kit 0.8.0's `check-sandbox`, whose check "Claude Code's nonessential traffic off" fails after the hand fix, as expected. An environment file's `env` block would reach that one without a rebuild, but no other.
- The runbook also records `sbx` 0.54.1 as the last version proven, `sbx port` in place of the deprecated `sbx ports`, and `sbx setup ssh` run again after an update.
