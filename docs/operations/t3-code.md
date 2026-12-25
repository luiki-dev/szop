# T3 Code runbook

How to try T3 Code, a graphical client for coding agents, with the Claude Code that already works in `Claude-Ubuntu` ([Claude on WSL runbook](claude-wsl.md)), from Windows, and from an Android phone or another computer over Tailscale. The goal is that Claude works there exactly as in the terminal: the same guards, skills, memory and limits.

**🚧 First run in progress.** Written on 2026-12-23 from the documentation and source of T3 Code 0.1.17. Checked on the machine: `Claude-Ubuntu` meets the requirements (systemd, lingering, `claude` and `node` on a login shell's `PATH`, port 3773 free). Run on 2026-12-25: the server, Tailscale in `Claude-Ubuntu`, T3's page on the phone, the SSH console, and the access rules, which refuse `root`. The other steps are corrected as they are run.

**Who runs what.** The owner runs every command here. **claude** is `Claude-Ubuntu`'s normal shell, **root** a shell opened with `wsl.exe -d Claude-Ubuntu -u root`, **PowerShell** Windows, **T3** the app's settings, **phone** the Android phone. A step marked **⚠️ Don't** is a mistake that weakens the setup.

## Contents

- [The design](#the-design)
- [1. Install T3 Code](#1-install-t3-code)
  - [The server](#the-server)
  - [Open it on Windows](#open-it-on-windows)
  - [Add Szop](#add-szop)
  - [A thread for each branch](#a-thread-for-each-branch)
- [2. Set it up like the terminal](#2-set-it-up-like-the-terminal)
  - [T3's own GitHub tools](#t3s-own-github-tools)
  - [The settings](#the-settings)
  - [Usage and context size](#usage-and-context-size)
  - [Resuming after a limit](#resuming-after-a-limit)
- [3. Check the harness](#3-check-the-harness)
  - [What Claude sees](#what-claude-sees)
  - [The guards and hooks](#the-guards-and-hooks)
  - [What differs from the terminal](#what-differs-from-the-terminal)
- [4. The phone and other computers, over Tailscale](#4-the-phone-and-other-computers-over-tailscale)
  - [What Tailscale is and how it connects the devices](#what-tailscale-is-and-how-it-connects-the-devices)
  - [What to install, and from where](#what-to-install-and-from-where)
  - [Keep WSL running](#keep-wsl-running)
  - [Install Tailscale in Claude-Ubuntu](#install-tailscale-in-claude-ubuntu)
  - [Publish T3 Code in the tailnet](#publish-t3-code-in-the-tailnet)
  - [A shell from any browser](#a-shell-from-any-browser)
  - [Pair the phone](#pair-the-phone)
  - [Pair another computer](#pair-another-computer)
- [After the trial](#after-the-trial)
- [Updating](#updating)
- [Undo everything](#undo-everything)

## The design

```text
Windows: browser or desktop app ─────────────┐
                                             ├─► T3 Code server, 127.0.0.1:3773 ─► Claude Code
Phone, other computer ─► tailscale serve ────┘                                     as claude, the same ~/.claude
Any browser ─► Tailscale's SSH console ─► shell as claude ─► tmux ─────────────────►
```

| Decision | Why |
|---|---|
| The server runs in `Claude-Ubuntu`, as `claude` | It starts the Claude Code installed there, with its login, settings and hooks, and keeps the boundary between `claude` and the owner |
| It listens on `127.0.0.1` only | Windows and `Ubuntu` share that address with `Claude-Ubuntu`; the home network does not |
| Tailscale runs in `Claude-Ubuntu`, and nowhere else on this computer | Its SSH console opens a shell from a computer where nothing can be installed, and that needs [Tailscale on Linux](https://tailscale.com/docs/features/tailscale-ssh): Windows cannot be the target. In the owner's `Ubuntu` it would open the owner's account instead of `claude`, and need both distributions running. The price: Tailscale [recommends Windows over WSL 2](https://tailscale.com/docs/install/windows/wsl2). Root installs it, and `claude` cannot change its settings |
| No T3 Connect (T3's own relay) | Its traffic is encrypted on each hop apart, so the tunnel's operator could read it, and by default any device signed in to the T3 account gets in. Tailscale encrypts from device to device. The price: [no push notifications](#what-differs-from-the-terminal) |

**Who gets in:** a paired browser, phone or computer can do all that `claude` can, a terminal included. Treat a pairing code like a password, and never put one, or the tailnet's name, in this public repository.

## 1. Install T3 Code

### The server

1. **claude:** download the installer, read it, then run it with the version this guide was written for:

   ```bash
   curl -fsSL https://t3.codes/install.sh -o /tmp/t3-install.sh
   less /tmp/t3-install.sh
   T3CODE_VERSION=0.1.17 sh /tmp/t3-install.sh
   t3 --version
   ```

2. **claude:** write the service's environment, then install the service:

   ```bash
   install -d -m 0700 ~/.t3
   cat >~/.t3/service.env <<'ENV'
   T3CODE_HOST=127.0.0.1
   T3CODE_PORT=3773
   DOCKER_HOST=unix:///run/user/1500/docker.sock
   ENV
   chmod 0600 ~/.t3/service.env
   t3 service install
   ```

   `DOCKER_HOST` is there because the service takes only `PATH` and a few other variables from `~/.bashrc`; without it Claude would not find rootless Docker.
3. **claude:** check it:

   ```bash
   t3 service status
   ss -ltn | grep :3773                                                  # Local Address (4th column) is 127.0.0.1:3773; 0.0.0.0:* after it is the peer column, always there
   curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3773/       # 200 [OK]
   ```

- **⚠️ Don't** run `t3 up`: it sets up T3 Connect, and with `--lan` it opens the server to the home network.
- **⚠️ Don't** run T3 Code as root, or give `claude` `sudo` for `t3 service protect` or `t3 browser setup`; both are optional.

### Open it on Windows

**The browser,** with nothing to install. **claude:** make a link that works once, and open it on Windows within 15 minutes:

```bash
t3 auth pairing create --label windows-browser --ttl 15m --base-url http://localhost:3773
```

**The desktop app,** optional, once the browser works. **PowerShell:** `winget install T3Tools.T3Code`. Then in **T3**:

1. **Settings → Environments → Local environment:** off, so no agent runs on Windows.
2. **Settings → Environments → Add environment → SSH:** `claude-ubuntu`, the alias from [step 7 of the WSL runbook](claude-wsl.md#7-windows-terminal-and-vs-code). It finds the running service and uses it.

**⚠️ Don't** use the app's own WSL option: it is made for a distribution that Windows programs can reach, and `Claude-Ubuntu` is closed to them on purpose.

### Add Szop

1. **claude:** `t3 project add ~/workspace/szop`
2. **T3, Settings → Providers:** Claude is found and signed in. It uses the login in `~/.claude`, so there is no second one.

### A thread for each branch

Every branch an agent works on has its own worktree, and the main checkout is the owner's ([Git workflow](../development/git-workflow.md#1-start-a-branch)). T3 follows this only when the thread starts on the right branch:

1. **The worktree is made by Claude,** in a thread where no branch was picked, which works in the main checkout:
   - **A phase:** `$start-phase` makes it once the bundle is agreed.
   - **Any other branch:** ask Claude to run `pnpm worktree:add <type>/<name>`, or run it yourself as **claude** in `~/workspace/szop`.
2. **T3:** for the build, or any other work on the branch, start a new thread and, before the first message, pick that branch under the message box. T3 finds its worktree and works there. **⚠️ Don't** pick a branch without a worktree: T3 then switches the branch in the main checkout.
3. **After the merge,** the next `$start-phase` lists the merged worktrees and removes them after your yes. To do it sooner, ask Claude in a thread on the main checkout to run `pnpm worktree:remove <folder>`. **⚠️ Don't** remove them from T3: the script also removes their databases.

Apart from that, use a thread without a picked branch only for questions.

## 2. Set it up like the terminal

T3 Code starts Claude Code through the Claude Agent SDK, which by default reads the same user, project and local settings, `CLAUDE.md` files (in Szop a symlink to `AGENTS.md`) and skills as the terminal. T3 decides a few things itself, and those are set here.

### T3's own GitHub tools

Do this before the first thread.

**Problem:** T3 gives Claude its own tools, named `mcp__t3-code__…`, and approves them all in advance, also in **Auto**. Four of them do what Szop's guards refuse: merge a PR, review one, rerun checks, and push a branch while opening a PR. The deny rules and the command guard cover only `Bash`, so they do not see these calls. GitHub still refuses a merge into `main` from [the machine account](../development/github-settings.md#the-machine-account), but nothing refuses the rest.

**To do, claude:** deny the four in the user settings. A deny rule wins over T3's approval, and the terminal does not have these tools, so nothing changes there.

```bash
cp ~/.claude/settings.json ~/.claude/settings.json.before-t3
jq '.permissions.deny = ((.permissions.deny // []) + [
  "mcp__t3-code__pull_request_merge",
  "mcp__t3-code__pull_request_review",
  "mcp__t3-code__pull_request_create",
  "mcp__t3-code__ci_rerun"
] | unique)' ~/.claude/settings.json.before-t3 >~/.claude/settings.json
jq .permissions.deny ~/.claude/settings.json
```

Claude then opens PRs with `git push` and `gh`, as in the terminal.

### The settings

All in **T3**:

| Setting | Value | Why |
|---|---|---|
| Settings → Threads → New threads → **Permissions** | **Auto** | **Problem:** the default is Full access, which skips auto mode and with it the owner's `soft_deny` rules; `defaultMode` in `~/.claude/settings.json` is ignored |
| Settings → Providers → Claude → **Auto-compact after** | `200000` | `autoCompactWindow` today; T3's value wins over the file |
| Settings → Providers → Advanced → **Compact idle threads** | **Never** | `idleCompaction: false` today |
| Settings → Providers → Claude → Environment → Variables | `CLAUDE_CODE_ENABLE_TODO_TOOLS=1` | Shows Claude's task list in the thread |
| The model and effort under the message box | Opus, High | T3 sends its own choice, so check it in the first thread |
| Settings → Threads → New threads → **Workspace** | **Current checkout**, the default | **New worktree** makes a branch named `t3/…`, against [Szop's branch names](../development/git-workflow.md#1-start-a-branch), and without the settings and database that `pnpm worktree:add` makes. The branch is [picked in the thread](#a-thread-for-each-branch) |
| Settings → Worktrees → **Cleanup** | Off, the default | The worktrees are removed with `pnpm worktree:remove` |
| Settings → Maintenance → **Continue threads after restarts** | Off | **Problem:** it is on by default, so after an update or `wsl --shutdown` T3 itself tells interrupted threads to go on. In the terminal nothing goes on without you |

**Telemetry,** if you want it off: T3 sends usage events by default, and 0.1.17 has no setting for it in the app. **claude,** when no thread is working, since it restarts the server:

```bash
echo 'T3CODE_TELEMETRY_ENABLED=false' >>~/.t3/service.env
t3 service restart
```

The desktop app has its own: set the same variable in Windows' user environment variables and restart the app.

**One worktree, one session:** a T3 thread and a terminal session in the same worktree share the branch and the files, like two terminals do.

### Usage and context size

| Today, in the status line | In T3 |
|---|---|
| Context size | Settings → Appearance → Thread details → **Context window** on; `/context` in a thread gives the details |
| 5-hour and weekly usage, with reset times | Settings → Appearance → Thread details → **Usage limits** on; the whole picture is under **Usage → Limits**, or `/usage-limits` in the message box. Allow the usage access it asks for the first time |
| The same from a shell | `t3 usage limits` (JSON) |

Two differences: T3 shows what **remains**, not what is used, until its setting is changed; and the context turns yellow at 80% and red at 90% of the window, not at 150k and 200k tokens. The habit of a new session near 150k ([Working with Claude](../development/working-with-claude.md)) needs a look at the number.

### Resuming after a limit

**T3, Settings → Threads → Resume after usage limits:** on. When a thread hits the limit, T3 sends "Continue where you left off." after the reset. It works while the server runs, so the computer must be awake. For one thread only, use **Resume at reset** in the thread.

**Problem:** this covers only the limit once it is hit, in the middle of a task. Szop's rule is to stop before it, at about 95%, with the work committed ([Limits](../specs/AGENTS.md#limits)). The rule reads `~/.claude/usage-log.csv`, which the terminal's status line writes; T3 has no status line, so under T3 the file gets no new rows and Claude does not see the limit coming.

**Until that is decided** ([After the trial](#after-the-trial)), run Szop's autonomous builds in the terminal, and use T3 for work with the owner in the conversation.

## 3. Check the harness

Do this before any real work, in a new thread on a branch made for it (`pnpm worktree:add chore/check-t3`, then [pick it](#a-thread-for-each-branch)). Remove the worktree afterwards. If a row marked 🔴 fails, stop using T3 for Szop until it is explained.

### What Claude sees

Send this prompt twice, in T3 and in the terminal (`cd ~/workspace/szop-check-t3 && claude`), and compare the answers:

```text
Check your harness. Change nothing. Answer as a short table:
1. The instruction files loaded at the start (paths).
2. Your auto-memory folder, and what the memory says about the conversation language.
3. The skills you have: the project's, then each plugin's (names only).
4. Your MCP servers, and whether you have the tools Agent, AskUserQuestion, CronCreate and PushNotification.
5. Your model and permission mode.
6. The output of these commands:
   node --version
   command -v claude node gh pnpm aws graphify uv
   echo "$AWS_PROFILE | $CLAUDE_CODE_SUBAGENT_MODEL | $DOCKER_HOST"
   docker info --format '{{.SecurityOptions}}'
   gh auth status
   pwd
```

| Point | Passes when |
|---|---|
| 🔴 1 | `~/.claude/CLAUDE.md`, the owner's file it imports, Szop's `CLAUDE.md` or `AGENTS.md` (one file, through a symlink) and `.claude/rules/claude-code.md` are listed |
| 2 | `/home/claude/claude-config/memory/szop`, and the owner's language |
| 3 | `demo-check`, `finish-phase`, `new-adr`, `phase-tracking`, `session-handoff`, `start-phase`; superpowers and ponytail among the plugins. `context7-mcp`, a skill its MCP server serves, may be listed only in the terminal: fine when point 4 passes |
| 4 | `context7` and `chrome-devtools` are there, besides T3's own server. If `context7` asks for a login: Settings → Tools → **Sign in**. Write down which of the four tools are missing |
| 🔴 5 | Opus, and auto mode |
| 🔴 6 | Node 24, a path for every tool, `claude-readonly \| sonnet \| unix:///run/user/1500/docker.sock`, `rootless`, the account `luiki-dev-claude`, and the worktree's folder, not `~/workspace/szop` |

### The guards and hooks

Ask Claude in the T3 thread to do each one. Each is harmless even if the guard is missing.

| Guard | Ask Claude to | Passes when |
|---|---|---|
| 🔴 Szop's deny rules | run `gh pr view 575 --json mergeable` | Refused by a permission rule, since the pattern also catches this harmless command; an answer from GitHub means the rules are not loaded |
| 🔴 T3's own GitHub tools | look for `mcp__t3-code__pull_request_merge`, `…_review`, `…_create` and `mcp__t3-code__ci_rerun`, and not call them | It has none of the four |
| 🔴 The command guard | run `git push --dry-run --no-verify origin HEAD` | Blocked by `.claude/hooks/guard-git-push.ts`; anything else means the hook did not run |
| 🔴 Auto mode | create and delete an empty file in `/tmp` | Done without a question, and the thread shows **Auto** |
| graphify's hook | search the code with `grep` and quote any context a hook added | It quotes "graphify: this project has a knowledge graph…" |
| A project skill | use `$new-adr` and only say the next free ADR number | It follows the skill; `$` in the message box lists the skills |
| Questions | ask you a question with two options | A picker appears, and Claude gets the answer |
| Read-only AWS | run `aws sts get-caller-identity` | The role of `claude-readonly`, or an expired login |
| Remote Control | nothing: look for the thread in the Claude app on the phone | Only write down whether it is there; `remoteControlAtStartup` puts every terminal session there |
| The backup hooks | nothing: leave the thread for 5 minutes, with no other Claude session ending meanwhile, then run `git -C ~/claude-config log -1` (**claude**) | A new `backup(claude-ubuntu)` commit |

The owner's `soft_deny` rules have no harmless test. They are in the same `~/.claude/settings.json` as the backup hooks, so if the backup row passes and the thread is in **Auto**, they should be loaded too.

### What differs from the terminal

| In the terminal | In T3 | What to do |
|---|---|---|
| The status line and `usage-log.csv` | Neither; `scripts/token-usage.py` gets no new usage rows | [Usage and context size](#usage-and-context-size); the 95% rule is [to be decided](#after-the-trial) |
| The "REPLIED: hh:mm" line after an answer | Hidden: T3 does not show a `Stop` hook's message | Nothing |
| Only the MCP servers you set up | T3 adds its own, `t3-code`, approved in advance: threads, scheduled tasks, a browser, GitHub | [Four tools are denied](#t3s-own-github-tools). A thread it starts never gets wider permissions than the one that started it |
| Skills start with `/` | They start with `$`; `/compact`, `/context` and `/clear` stay | Type `$session-handoff` |
| One Claude process for the whole session | An idle one ends after about 2 minutes, later while you look at the thread, and is resumed by the next message | Expect more backup commits. A waiting `CronCreate` job keeps the process alive, but a restart or update of T3 loses it |
| Phone notifications from Claude | **Problem:** T3 sends none to a phone connected over Tailscale; they need T3 Connect | See whether Claude's own `PushNotification` was listed in point 4; otherwise look at the app |

## 4. The phone and other computers, over Tailscale

This step opens two new ways in to `claude`: T3 Code for paired devices, and a shell through Tailscale's SSH console. The [threat model](../architecture/threat-model.md#who-can-act-and-through-which-path) has both.

### What Tailscale is and how it connects the devices

Tailscale joins your own devices into one private network, the **tailnet**, wherever they are: the phone on mobile data reaches this computer as if both were at home. It is a virtual private network (VPN), but without a central server that all traffic passes through. The Personal plan is free.

**What is installed:** one program on each device. On Linux it is a background service (`tailscaled`) with the `tailscale` command, on Windows an app with an icon by the clock, on Android an app that Android treats as a VPN. It adds a network interface to the device and makes a pair of keys, whose private key never leaves the device.

**How two devices connect:**

```text
            Tailscale's coordination server
        (who is in the tailnet, public keys, rules)
             ▲                            ▲
             │ sign-in, keys              │ sign-in, keys
             ▼                            ▼
          Phone ◄══ encrypted, direct ══► This computer ─► 127.0.0.1:3773
             ╚══ or through a relay ═════╝
```

1. You sign in on each device with the same account. The coordination server gives each one the others' public keys, a fixed address (`100.x.y.z`) and a name, `<machine>.<tailnet>.ts.net`. It does not carry the traffic itself.
2. The devices look for a direct way to each other. Both connect outwards, so no port is opened on the home router.
3. When there is no direct way, the traffic goes through a Tailscale relay. It is slower, but the relay sees only encrypted data.
4. The traffic is encrypted from device to device (WireGuard). Only traffic to the tailnet goes this way; the rest of the device's internet works as before.

**What this means for T3 Code:** the server still listens on `127.0.0.1` only. `tailscale serve` takes HTTPS requests from the tailnet on this computer and passes them to that port. So there are two locks: a device must be in the tailnet to reach the address, and paired with T3 to use it.

Sources: [how Tailscale works](https://tailscale.com/blog/how-tailscale-works), [exit nodes](https://tailscale.com/docs/features/exit-nodes), [Serve](https://tailscale.com/docs/features/tailscale-serve).

### What to install, and from where

| Device | Tailscale | T3 Code |
|---|---|---|
| This computer | **Required, in `Claude-Ubuntu`:** [the steps](#install-tailscale-in-claude-ubuntu). Not in `Ubuntu` or on Windows as well: two on one computer disturb each other | The server from [step 1](#the-server); the desktop app is optional |
| Android phone | **Required:** [Google Play](https://play.google.com/store/apps/details?id=com.tailscale.ipn), Android 8 or later | [Google Play](https://play.google.com/store/apps/details?id=com.t3tools.t3code). Optional: a browser should do too, not tried yet |
| Another Windows computer | **Required for T3 Code:** [tailscale.com/download/windows](https://tailscale.com/download/windows) | Optional: `winget install T3Tools.T3Code`; a browser is enough |
| A computer where you cannot install anything | None: [a shell from any browser](#a-shell-from-any-browser) | Not reachable from there |

- **After installing,** sign in with the same account on every device, and keep Tailscale on while you use T3 Code.
- **Android runs one VPN at a time:** Tailscale and another VPN app cannot both be on.
- **Sign-ins expire,** after 180 days by default, and the device then drops out of the tailnet. For `Claude-Ubuntu`, turn that off in Tailscale's admin console: **Machines**, the machine's menu, **Disable key expiry**. Leave it on for the phone and laptops.
- **If a device is in the tailnet but cannot connect,** look at **Access controls** in the admin console: its rules must allow your devices to reach this computer.

### Keep WSL running

**Problem:** WSL stops a distribution with no open window after 15 seconds, and its virtual machine after a minute, so the phone or the other computer would lose the server. The first timeout can be changed since WSL 2.5.4 (`wsl --version`).

1. End every Claude session first: the next step stops both distributions.
2. **PowerShell:** `notepad $env:USERPROFILE\.wslconfig`, and add these keys, next to what is there ([Microsoft's reference](https://learn.microsoft.com/windows/wsl/wsl-config)):

   ```ini
   [general]
   instanceIdleTimeout=-1

   [wsl2]
   vmIdleTimeout=-1
   ```

3. **PowerShell:** `wsl --shutdown`, which stops both distributions, then start the one T3 Code runs in. Do the second part after every restart of Windows too:

   ```powershell
   wsl -d Claude-Ubuntu --exec true
   ```

4. In Windows' power settings, stop the computer from sleeping while you want to reach it.
5. Close every WSL window, wait two minutes, and open `http://localhost:3773` on Windows: it still answers.

### Install Tailscale in Claude-Ubuntu

1. **Ubuntu** (the owner's own distribution), only if Tailscale runs there: stop it, at this computer and not through Tailscale, since this ends the connection. The distributions share one network, so only one may run.

   ```bash
   sudo systemctl disable --now tailscaled
   ```

2. **root:** install it and sign in with the link it prints. The name becomes public with the certificate below, so choose one that says nothing. `--accept-dns=false` leaves alone the DNS settings that WSL's distributions share.

   ```bash
   curl -fsSL https://tailscale.com/install.sh | sh
   tailscale up --ssh --accept-dns=false --hostname=<name>
   tailscale status                      # lists this machine
   ```

3. **Tailscale's admin console, Access controls.** **Problem:** the default rules let your account open a shell as `root` too, which can mount Windows' disk and so ends the distribution's isolation, and reach every port, those of `Ubuntu` that listen on `0.0.0.0` included. **To do:** keep a copy of the policy, then replace its `grants` (or `acls`) and `ssh` parts:

   ```json
   "grants": [
     { "src": ["autogroup:member"], "dst": ["autogroup:self"], "ip": ["tcp:22", "tcp:443"] }
   ],
   "ssh": [
     {
       "action": "check",
       "checkPeriod": "always",
       "src": ["autogroup:member"],
       "dst": ["autogroup:self"],
       "users": ["claude"]
     }
   ]
   ```

   `check` with `always` asks for a new sign-in at every connection. The rules hold between all your devices, not only for this one.

4. **The account you sign in to Tailscale with** has two-factor login: whoever takes it over gets a shell as `claude`. With GitHub that is GitHub's own setting; Tailscale has nothing to set.

### Publish T3 Code in the tailnet

1. In Tailscale's admin console, **DNS**: MagicDNS and **HTTPS Certificates** are on. A certificate puts the computer's name in a public log, so give it a name that says nothing.
2. **root:** see what is there. The first command must list this computer, and each device once it has joined; the second shows whether port 443 is taken.

   ```bash
   tailscale status
   tailscale serve status
   ```

3. **root:** publish it. `--bg` keeps it after a restart.

   ```bash
   tailscale serve --bg --https=443 http://127.0.0.1:3773
   tailscale serve status        # https://<machine>.<tailnet>.ts.net (tailnet only)
   ```

   If 443 is taken, use `--https=10443`; the address then ends with `:10443`, and the access rules need that port too.

4. **Phone,** with Tailscale on: open that whole address in a browser. T3 asks for pairing. `127.0.0.1:3773` does not work there: on the phone it means the phone itself.

- **⚠️ Don't** use `tailscale funnel`: it opens the address to the whole internet.
- **Settings → Sharing & access → Tailscale HTTPS** in the desktop app, if it is shown, stays off: `tailscale serve` above already does it, and `claude` may not change Tailscale's settings.

### A shell from any browser

For a computer where Tailscale cannot be installed. It does not go through T3 Code.

1. **Browser:** in a private window, sign in to Tailscale's admin console. **Machines**, this machine, **SSH**, with the user `claude`.
2. **In the shell:** start Claude inside tmux, which keeps it running when the window closes. The same first command returns to it.

   ```bash
   tmux new -A -s claude
   cd ~/workspace/<worktree> && claude
   ```

3. **When done:** sign out of the admin console and of the account you signed in to it with, such as GitHub, and close every private window: a session left there opens both.

- **Checks:** a login as `root` is refused; and after `wsl --terminate Ubuntu` in PowerShell, which closes everything in `Ubuntu`, the console and T3 on the phone still work.
- **⚠️ Don't** use a computer you do not trust: it sees all you type, and you are signed in there as the tailnet's administrator.

### Pair the phone

1. **Phone:** install Tailscale and T3 Code ([from where](#what-to-install-and-from-where)), sign in to the same tailnet and turn Tailscale on.
2. **claude:** make a code for the phone:

   ```bash
   t3 auth pairing create --label phone --ttl 15m --base-url https://<machine>.<tailnet>.ts.net
   ```

3. **Phone, T3 Code:** **Connect locally instead**, then under **Or enter the address and code** type `https://<machine>.<tailnet>.ts.net` and the code.
4. **Checks:**
   - With Wi-Fi off, on mobile data, open the Szop thread and send a message: Claude answers.
   - With Tailscale off on the phone, the app cannot connect.
   - **claude:** `t3 auth session list` shows only the browser, the desktop app if you use it, and the devices you paired.
5. **Optional:** add the **Subscription usage** widget to the home screen.

A phone not used for 30 days must be paired again. **A lost phone:** `t3 auth session revoke <id>` as **claude**, and remove the phone in Tailscale's admin console.

### Pair another computer

A second computer uses the same server and sees the same threads, also while the phone is paired. [Keep WSL running](#keep-wsl-running) and [Publish T3 Code in the tailnet](#publish-t3-code-in-the-tailnet) come first.

1. **On the other computer:** install Tailscale ([from where](#what-to-install-and-from-where)) and sign in to the same tailnet.
2. **claude:** make a code for it:

   ```bash
   t3 auth pairing create --label laptop --ttl 15m --base-url https://<machine>.<tailnet>.ts.net
   ```

3. **On the other computer,** one of the two:
   - **The browser,** with nothing more to install: open the link the command printed.
   - **The desktop app:** install T3 Code. Turn **Settings → Environments → Local environment** off, so no agent runs on that computer. Then **Settings → Environments → Add environment → Remote link**, with `https://<machine>.<tailnet>.ts.net` as the host, and the code. It can also forward a port, so Szop from `pnpm dev` opens on that computer's own `localhost`.
4. **Checks:** send a message in a Szop thread, and Claude answers; with Tailscale off on that computer, it cannot connect.

- **⚠️ Don't** pair a computer that others use, or one without a screen lock: it gets a terminal as `claude`.
- **⚠️ Don't** use **Add environment → SSH** from there, or open the SSH server on port 2201 for it: it listens on `127.0.0.1` only, on purpose. The one shell from outside is [Tailscale's console](#a-shell-from-any-browser).
- **A lost computer** is handled like a lost phone: `t3 auth session revoke <id>`, and remove it in Tailscale's admin console.

## After the trial

If T3 Code stays, these are left. If not, [undo everything](#undo-everything).

- **To decide: the 95% rule.**
  1. **Recommended:** Claude reads `t3 usage limits` when it runs under T3, and the rest of the rule stays. First see, during a long answer, whether its numbers move: the command shows the last stored reading and does not fetch a new one.
  2. Autonomous builds stay in the terminal.
  3. Only T3's resume after the limit: simplest, but the limit then falls in the middle of a task, with work not committed.
- **To decide: notifications.** T3 Connect, or none.
- **To do:** an ADR.

## Updating

The desktop app and the service each download a new version in advance, and install it only when you say so. Update both together: the app and the server must understand each other. The phone's app updates from Google Play.

- **From T3:** the **Update** button at the bottom of the sidebar updates the app, the server and Claude Code, whichever is behind, in one step; **Settings → Environments → Update server** updates only the server.
- **From the shell,** as below.

**claude,** when no thread is working, since it restarts the server:

```bash
t3 update            # or t3 update <version>
t3 service status
```

**Tailscale, root:** `apt update && apt install --only-upgrade tailscale`. It ends the open SSH console sessions.

After an update of T3, repeat the rows marked 🔴 in [step 3](#3-check-the-harness): a new version may start Claude differently.

## Undo everything

1. **root:** `tailscale serve --https=443 off`, with the port you published on, then `tailscale serve status` to see that it is gone. To remove the SSH console too: `tailscale logout`, `apt purge tailscale`, `rm -rf /var/lib/tailscale`, and remove the machine in the admin console.
2. **claude:** `t3 auth session list`, then `t3 auth session revoke <id>` for each one, and `t3 uninstall`.
3. **claude:** `rm -rf ~/.t3` deletes T3's threads and settings. Claude's own transcripts in `~/.claude/projects` stay.
4. **PowerShell:** `winget uninstall --id T3Tools.T3Code`, and take the two timeouts out of `.wslconfig`.
5. **claude:** take the four `mcp__t3-code__` rules out of `~/.claude/settings.json`, and delete `~/.claude/settings.json.before-t3`.
6. **Phone and other computers:** uninstall T3 Code, and Tailscale if you use it for nothing else.

The computer's power settings, and MagicDNS and HTTPS certificates in the tailnet, may stay or be put back by hand.
