# ADR 0097 — Claude Code in its own WSL distribution

- **Status:** ✅ Accepted
- **Date:** 2026-12-23
- **Supersedes:** [ADR 0076](0076-docker-sandbox-setup-phase-details.md), decision 13 (where Claude works, see decision 1); [ADR 0005](0005-development-environment.md), decision 2 (the container runtime, see decision 4)
- **Refines:** [ADR 0075](0075-docker-sandbox-poc-phase-details.md), decision 5 (where Claude's code runs, see decision 1)
- **Revisits:** [ADR 0082](0082-remote-control-in-the-sandbox.md), decision 1 (the variables end with the image that set them, see decision 9)

## Context

Since [PH-49](../roadmap.md#ph-49-reproducible-docker-sandbox-setup) Claude Code worked on Szop in a Docker Sandbox (`sbx`). On 2026-12-20 it moved to a second WSL distribution, `Claude-Ubuntu`, and `sbx` was uninstalled. [PH-55](../roadmap.md#ph-55-remove-the-docker-sandbox) removes `sbx` from the repository.

**Problem:** no ADR recorded the move. ADR 0076, decision 13, still said that the sandbox is where Claude Code works, and the design of `Claude-Ubuntu` was only in its [runbook](../operations/claude-wsl.md#the-design).

**Problem:** `sbx` had costs, which the repository records: the end-to-end suite failed at random in it and mutation testing was estimated at 3 to 14 hours ([OP-152](https://github.com/luiki-dev/szop/issues/463)), Stryker brought it down several times ([ADR 0080](0080-sandbox-plugins-size-and-hosts.md), decision 2), and its kits, network policy and updates needed upkeep. The move itself was the owner's decision; which of these weighed most was not written down.

What the isolation must protect has not changed ([ADR 0075](0075-docker-sandbox-poc-phase-details.md), decision 3): after a malicious package or a prompt injection, Windows is not infected, the owner's cloud files are not reached, and the AWS and GitHub accounts are not taken over.

## Decisions

Decisions 1 to 7 were made with the move ([#553](https://github.com/luiki-dev/szop/pull/553)), after a pilot the owner ran; the owner merged them. The others are PH-55's.

| # | Decision | Options considered | Outcome |
|---|---|---|---|
| 1 | Where Claude Code works | The Docker Sandbox; a second user in the owner's distribution; a second distribution | **A second WSL distribution, `Claude-Ubuntu`, and nowhere else: the owner's `Ubuntu` has no Claude Code.** `wsl.conf` holds for a whole distribution, so only a second one can turn off the Windows drives and Windows programs while `Ubuntu` keeps them. In a shared one, any user can start a Windows program as the Windows user, with all of `C:`. The rule of ADR 0075, decision 5, goes on: a branch of Claude's is not run in `Ubuntu` before its diff is read, since there it runs with the owner's rights. |
| 2 | The user | The owner's user; a user with `sudo`; a user without | **`claude`, UID 1500, with no password and no `sudo`.** Root is reached only from Windows (`wsl.exe -u root`). Root in one distribution sees the disks of the others. |
| 3 | Docker for Claude | Docker Desktop's integration; Docker Engine with `claude` in the `docker` group; rootless mode | **Docker Engine in rootless mode.** Containers have only `claude`'s rights; the other two give root. |
| 4 | Docker for the owner | Docker Desktop, as in ADR 0005; Docker Engine in `Ubuntu` | **Docker Engine from apt in `Ubuntu`; Docker Desktop is uninstalled.** Docker Desktop puts a socket open to every user in `/mnt/wsl`, which every distribution sees. In the pilot `claude` read its settings through it, and the same API can change them, which leads to all of `C:`. The price is Docker Desktop's graphical view. |
| 5 | Working in it from Windows | VS Code's WSL extension; Remote-SSH | **Remote-SSH, to an SSH server on `127.0.0.1` that takes only `claude`'s key.** The WSL extension runs its files from `/mnt/c`, which is not mounted. |
| 6 | Files between Windows and `claude` | Windows' Explorer; VS Code | **VS Code, by dragging.** `\\wsl.localhost` answers only with `automount` on, which would give `claude` all of `C:`. |
| 7 | The network | A list of allowed hosts, as `sbx` had; no limits | **No limits.** `claude` also reaches the local network, Windows and what `Ubuntu` listens on, since the distributions share one network. |
| 8 | The tokens in reach | A proxy of our own with a list of hosts; accept the risk | **Accepted, and written into the [threat model](../architecture/threat-model.md#risks-accepted-on-purpose).** Any process of `claude` can read the token of `luiki-dev-claude` and Claude's login, which `sbx`'s proxy hid, and decision 7 lets it send them out. The token cannot merge into `main` or approve a deployment, and it expires. A proxy would rebuild part of `sbx`. Claude's recommendation; the owner chose it. |
| 9 | What goes on from the earlier ADRs | — | **From ADR 0076: decisions 5, 7, 10, 11 and 12** (the configuration repository, the machine account and `szop-ci-plan`, the stripped transcripts, which way trust flows, what is public), with `Claude-Ubuntu` in the sandbox's place. **From ADR 0080: decision 1** (the plugins come from the owner's settings). **From ADR 0082: decisions 4 and 5** (Remote Control at every start, auto-updates). **The rest ends with `sbx`:** ADR 0076's decisions 2 to 4, 6, 8, 9 and 14 to 16, ADR 0080's 2 to 5, and ADR 0082's 1 to 3. |
| 10 | The backup hook's scripts | Remove them with `sandbox/`; keep them | **Kept, with their tests, in `scripts/claude-backup/`,** since `Claude-Ubuntu` runs them at every session. Claude's recommendation; the owner chose it. |
| 11 | What stays of `sbx` in the repository | Delete its documents and link to a tag; archive them | **The runbook and the tool page move to `docs/archive/docker-sandbox/`** (the owner's choice, over Claude's proposal to delete them). **The tag `rip-sandbox` marks the last commit that has `sandbox/`,** so its files open with one link; it is for finding the old setup, not a way back. All 75 `sbx` permission rules leave `.claude/settings.json`; the `git`, `gh` and AWS rules stay. |
| 12 | Vite's development server | Every interface, as `sbx` needed; `localhost` | **`localhost` only.** The other shows the server to the local network. Claude's recommendation; the owner chose it. |

## Consequences

- **One boundary is weaker than `sbx`'s:** nothing limits what leaves, and the credentials are readable. What limits the damage is what the credentials can do: the rulesets on `main`, the owner's approval of deployments, and `claude-readonly` on AWS.
- **The setup is built by hand from the runbook,** not from source as `sbx` was. The owner chose not to check the runbook by a rebuild, so its first use for one is its test.
- **The installed backup hook is a copy.** After a change in `scripts/claude-backup/`, the owner copies the scripts to `~/.claude/hooks/` ([the backup hook](../operations/claude-wsl.md#the-backup-hook)).
- **Error reports and `/feedback` are no longer turned off:** `sbx`'s image set those variables, and `Claude-Ubuntu` does not.
- **[OP-184](https://github.com/luiki-dev/szop/issues/577) holds what is left for other projects:** their memory has no backup, and nothing guards `git push` outside Szop.
