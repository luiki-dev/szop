# Docker Sandboxes

**Archived by [PH-55](../../roadmap.md#ph-55-remove-the-docker-sandbox):** the Docker Sandbox is gone. The files this document names are under the tag [`rip-sandbox`](https://github.com/luiki-dev/szop/tree/rip-sandbox/sandbox); the current setup is the [Claude on WSL runbook](../../operations/claude-wsl.md).

Docker Sandboxes (`sbx`) runs an AI agent, here Claude Code, in a small virtual machine of its own, with a proxy between it and the network: the agent sees neither the Windows disk nor the owner's credentials, only placeholders the proxy swaps for the real values on the hosts allowed. [PH-48](../../roadmap.md#ph-48-docker-sandbox-proof-of-concept) proved Szop can be worked on that way ([ADR 0075](../../decisions/0075-docker-sandbox-poc-phase-details.md)); [PH-49](../../roadmap.md#ph-49-reproducible-docker-sandbox-setup) builds the sandbox from files in `sandbox/`, so it can be rebuilt in minutes ([ADR 0076](../../decisions/0076-docker-sandbox-setup-phase-details.md)). The steps to rebuild, use, update and give it up are in the [runbook](docker-sandbox.md).

## Contents

- [Why Szop uses it](#why-szop-uses-it)
- [Kits and environment files](#kits-and-environment-files)
- [The files in `sandbox/`](#the-files-in-sandbox)
- [The base layer](#the-base-layer)
- [Szop's layer](#szops-layer)
- [The host's settings](#the-hosts-settings)
- [The network policy](#the-network-policy)
- [The backup hook](#the-backup-hook)
- [Claude's `sbx` calls](#claudes-sbx-calls)
- [Installing and updating `sbx`](#installing-and-updating-sbx)

## Why Szop uses it

- **Claude in isolation:** [ADR 0075](../../decisions/0075-docker-sandbox-poc-phase-details.md). On WSL, Claude Code runs with the owner's rights, next to the owner's files and credentials; in a sandbox, a mistake or a hostile instruction reaches only a virtual machine whose loss is accepted.
- **Rebuilt from source:** [ADR 0076](../../decisions/0076-docker-sandbox-setup-phase-details.md), decisions 4 and 9. `sbx` is at `0.x` and some releases need a new sandbox, so the sandbox is described in files and rebuilt from them, not set up by hand.

## Kits and environment files

`sbx` builds a sandbox from two kinds of source. The format is defined in Docker's [sandbox-kit-spec](https://github.com/docker/sandbox-kit-spec) repository (kit format v3; `sbx` 0.45 or later).

- **A kit** is a YAML descriptor, whose first line `# syntax=docker/sandbox-kit:3` makes `docker buildx` build it, and an optional Dockerfile beside it with the same name. The descriptor lists **capabilities**: typed requests the host answers, such as the network hosts the kit needs (`network-policy@1`) or the commands it runs at create and at every start (`lifecycle@1`). A **workload** kit gives the base system and the agent; **mixins** add to it.
- **An environment file** (`*.sbxenv.yaml`) names the workload and the mixins, the sandbox's size, ports, secrets and host-side lifecycle commands. Several files given to `sbx env` merge in order, later ones winning.

Two rules of the format shape Szop's layers:

- **A mixin's Dockerfile builds an overlay** (`FROM scratch`), laid over a workload it has never seen. apt packages cannot travel in one, since they need the base's package database; they would have to be installed by a `lifecycle@1` install hook at create, as root. The base layer avoids apt altogether: each tool it adds is a self-contained release, downloaded and checked in a build stage and copied into the overlay. Szop's layer does the same; only Playwright installs its browsers' libraries with apt, at `claude-setup` ([below](#szops-layer)).
- **A mixin cannot set the start command** (`ENTRYPOINT`, `CMD`); the workload owns it. The environment file's `entrypoint` and `cmd` can replace it.

## The files in `sandbox/`

| File | What it is |
|---|---|
| `sandbox/README.md` | What is in `sandbox/`, and a pointer to the runbook |
| `sandbox/host/settings.sh` | The host's `sbx` settings and global network policy; run by the owner from WSL or PowerShell ([below](#the-hosts-settings)) |
| `sandbox/base/base.yaml` | The base layer's descriptor: a mixin on Docker's Claude Code workload that names nothing of Szop. Its args (`gitName`, `gitEmail`, `configRepo`, `timeZone`), the hosts every project needs (GitHub's, the npm registry, `mcp.context7.com` and `clerk.context7.com`, its sign-in, `claude.ai` and `code.claude.com`, Claude Code's documentation), an install hook that writes the args to `/etc/claude-base.env` and the aliases `claude` and `ll` to `/etc/bash.bashrc`, makes bash the login shell of `agent` (the workload's is `sh`, which an SSH session such as VS Code's terminal starts and which never reads `/etc/bash.bashrc`), sets the time zone, and the VS Code server's `telemetry.telemetryLevel` `off` ([below](#the-base-layer)) |
| `sandbox/base/base.dockerfile` | The base layer's overlay: Node 24, the AWS CLI, jq and lazydocker (a terminal UI for Docker) as self-contained releases, their versions pinned and the checksums of Node, jq and lazydocker checked; the time zones' files (`/usr/share/zoneinfo`, from Debian's `tzdata` in the build stage); the scripts of `sandbox/base/files/` in `/usr/local/share/claude-base/`, with `claude-setup`, `claude-start` and `check-sandbox` linked in `/usr/local/bin`; `DISABLE_ERROR_REPORTING` and `DISABLE_BUG_COMMAND` set to `1`, and `BRAINSTORM_PORT=61935` |
| `sandbox/base/base.sbxenv.yaml` | The base environment file: the workload `docker/sbx-kit-claude`, its version pinned, the base layer with its args (the machine account's name and noreply address, `luiki-dev/claude-config`, the time zone `Europe/Warsaw`), `claude-start` as the entrypoint, port 61935 published, 12 CPUs and `12g` of memory |
| `sandbox/base/files/claude-setup.sh` | `claude-setup`: the one-time setup the owner runs after giving the GitHub token; it ends by running each project layer's script in `/usr/local/share/claude-setup.d/` ([below](#the-base-layer)) |
| `sandbox/base/files/claude-start.sh` | `claude-start`: the one way Claude starts, through the entrypoint and the `claude` alias ([below](#the-base-layer)) |
| `sandbox/base/files/settings-fragment.json` | What the base layer adds to Claude's settings: auto mode, `~/claude-config` as an additional working directory, the owner's status line, the `Stop` hook that prints the time of each reply, and the backup hook at `SessionStart` and `SessionEnd` |
| `sandbox/base/files/sandbox-notes.md` | What Claude must know in a sandbox (the visual companion's port, the proxy, the placeholders, AWS, the checks, lasting environment variables, git, and which section of Docker's guidance to read when), imported into the kit's `CLAUDE.md` |
| `sandbox/base/files/check-sandbox.sh` | `check-sandbox`: the isolation checks, run after a rebuild and after an update of `sbx`; prints each result and exits non-zero naming the checks that failed |
| `sandbox/base/files/strip-transcripts.py` | Copies Claude Code's transcripts with only the fields `scripts/token-usage.py` reads ([below](#the-backup-hook)) |
| `sandbox/base/files/claude-backup.sh` | The backup hook, run at every session's start and end, on WSL and in the sandbox ([below](#the-backup-hook)) |
| `sandbox/szop/szop.yaml` | Szop's layer's descriptor: a mixin laid over the base layer. Its hosts: `playwright.download.prss.microsoft.com` (Playwright's other CDNs are in `balanced`), `registry.terraform.io` and `releases.hashicorp.com` (`terraform init` and its providers), and `szop.dzwoniec.com` on 443 and 80 (the demo, for checks against it), and an install hook that points apt at `https://deb.debian.org` ([below](#szops-layer)) |
| `sandbox/szop/szop.dockerfile` | Szop's layer's overlay: the tools of `pnpm check:*` (uv, actionlint, Terraform, TFLint, Trivy, zizmor, graphify), their versions those of [the setup guide](../../development/setup.md), checksums checked; pnpm through Corepack; `check-szop` linked in `/usr/local/bin`; `szop-setup.sh` in `/usr/local/share/claude-setup.d/` |
| `sandbox/szop/szop.sbxenv.yaml` | Szop's environment file, given after the base one: `SANDBOX_PROJECT_DIR` `/home/agent/workspace/szop`, and the ports 5173 (the dev server), 8443 and 8082 (the production-like environment), 8025 (Mailpit's web UI) |
| `sandbox/szop/files/szop-setup.sh` | Szop's part of `claude-setup` ([below](#szops-layer)) |
| `sandbox/szop/files/check-szop.sh` | `check-szop`: the push hook blocks a branch deletion, and `pnpm check` passes; run beside `check-sandbox` |
| `compose.sandbox.yaml` | At the repository's root: publishes the production-like environment's nginx on `0.0.0.0`, which `sbx`'s ports need ([below](#szops-layer)) |

## The base layer

The base layer gives any project worked on with Claude Code in a sandbox what it needs ([ADR 0076](../../decisions/0076-docker-sandbox-setup-phase-details.md), decision 4, and "Settled while building"). It is set up in two steps, since the machine account's token reaches the sandbox only after it is created (`sbx secret set github --sandbox <name>`):

1. **At create**, the kit builds the overlay, the install hook writes `/etc/claude-base.env` (git's identity and the configuration repository, from the environment file's args) and the aliases (`claude`, and `ll` for `ls -la`), runs `ldconfig` and sets the time zone, and the VS Code server's settings file is written. The workload is built on a Docker Hardened Image, which ships no loader cache (`/etc/ld.so.cache`); VS Code's server looks for `libstdc++` with `ldconfig -p` and refused to start without it.
2. **`claude-setup`**, run once by the owner after the token, and safe to run again: sets git's identity, `gh auth setup-git` and git's pager to `less` (the workload has no `pager`), clones the configuration repository to `~/claude-config`, copies `user/CLAUDE.md` to `~/.claude/owner-CLAUDE.md`, `user/statusline-command.sh` to `~/.claude/`, `user/themes/` (the custom themes) to `~/.claude/themes/` and `user/aws-config` to `~/.aws/config` (the `claude-readonly` profile only), merges the settings, then adds every GitHub marketplace of the merged `extraKnownMarketplaces` and installs every plugin `enabledPlugins` sets to `true` (both come from the owner's `user/settings.json`, which the backup keeps, so a new sandbox gets the plugins the last one ended with), and last runs every `*.sh` in `/usr/local/share/claude-setup.d/`, where a project's layer puts its own setup, with the token, the network and Docker all there.

**The time zone** comes from the arg `timeZone`, an Internet Assigned Numbers Authority (IANA) zone name such as `Europe/Warsaw`: the install hook links `/etc/localtime` to its file and writes the name to `/etc/timezone`, and glibc (`date`, the `Stop` hook's time of each reply) and Node both read `/etc/localtime`, so no `TZ` is set. The workload has no time zone files, so without it the sandbox ran on UTC, an hour or two behind the owner, in VS Code's terminal and every process started from it. Only `sbx exec` sets `TZ`, to the host's offset as a fixed POSIX string (`CET-1` in November, seen with `sbx` 0.51.0), which wins over `/etc/localtime` in that shell and what it starts; it carries no summer time rule, so a shell kept open across a change keeps the old offset. `check-sandbox` checks the zone with `TZ` unset. Following the host's zone was looked at: only a host-side lifecycle command could read it and write it into the sandbox, it would run only on `sbx env run`, not on VS Code's or `sbx exec`'s way in, and from PowerShell it would need Windows' zone names mapped to IANA ones. The owner chose the fixed arg: after a move, change it in `base.sbxenv.yaml` and rebuild.

**The settings** are merged with `jq` in three layers, later ones winning: the kit's own `~/.claude/settings.json` (kept the first time as `~/.claude/kit-settings.json`, so a second run starts from the same file), then the owner's `user/settings.json` without `hooks`, then `settings-fragment.json` without `hooks`. The fragment's hooks are appended to the kit's, never replacing them; `user/` holds no hooks (decision 11).

**What `user/settings.json` may hold from the base layer.** The backup hook writes back every top-level key that differs from the kit's, whole, so `user/settings.json` can gain keys the owner never set by hand: `permissions.defaultMode` `auto` and `permissions.additionalDirectories` from the fragment, carried with the owner's `permissions` allow list, and `extraKnownMarketplaces` written by `claude plugin marketplace add`. Both are what the next sandbox would set anyway, so they are kept as written rather than filtered out.

**Shell lines** that are not personal, such as an alias, go in the install hook of `base.yaml`; a project's in its own layer. What is changed by hand in a sandbox is lost with it.

**`claude-start`** is the entrypoint and the `claude` alias: it refuses to start before `claude-setup` has cloned the configuration repository, moves Docker's guidance, the part of the kit's `CLAUDE.md` between the `sbx:guidance` markers, to `~/.claude/sbx-guidance.md` (about 19 KB that every session would otherwise load; `sandbox-notes.md` keeps the rules always needed and names the heading to read for the rest), puts back the two `@` imports at the end of the kit's `CLAUDE.md` (`~/.claude/owner-CLAUDE.md` and `sandbox-notes.md`), since the kit may write that file again, then starts Claude in `$SANDBOX_PROJECT_DIR` in auto mode with `/usr/local/bin` first on the `PATH`. Bypass mode is never used.

**`check-sandbox`** checks: no Windows disk (`/mnt/c`), the host's and the LAN's ports unreachable (`host.docker.internal` and the default gateway), no SSH agent, the GitHub token and the Claude login only placeholders, AWS with only `claude-readonly`, Node 24 on the `PATH` of a login and a non-login shell, the loader's cache listing `libstdc++` for VS Code's server, bash as the login shell, git's pager present, Claude Code's error reports off, and its feature flags on, since Remote Control needs them (`CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC`, `CLAUDE_CODE_DISABLE_FEATURE_FLAGS` and `DISABLE_TELEMETRY` unset). With no Claude login injected the login check passes because there is no credentials file to read. The login is `sbx`'s global `anthropic` secret, which every sandbox gets: `sbx secret ls` lists it before `sbx env create`, which asks for it only when it is missing.

## Szop's layer

Szop's layer makes a sandbox ready for Szop's work, so the first `pnpm check` passes ([ADR 0076](../../decisions/0076-docker-sandbox-setup-phase-details.md), decision 4, and "Settled while building"). Its environment file is given after the base one: lists append and mappings combine by key, so it only adds the project's folder and ports.

**The overlay** carries the tools of `pnpm check:*` as self-contained releases, like the base layer's. zizmor and graphify are Python tools, which uv installs in the build stage with their own Python under `/opt/uv-tools` and `/opt/uv-python`. Python is pinned at 3.14.7, as on WSL, since uv's newest, 3.15, has no tree-sitter wheel for graphify. pnpm comes through Corepack, from the base layer's Node, and fetches the version of `package.json` without asking (`COREPACK_ENABLE_DOWNLOAD_PROMPT=0`). Two limits are marked `shortcut:` in `szop.dockerfile`: the layer builds for amd64 only, and the Python tools' dependencies resolve unpinned at build time.

**`szop-setup.sh`** runs as the last step of `claude-setup` and is safe to run again. It clones Szop into `$SANDBOX_PROJECT_DIR` from `main`, runs `pnpm install`, copies `apps/api/.env.example` to `.env`, starts the database (`pnpm db:up`), installs Playwright's Chromium and Firefox with their libraries (`--with-deps`), builds the graph (`graphify update .`), and adds Chrome DevTools MCP 1.12.0 on Playwright's Chromium, headless, since the workload has no browser. The database comes back with the sandbox: its `restart: unless-stopped` starts it again with the sandbox's Docker.

**apt goes over HTTPS.** `--with-deps` installs the browsers' libraries (X11, GTK, NSS and others the workload lacks) with apt, through `sudo`. The workload's apt sources use `http://deb.debian.org`, and `balanced` allows `**.debian.org` on port 443 only, so the proxy refused them. `szop.yaml`'s install hook rewrites them to `https://` at create; no network rule is added, and apt still checks Debian's signatures.

**The production-like environment** publishes its nginx on `127.0.0.1` in `compose.yaml`, which `sbx`'s ports cannot reach. `compose.sandbox.yaml` publishes it on `0.0.0.0` (`ports: !override`); the sandbox's VM is reachable only through `sbx`'s ports, so nothing else sees it. `scripts/check-prodlike.sh` adds it by itself when `$SANDBOX_NAME` is set, so in the sandbox:

```bash
pnpm prodlike:up
```

Then `https://localhost:8443` opens it from Windows, and `pnpm prodlike:down` removes it. The dev server listens on every interface the same way: `pnpm --filter @szop/web dev --host 0.0.0.0`, with the API in another terminal (`pnpm --filter @szop/api dev`), at `http://localhost:5173`.

## The host's settings

`sandbox/host/settings.sh` calls `sbx.exe`. It is safe to run again, and it ends by printing `sbx settings ls` and `sbx policy ls`. It is a bash script, so from PowerShell it runs through WSL, in the repository's folder:

```bash
bash sandbox/host/settings.sh                  # WSL
```

```powershell
Set-Location \\wsl.localhost\Ubuntu\home\<user>\workspace\szop
wsl.exe bash sandbox/host/settings.sh          # PowerShell
```

**From WSL or PowerShell.** `sbx` is a Windows program, the same in both, with the same commands. From WSL it is called `sbx.exe`, and a path to a file in the checkout is turned into a Windows one with `wslpath -w`; from PowerShell it is `sbx`, and the path is the checkout's `\\wsl.localhost\Ubuntu\…` path, or relative after `Set-Location` there. Every command the runbook gives the owner is written both ways.

| Setting | Value | What it does, and why this value |
|---|---|---|
| `telemetry.disabled` | `true` | Stops `sbx` sending usage data to Docker; nothing in Szop needs it |
| `ssh.agentForwardingEnabled` | `false` | Would let the sandbox use the host's SSH keys through the agent; the sandbox must not reach the owner's keys |
| `model.server.enabled` | `false` | Runs a local model server for sandboxes; nothing uses it, so it is one less service listening |
| `env.rememberHostCommands` | `false` | When `true`, an environment file's host commands are approved once and then run unasked until they change; `false` asks at every run, so a changed file cannot slip a command past the owner |
| `claude.remoteControl` | `true` | Lets Claude Code's Remote Control through the proxy: it keeps the session's own token on Remote Control's requests instead of putting the owner's login in its place. Since `sbx` 0.53.0; without it every request of the session gets `403` |
| `kit.requireSignature` | `false` | When `true`, only signed kits load; Szop's kits are local directories and unsigned, so `true` would refuse them |

## The network policy

`settings.sh` starts the global policy with `sbx policy init balanced` when none exists, then adds deny rules for the telemetry hosts that kept asking in PH-48 and [ADR 0082](../../decisions/0082-remote-control-in-the-sandbox.md) (Claude Code's error-report host) and for the cloud metadata service (`169.254.169.254`, `metadata.google.internal`), and removes the groups listed in its `REMOVED_GROUPS` array. A kit's own hosts (its `network-policy@1` capability) are added for its sandbox only.

**Never approve** `localhost`, `host.docker.internal`, a private, link-local or metadata address in the approval queue (`sbx policy approval ls`).

`balanced` allows 195 hosts in six groups, each a rule that `sbx policy rm network --id <group>` removes (read with `sbx policy ls --json`, `sbx` 0.51.0):

| Group | Hosts | What it allows | What Szop needs from it |
|---|---|---|---|
| `default-ai-services` | 23 | Anthropic's API and downloads, and OpenAI, Cursor, Gemini, Perplexity, Factory | Claude Code itself; the other providers are unused |
| `default-package-managers` | 56 | npm, Node.js and NodeSource, PyPI and `astral.sh`, and the registries of Rust, Go, Java, PHP, Ruby, .NET, Dart, Elixir, Perl, Haskell, Swift, Zig; sigstore | npm (pnpm, Claude Code's plugins), Node.js, PyPI and `astral.sh` (`uv`, graphify) |
| `default-code-and-containers` | 34 | GitHub (`github.com`, `**.github.com`, `**.githubusercontent.com`), GitLab, Bitbucket, Docker Hub and other registries (`ghcr.io`, `gcr.io`, `mcr.microsoft.com`, `quay.io`, `public.ecr.aws`), VS Code's downloads | GitHub (`git`, `gh`, release downloads of the tools), Docker Hub (the database and app images), VS Code's server |
| `default-cloud-infrastructure` | 36 | `**.amazonaws.com`, `**.googleapis.com`, Azure, `**.blob.core.windows.net`, HashiCorp, Vercel, Cloudflare, `unpkg.com`, `jsdelivr.net`, Playwright's CDNs, Google's other hosts, Prisma, Supabase, Clerk, Figma | AWS (`claude-readonly`), HashiCorp (Terraform and its providers), Playwright's browsers |
| `default-os-packages` | 16 | Ubuntu, Debian, Arch, Alpine, CentOS, Fedora, LLVM's apt and `packagecloud.io` | Debian's packages over HTTPS (`**.debian.org:443`): Playwright's browser libraries, installed by Szop's layer at `claude-setup` |
| `default-cert-validation` | 30 | Certificate revocation checks (OCSP and CRL) of Let's Encrypt, DigiCert, Sectigo, Google, Amazon, Microsoft, GlobalSign | Every HTTPS client that checks revocation |

Every group holds something Szop uses, and the broad entries (`**.amazonaws.com`, `**.blob.core.windows.net`, `github.com`) are in groups Szop cannot drop, so removing a group narrows little: all six are kept ([ADR 0076](../../decisions/0076-docker-sandbox-setup-phase-details.md), "Settled while building"). Narrowing host by host waits for [OP-144](https://github.com/luiki-dev/szop/issues/430), which collects `sbx policy log` over a whole phase.

## The backup hook

`claude-backup.sh` keeps Claude Code's configuration in a clone of the private configuration repository, `~/claude-config`, on WSL and in the sandbox ([ADR 0076](../../decisions/0076-docker-sandbox-setup-phase-details.md), decisions 5, 10 and 11). It runs as two user hooks: `SessionStart` runs `claude-backup.sh start`, which pulls what the other environment pushed, and `SessionEnd` runs `claude-backup.sh end`, which copies, commits and pushes this environment's part.

| Copied to the clone | Where in the clone | From |
|---|---|---|
| The memory | `memory/` | Nothing is copied: `autoMemoryDirectory` points into the clone |
| The transcripts, stripped by `strip-transcripts.py` | `transcripts/<environment>/` (`wsl`, `sandbox`, `claude-ubuntu`) | `~/.claude/projects/` |
| The usage log | `usage-log/<environment>.csv` | `~/.claude/usage-log.csv` |
| Only in Claude's environments (`sandbox`, `claude-ubuntu`; never `wsl` or an unknown name): the owner's settings, without `hooks` and, in the sandbox, without the kit's own keys | `user/settings.json` | `~/.claude/settings.json`, compared with `~/.claude/kit-settings.json` |
| Only in Claude's environments (`sandbox`, `claude-ubuntu`; never `wsl` or an unknown name): the global `CLAUDE.md`, the status line and the custom themes | `user/CLAUDE.md`, `user/statusline-command.sh`, `user/themes/` | `~/.claude/owner-CLAUDE.md`, `~/.claude/statusline-command.sh`, `~/.claude/themes/` |

**Never copied:** anything not in the table, such as `~/.claude/.credentials.json`, an `.env` file or a whole transcript. The hook copies named paths and stages only `memory`, `transcripts`, `usage-log` and `user`. A stripped transcript keeps, per line, only `type`, `timestamp`, `requestId`, `gitBranch` and the message's `id`, `model` and `usage`, and of a subagent's `.meta.json` only `description`; a line still being written is skipped, and a transcript is copied again only when it changed. On the owner's WSL (`CLAUDE_BACKUP_ENV=wsl`, the default) the hook never writes `user/`: Claude's environment owns it, the sandbox or `Claude-Ubuntu` ([Claude on WSL runbook](../../operations/claude-wsl.md)), and the owner's WSL takes it only by the owner's copy after reading the diff.

**It never fails a session.** It always exits 0 and prints at most one line, starting `claude-backup:`. With no network, the line names what did not happen, and the commit stays in the clone until the next run pushes it. If another session's backup holds the lock (`.git/claude-backup.lock`), the second one says so and does nothing.

**A conflict** happens when both environments changed the same lines, in practice the same memory file, since each environment writes its own transcripts and usage log. The hook then keeps both: the remote's `main` stays as it is, this side's commit is pushed to a branch `conflict/<env>-<UTC timestamp>` named in the line it prints, and the clone is reset to `origin/main`, so a copy of a transcript that was only in the conflicting commit stays at its older version, for sessions that have finished; the data is on the `conflict/…` branch. To resolve it, merge the branch in the clone and delete it:

```bash
cd ~/claude-config
git fetch && git merge origin/conflict/wsl-20261113T120000Z   # fix the files git names, then git commit
git push && git push origin --delete conflict/wsl-20261113T120000Z
```

## Claude's `sbx` calls

While Claude runs on WSL, `.claude/settings.json` holds an `ask` rule for every call of `sbx`, `sbx.exe` and its full Windows path (`/mnt/c/Users/<user>/AppData/Local/DockerSandboxes/bin/sbx.exe`), so each call waits for the owner even in auto mode, and `deny` rules for the calls that change a boundary: `policy allow`, `policy approval respond`, `policy deny`, `policy init`, `policy reset`, `create`, `rm`, `env create`, `env rm`, `secret`, `settings set` and `settings unset` ([ADR 0076](../../decisions/0076-docker-sandbox-setup-phase-details.md), decisions 2 and 3). Claude Code's `Bash` rules are prefix matches, checked on each part of a compound command, in the forms `sbx …`, `sbx * …`, `sbx.exe …`, `sbx.exe * …` and the same with the full path; so `… ; sbx.exe policy allow …` is refused too. They do not cover `./sbx.exe` from its folder, a case variant of the Windows path, or a call wrapped in another shell (`powershell.exe -c "sbx …"`, `cmd.exe /c sbx …`, `bash -c "sbx.exe …"`). They matter only while Claude runs on WSL ([ADR 0076](../../decisions/0076-docker-sandbox-setup-phase-details.md), Consequences), where the auto-mode classifier is the remaining guard.

## Installing and updating `sbx`

`sbx` is installed on Windows with winget (`Docker.sbx`). Its release notes are on GitHub, at [docker/sbx-releases](https://github.com/docker/sbx-releases/releases), which `sbx` itself links when an update is available. winget keeps the older versions, so an update can be undone:

```powershell
winget upgrade --id Docker.sbx --exact --source winget              # the update
winget install --id Docker.sbx --exact --version 0.51.0 --force     # back to 0.51.0
```
