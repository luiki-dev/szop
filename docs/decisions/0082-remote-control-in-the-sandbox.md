# ADR 0082 — Remote Control in the sandbox

- **Status:** ✅ Accepted
- **Date:** 2026-11-28
- **Refines:** [ADR 0076](0076-docker-sandbox-setup-phase-details.md), decision 8 (error reports and `/feedback` turned off by two variables in place of `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC`, telemetry and auto-updates back on, `claude.remoteControl` on, two hosts allowed, see decisions 1, 2, 3 and 5)

## Context

The owner wanted to drive Claude Code's sessions in the Docker Sandbox (`sbx`) from a phone or a browser through Remote Control, in every session. Four things stopped it:

- **The image's `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1`**, set by ADR 0076, decision 8, to turn telemetry off at the source. It also turns off feature-flag fetching, and without the flags Claude Code offers no Remote Control: no `/remote-control`, no option in `/config`. Claude Code's documentation says so, and that `DISABLE_TELEMETRY` alone keeps Remote Control available since v2.1.283. A fresh test sandbox showed otherwise: with `DISABLE_TELEMETRY` set, Claude Code 2.1.316 and 2.1.332 log "Remote Control requires feature-flag evaluation, which is disabled because DISABLE_TELEMETRY is set" and offer none. In `szop` it seemed to work only because flags fetched earlier were cached on disk.
- **The image's Claude Code version.** `sbx`'s image brings 2.1.316, and `DISABLE_AUTOUPDATER` kept it there. With the flags on, its Remote Control session never connected; after `claude update` to 2.1.332 it did.
- **The proxy's credential injection.** With the variable unset, the session was created, but every request to `api.anthropic.com/v1/code/sessions/<id>/worker` got `403`: the proxy put the owner's login in place of the session's own token. `sbx` keeps that token since 0.53.0 when the host setting `claude.remoteControl` is on ([docker/sbx-releases#695](https://github.com/docker/sbx-releases/issues/695)). With `sbx` 0.54.1 and the setting on, Remote Control worked.
- **Hosts:** `claude.ai` and `code.claude.com` waited for approval.

## Decisions

| # | Decision | Options considered | Outcome |
|---|---|---|---|
| 1 | What of Claude Code's nonessential traffic stays off | Two variables, telemetry on and the deny rules behind it; `DISABLE_TELEMETRY` kept, Remote Control only on demand (`env -u DISABLE_TELEMETRY claude --remote-control`); no Remote Control. Tried first and failed: four variables, `DISABLE_TELEMETRY` among them, which stops the flags too | **Two variables in the base layer's `ENV`: `DISABLE_ERROR_REPORTING` and `DISABLE_BUG_COMMAND`.** Every flag-stopping variable stays unset, so Remote Control works in every session. Usage metrics go to `api.anthropic.com`, which already receives every conversation, so the extra exposure is small; the Datadog hosts are denied by decision 2 (a `403` seen in the test). Release notes, the PR status badge and the fast-mode check come back with the flags. `check-sandbox` checks error reports off and `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC`, `CLAUDE_CODE_DISABLE_FEATURE_FLAGS` and `DISABLE_TELEMETRY` unset. Claude's recommendation; the owner chose it. <br>🔍 **Revisited by [ADR 0097](0097-claude-in-its-own-wsl-distribution.md), decision 9:** decisions 1 to 3 end with `sbx`; 4 and 5 go on in `Claude-Ubuntu`. |
| 2 | `sbx`'s side | — | **`claude.remoteControl` `true` in `sandbox/host/settings.sh`.** It is a host setting, so it holds for every sandbox. Claude also added `browser-intake-us5-datadoghq.com`, Claude Code's error-report host, to the deny rules beside the Datadog host already there. The owner asked for the setting; Claude added the host. |
| 3 | Hosts | — | **`claude.ai` and `code.claude.com` on 443 in the base layer** (`base.yaml`), since any project needs them: the claude.ai account Remote Control works through, and Claude Code's documentation, which Claude read to settle decision 1. The owner asked for them. |
| 4 | Remote Control in every session | `--remote-control` on demand; at every start | **At every start,** through `remoteControlAtStartup: true` in the owner's `user/settings.json`, already set. The owner's choice. |
| 5 | Claude Code's version | Auto-updates back on; `DISABLE_AUTOUPDATER` kept and `claude update` run once at creation; updating by hand after a rebuild | **Auto-updates back on: `DISABLE_AUTOUPDATER` is not set,** so Claude Code updates itself as on any install and Remote Control does not stay on a version too old to connect. The sandbox no longer keeps one version between rebuilds. Claude's recommendation; the owner chose it. |

## Consequences

- The base kit moves to 0.9.0; the variables and the hosts reach a sandbox at its next rebuild.
- Until then, the sandbox `szop` unsets the catch-all and sets the two variables in `/etc/sandbox-persistent.sh`, a change by hand lost at the rebuild. It covers a `claude` started from a shell (VS Code's terminal, `sbx exec`), not a session started by `sbx env run`. An environment file's `env` block would reach that one without a rebuild, but no other. Until the rebuild, the sandbox still runs kit 0.8.0's `check-sandbox`, whose check "Claude Code's nonessential traffic off" fails after the hand fix, as expected.
- Claude Code sends its usage metrics again, and tries Datadog, which the deny rules stop.
- The runbook also records `sbx` 0.54.1 as the last version proven, `sbx port` in place of the deprecated `sbx ports`, and `sbx setup ssh` run again after an update.
