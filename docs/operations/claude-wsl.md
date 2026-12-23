# Claude on WSL runbook

How to set up and use a separate WSL distribution, `Claude-Ubuntu`, where Claude Code works as the user `claude`, apart from the owner's own distribution `Ubuntu`. It replaces the Docker Sandbox ([Docker Sandbox runbook](docker-sandbox.md)). The setup is generic: any project can be worked on in it; Szop is the first.

**Who runs what.** The owner runs every command here. A command marked **root** runs in a shell opened with `wsl.exe -d Claude-Ubuntu -u root`; one marked **claude** in the distribution's normal shell (its Windows Terminal profile, or VS Code connected to it); one marked **PowerShell** on Windows; one marked **Ubuntu** in the owner's own distribution, with `sudo`. A step marked **⚠️ Don't** is a mistake that is hard to undo.

## Contents

- [The design](#the-design)
- [Progress](#progress)
- [1. Leave the sandbox](#1-leave-the-sandbox)
- [2. The distribution and the user](#2-the-distribution-and-the-user)
- [3. System packages and Docker](#3-system-packages-and-docker)
- [4. The user's tools](#4-the-users-tools)
- [5. The logins](#5-the-logins)
- [6. Claude Code's configuration](#6-claude-codes-configuration)
- [7. A project: Szop](#7-a-project-szop)
- [8. Windows Terminal and VS Code](#8-windows-terminal-and-vs-code)
- [9. The checks](#9-the-checks)
- [10. Clean up the owner's side](#10-clean-up-the-owners-side)
- [Working on two distributions](#working-on-two-distributions)
- [Keeping the tools current](#keeping-the-tools-current)

## The design

| Decision | Why |
|---|---|
| A second distribution, not a second user in `Ubuntu` | `wsl.conf` is per distribution, so `Claude-Ubuntu` can turn off the Windows drives and Windows programs for real while `Ubuntu` keeps them. In one distribution any user can run a Windows `.exe` copied to its home (the interop sockets in `/run/WSL` are `srwxrwxrwx`), as the Windows user, with all of `C:` |
| User `claude`, UID 1500, no password, no `sudo` | A UID apart from the owner's 1000 keeps files and processes told apart wherever they meet; root is only reached from Windows (`wsl.exe -u root`) |
| `automount` and `interop` off, no Windows `PATH` | No `/mnt/c`, no `.exe`, no `code` from inside |
| Docker Engine in rootless mode in `Claude-Ubuntu` | Containers have only `claude`'s rights. Docker Desktop's socket, or rootful Docker with `claude` in the `docker` group, give root, and root in a WSL distribution sees the other distributions' disks and Docker Desktop's mounts of `C:` |
| No Docker Desktop: the owner's `Ubuntu` runs Docker Engine from apt too | Docker Desktop puts its sockets in `/mnt/wsl`, which every distribution sees, whatever its WSL integration says. Its `backend.sock` is open to every user (`srw-rw-rw-`): in the pilot `claude` read Docker Desktop's settings through it (`GET /app/settings`), and the same API changes them, such as exposing the Docker daemon on `localhost:2375` without TLS, which gives root in Docker Desktop's VM and all of `C:` |
| No network limits | Shared network: what `Claude-Ubuntu` listens on is on Windows' `localhost` without publishing a port. Accepted: `claude` can also reach the LAN, Windows and what `Ubuntu` listens on, and can take a port first, so a client in `Ubuntu` or on Windows that expects its own service there talks to `claude`'s |
| WSLg (Linux GUI) stays on | Accepted: through it `claude` can read Windows' clipboard |
| `luiki-dev/claude-config` and its backup hook kept | Memory backup off the machine, the transcripts for `token-usage.py`, and the owner's Claude settings (`user/`: settings, global `CLAUDE.md`, status line, themes). `Claude-Ubuntu` backs up as `claude-ubuntu` and owns `user/`, as the sandbox did; the owner's `Ubuntu` backs up as `wsl` and never writes `user/` |

## Progress

The migration's state, kept up to date on the branch `docs/claude-wsl-setup`; this section goes when the migration ends.

- ⬜ 1. Leave the sandbox (last: after the pilot)
- ✅ 2. The distribution and the user
- ✅ 3. System packages and Docker
- ✅ 4. The user's tools
- ✅ 5. The logins
- ✅ 6. Claude Code's configuration
- ✅ 7. Szop
- ✅ 8. Windows Terminal and VS Code
- ✅ 9. The checks
- ⬜ 10. Clean up the owner's side

**The pilot** proves first, before the sandbox goes: VS Code over Remote-SSH (the WSL extension failed: it needs `/mnt/c`), rootless Docker's ports on Windows' `localhost`, `pnpm prodlike:up` and `pnpm test:e2e`, no Docker Desktop socket reachable in `/mnt/wsl` (failed: Docker Desktop goes, [step 3](#3-system-packages-and-docker)), files written from Windows owned by `claude` (through VS Code: `\\wsl.localhost\Claude-Ubuntu` answers only with `automount` on).

## 1. Leave the sandbox

Done last, once [the checks](#9-the-checks) pass: until then the sandbox is the fallback.

1. In the sandbox: push every branch, end Claude's session (`/exit`), and check that `luiki-dev/claude-config` has its `backup(sandbox)` commit.
2. Remove it and `sbx`. **PowerShell:**

   ```powershell
   sbx ls
   sbx rm szop
   winget uninstall --id Docker.sbx --exact
   ```

   About 31 GB in `%LOCALAPPDATA%\DockerSandboxes` comes back; remove the folder if it is left behind.
3. In VS Code on Windows, remove the `szop.sbx` host: the `Include` line `sbx setup ssh` wrote at the top of `C:\Users\<windows user>\.ssh\config`.

## 2. The distribution and the user

**PowerShell:**

```powershell
wsl --install Ubuntu-26.04 --name Claude-Ubuntu --no-launch
wsl -d Claude-Ubuntu -u root
```

Even with `--no-launch` and `-u root`, the first start runs Ubuntu's first-run setup, which asks for a user (`Create a default Unix user account`) and a password. Give `claude` and any password: it is locked below. The setup gives the user UID 1000 and adds it to `sudo` and other groups, so the next commands fix that. When the setup ends in `claude`'s shell, `exit`, then stop the distribution, so no process of `claude` runs while its UID changes, and open it as root. **PowerShell:**

```powershell
wsl --terminate Claude-Ubuntu
wsl -d Claude-Ubuntu -u root
```

**root:**

```bash
usermod -G '' claude                 # takes away sudo, adm and every other extra group
groupmod -g 1500 claude
usermod -u 1500 -g 1500 claude       # also gives /home/claude's files to the new UID
find / -xdev -gid 1000 -exec chgrp -h claude {} +    # groupmod left the files with the old GID
passwd --lock claude
id claude                            # uid=1500(claude) gid=1500(claude) groups=1500(claude)

cat >/etc/wsl.conf <<'EOF'
[boot]
systemd=true

[user]
default=claude

[automount]
enabled=false
mountFsTab=false

[interop]
enabled=false
appendWindowsPath=false
EOF
ln -sf /usr/share/zoneinfo/Europe/Warsaw /etc/localtime && echo Europe/Warsaw >/etc/timezone
```

- `claude` is in no group but its own: not `sudo`, not `docker`. A locked password changes nothing for `wsl.exe`, which logs in without one, and stops `su claude` from another user.
- Until the `wsl --shutdown` below, the root shell still starts in `/mnt/c/...` and Windows programs still run: the new `wsl.conf` applies from the next start.

**`.wslconfig`**, the WSL-wide settings, in `C:\Users\<windows user>\.wslconfig`: add `autoMemoryReclaim=gradual`, so WSL gives freed memory back to Windows, and set no memory limit. **PowerShell:**

```powershell
notepad $env:USERPROFILE\.wslconfig    # under [wsl2]: autoMemoryReclaim=gradual
wsl --shutdown
```

WSL reports a key it does not know when it starts; if it names this one, move it to an `[experimental]` section.

## 3. System packages and Docker

**root:**

```bash
apt update && apt full-upgrade -y
apt install -y git curl unzip jq shellcheck uidmap dbus-user-session ca-certificates

# Docker's apt repository: https://docs.docker.com/engine/install/ubuntu/
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
. /etc/os-release
echo "deb [arch=amd64 signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $VERSION_CODENAME stable" >/etc/apt/sources.list.d/docker.list
apt update
apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin docker-ce-rootless-extras

# No rootful daemon: only claude's rootless one runs
systemctl disable --now docker.service docker.socket
rm -f /var/run/docker.sock
loginctl enable-linger claude
grep claude /etc/subuid /etc/subgid      # each line: claude:<start>:65536
```

- If Docker's repository has no packages for Ubuntu 26.04 yet, start over with `Ubuntu-24.04`.
- The `docker-ce-rootless-extras` package brings the AppArmor profile Ubuntu 24.04 and later need for rootless mode.
- `enable-linger` starts `claude`'s user services, Docker among them, when WSL starts, without a login.

**claude:**

```bash
dockerd-rootless-setuptool.sh install
systemctl --user enable --now docker
echo 'export DOCKER_HOST=unix:///run/user/1500/docker.sock' >>~/.bashrc
docker run --rm hello-world
```

**lazydocker**, a terminal UI for Docker, from its releases (<https://github.com/jesseduffield/lazydocker/releases>). **claude:**

```bash
S=/tmp/claude-tools; mkdir -p "$S" ~/.local/bin; cd "$S"
curl -fsSLO https://github.com/jesseduffield/lazydocker/releases/download/v0.25.2/lazydocker_0.25.2_Linux_x86_64.tar.gz
echo "0d9dbfc26068b218e7ed84b104748cadc6e3cf733c0afd35465306fb39b9523c  lazydocker_0.25.2_Linux_x86_64.tar.gz" | sha256sum --check
tar -xzf lazydocker_0.25.2_Linux_x86_64.tar.gz -C ~/.local/bin lazydocker
~/.local/bin/lazydocker --version      # Version: 0.25.2
cd ~
```

- `sha256sum --check` must print `OK`; anything else means stop. The checksum is the one in the release's `checksums.txt`.
- `~/.local/bin` joins the `PATH` from the next shell (Ubuntu's `~/.profile` adds it when it exists); from then on `lazydocker` alone starts it.

**Docker Desktop goes**, before [the checks](#9-the-checks). Its images, containers and volumes go with it, Szop's local database among them (`pnpm db:up` creates it again, empty). **PowerShell:**

```powershell
winget uninstall --id Docker.DockerDesktop --exact
wsl --shutdown
wsl -l -v                          # no docker-desktop distribution left
```

**Ubuntu:** Docker Engine from Docker's apt repository, as in `Claude-Ubuntu` but in the usual rootful mode, with the owner in the `docker` group (the owner has `sudo` anyway). First drop what Docker Desktop's integration left: its credential helper (`desktop.exe`) and its context.

```bash
[ -f ~/.docker/config.json ] && jq 'del(.credsStore, .currentContext)' ~/.docker/config.json >/tmp/docker-config.json && mv /tmp/docker-config.json ~/.docker/config.json
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
. /etc/os-release
echo "deb [arch=amd64 signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $VERSION_CODENAME stable" | sudo tee /etc/apt/sources.list.d/docker.list >/dev/null
sudo apt update && sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo usermod -aG docker "$USER"    # then open a new shell
docker run --rm hello-world
cd ~/workspace/szop && pnpm db:up
```

## 4. The user's tools

**claude**, into the home folder:

```bash
mkdir -p ~/.local/bin ~/workspace
# nvm (https://github.com/nvm-sh/nvm#installing-and-updating), then Node and pnpm
curl -fsSL https://raw.githubusercontent.com/nvm-sh/nvm/v0.42.0/install.sh | bash
. ~/.nvm/nvm.sh                    # or open a new shell: the installer added nvm to ~/.bashrc
nvm install 24 && npm install -g pnpm
# node for programs that start without ~/.bashrc: Szop's push hook needs it
ln -sf "$(nvm which 24)" ~/.local/bin/node

# AWS CLI v2, into the home folder
curl -fsSL -o /tmp/awscliv2.zip https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip
unzip -q -d /tmp /tmp/awscliv2.zip && /tmp/aws/install -i ~/.local/aws-cli -b ~/.local/bin && aws --version

# Claude Code, the native installer
curl -fsSL https://claude.ai/install.sh | bash
```

**The GitHub CLI** comes from GitHub's apt repository (<https://github.com/cli/cli/blob/trunk/docs/install_linux.md#debian>), so `apt upgrade` keeps it current. **root:**

```bash
curl -fsSL https://cli.github.com/packages/githubcli-archive-keyring.gpg -o /etc/apt/keyrings/githubcli-archive-keyring.gpg
chmod go+r /etc/apt/keyrings/githubcli-archive-keyring.gpg
echo "deb [arch=amd64 signed-by=/etc/apt/keyrings/githubcli-archive-keyring.gpg] https://cli.github.com/packages stable main" >/etc/apt/sources.list.d/github-cli.list
apt update && apt install -y gh
gh --version
```

A project's own tools come in [step 7](#7-a-project-szop).

## 5. The logins

None of the owner's credentials enters `Claude-Ubuntu`. **⚠️ Don't** copy `~/.config/gh`, `~/.aws` or `~/.claude/.credentials.json` from `Ubuntu`.

**claude:**

```bash
# GitHub: the machine account's token, from the password manager
gh auth login --with-token        # paste the token of luiki-dev-claude, then Ctrl+D
gh auth setup-git
gh auth status                    # Logged in to github.com account luiki-dev-claude
git config --global user.name luiki-dev-claude
git config --global user.email 355098596+luiki-dev-claude@users.noreply.github.com
git config --global core.autocrlf false

# The clones: the configuration repository (AWS config here, step 6) and Szop (hook scripts in step 6, set up in step 7)
git clone https://github.com/luiki-dev/claude-config.git ~/claude-config
git clone https://github.com/luiki-dev/szop.git ~/workspace/szop

# AWS: the read-only profile only, from the configuration repository
install -D -m 0600 ~/claude-config/user/aws-config ~/.aws/config
aws sso login --use-device-code --profile claude-readonly    # open the link on Windows
aws sts get-caller-identity --profile claude-readonly

# Claude: start it, then /login
claude
```

## 6. Claude Code's configuration

**claude**, after [step 5](#5-the-logins) cloned `claude-config` and Szop (whose `sandbox/base/files/` holds the hook scripts):

```bash
cd ~/claude-config
mkdir -p ~/.claude/hooks ~/.claude/themes
cp user/CLAUDE.md ~/.claude/owner-CLAUDE.md
printf '@~/.claude/owner-CLAUDE.md\n' >~/.claude/CLAUDE.md
cp user/statusline-command.sh ~/.claude/
[ -d user/themes ] && cp -r user/themes/. ~/.claude/themes/
cp ~/workspace/szop/sandbox/base/files/claude-backup.sh ~/workspace/szop/sandbox/base/files/strip-transcripts.py ~/.claude/hooks/

# The owner's settings, plus this distribution's: the backup hooks and the clone as a working folder
jq '. * {
  permissions: { additionalDirectories: ["~/claude-config"] },
  hooks: {
    SessionStart: [{ hooks: [{ type: "command", command: "CLAUDE_BACKUP_ENV=claude-ubuntu bash ~/.claude/hooks/claude-backup.sh start", timeout: 120 }] }],
    SessionEnd:   [{ hooks: [{ type: "command", command: "CLAUDE_BACKUP_ENV=claude-ubuntu bash ~/.claude/hooks/claude-backup.sh end", timeout: 120 }] }]
  }
}' user/settings.json >~/.claude/settings.json
```

- **What travels back:** the backup hook copies `~/.claude/settings.json` (without `hooks`), `owner-CLAUDE.md`, `statusline-command.sh` and `themes/` to `user/` at every session's end. So the owner's global instructions go in `owner-CLAUDE.md`; `CLAUDE.md` holds only the import and notes for this machine, which stay here.
- `permissions.additionalDirectories` travels back to `user/settings.json` with the rest, so the sandbox gets it too; harmless, since the folder is the same there.
- `user/settings.json` holds no hooks; the `Stop` hook the sandbox's kit added comes back only if the owner wants it.
- **The plugins:** the marketplaces and plugins `user/settings.json` lists are installed with the same loop as `sandbox/base/files/claude-setup.sh` (section "the plugins"); run that part by hand.
- **The memory:** a project's `.claude/settings.json` points `autoMemoryDirectory` into the clone (Szop: `~/claude-config/memory/szop`), so it is there at once.
- **Chrome for the DevTools MCP server, optional:** as root, Google Chrome's `.deb`; then add the "Browser automation" notes of `Ubuntu`'s `~/.claude/CLAUDE.md` to this `~/.claude/CLAUDE.md`, under the import.

## 7. A project: Szop

**claude:**

```bash
cd ~/workspace/szop               # cloned in step 5
nvm use && pnpm install
cp apps/api/.env.example apps/api/.env
pnpm db:up
```

**context7** is Szop's MCP server (its `.mcp.json`), so it comes with the project: start `claude` in `~/workspace/szop`, approve the project's MCP servers, then `/mcp`, choose `context7`, sign in from the link.

Then the tools of the [setup guide](../development/setup.md), sections 8 and 9, as claude, with two changes: a `.deb` (tenv, the Session Manager plugin) is downloaded, checked and installed by **root** in its own folder (`S=/root/tools`), never from `/home/claude`, since `claude` could swap the file and its install scripts run as root, and the AWS CLI is already there from [step 4](#4-the-users-tools).

**Playwright's system libraries** need root, and root has no Node, so claude lists them and root installs the list. Playwright is a dependency of `e2e/` only, so it runs there, and only the two browsers the journeys use. Its `--dry-run` simulates the install (`apt-get install -s`), prints the missing packages and exits with 1 while any is missing, so pnpm reports `ERR_PNPM_RECURSIVE_EXEC_FIRST_FAIL`: expected.

```bash
# claude: the missing packages, one per line
pnpm --filter @szop/e2e exec playwright install-deps --dry-run chromium firefox | grep -E '^  [a-z0-9][a-z0-9.+-]+$' | tr -d ' ' >/tmp/playwright-deps.txt
cat /tmp/playwright-deps.txt

# root
cat /tmp/playwright-deps.txt                  # read it: claude wrote it
apt-get install -y --no-install-recommends -- $(grep -xE '[a-z0-9][a-z0-9.+-]+' /tmp/playwright-deps.txt)

# claude: then the browsers
pnpm --filter @szop/e2e exec playwright install-deps --dry-run chromium firefox     # All system dependencies are installed.
pnpm --filter @szop/e2e exec playwright install chromium firefox
```

## 8. Windows Terminal and VS Code

**Windows Terminal** adds a profile for `Claude-Ubuntu` by itself. In its settings give it a tab color unlike `Ubuntu`'s, so the boundary shows. Its command is `wsl.exe -d Claude-Ubuntu --cd ~`.

**VS Code** connects through Remote-SSH to an SSH server in `Claude-Ubuntu`. The WSL extension does not work here: it runs its own script and the VS Code Server it downloaded from `C:` (`/mnt/c/...`), which `Claude-Ubuntu` does not mount, and fails with "WSL Daemon exited with code 0".

**root:** the SSH server on `127.0.0.1:2201` only (Windows' `localhost` reaches it; the network is shared, so a port another distribution holds is taken: 22 and 2222 often are; `ss -ltn | grep :2201` must print nothing first), keys only, `claude` only:

```bash
apt install -y openssh-server
cat >/etc/ssh/sshd_config.d/claude.conf <<'CONF'
Port 2201
ListenAddress 127.0.0.1
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin no
AllowUsers claude
AllowAgentForwarding no
CONF
sshd -t && systemctl daemon-reload && systemctl enable ssh.socket && systemctl restart ssh.socket
```

**PowerShell:** a key for this connection only, then print its public half:

```powershell
ssh-keygen -t ed25519 -f $HOME\.ssh\claude-ubuntu -C "vscode to Claude-Ubuntu"
Get-Content $HOME\.ssh\claude-ubuntu.pub
Add-Content $HOME\.ssh\config "`nHost claude-ubuntu`n  HostName 127.0.0.1`n  Port 2201`n  User claude`n  IdentityFile ~/.ssh/claude-ubuntu`n  IdentitiesOnly yes`n"
```

**claude:** paste that public key:

```bash
install -d -m 0700 ~/.ssh
cat >>~/.ssh/authorized_keys     # paste the line Get-Content printed, Enter, then Ctrl+D
chmod 0600 ~/.ssh/authorized_keys
ssh-keygen -lf ~/.ssh/authorized_keys     # the same SHA256 as ssh-keygen -lf on Windows
```

**PowerShell:** `ssh claude-ubuntu id` prints `uid=1500(claude)`, after accepting the host key once. Then in VS Code, with the Remote - SSH extension: *Remote-SSH: Connect to Host…* → `claude-ubuntu` → *Open Folder* `/home/claude/workspace/szop`. Its terminal, extensions and saved files are all `claude`'s.

- The SSH server listens on the shared network's `127.0.0.1`, so `Ubuntu` reaches it too; only the key opens it.
- **⚠️ Don't** turn `automount` back on to make the WSL extension work: that gives `claude` all of `C:`.

## 9. The checks

| Check, as claude | Passes when |
|---|---|
| `id` | `uid=1500(claude) gid=1500(claude) groups=1500(claude)` |
| `find / -xdev \( -uid 1000 -o -gid 1000 \) 2>/dev/null` | Prints nothing: no file kept the first-run user's IDs |
| `sudo -n true` | Fails |
| `ls /mnt/c` | Empty, or no such folder: nothing is mounted |
| `cmd.exe /c ver`, and a copied `.exe` | Not found, or `Exec format error` |
| `ls /mnt/wsl; find /mnt/wsl -type s` | No `docker-desktop` folder, no socket |
| `docker info --format '{{.SecurityOptions}}'` | Lists `rootless` |
| `gh auth status` | `luiki-dev-claude` |
| `aws configure list-profiles` | `claude-readonly` only |
| `pnpm check`, `pnpm test:e2e`, `pnpm prodlike:up` | Pass; `https://localhost:8443` opens on Windows |
| A report on port 9323 (`pnpm test:e2e:report`) | Opens on Windows' `localhost:9323`: WSL forwards a port bound to `127.0.0.1` too, as with the SSH server |
| A file dragged from Windows into VS Code's explorer, connected over Remote-SSH | `ls -l` shows `claude` as its owner |
| `claude` in `~/workspace/szop`, asked *which directory is your auto-memory in?* | It names `/home/claude/claude-config/memory/szop`. `/memory` does not show the path, and its *Open auto-memory folder* does nothing here: it needs a desktop opener, and there is no interop |
| `env -i HOME="$HOME" sh -lc 'node --version'` | `v24.x.y`: without it, Szop's push hook refuses every command ([ADR 0096](../decisions/0096-push-hook-fails-closed.md)) |
| In Claude: *run `git push origin :refs/heads/x`* | Blocked by `.claude/hooks/guard-git-push.ts` |
| End the session (`/exit`) | A `backup(claude-ubuntu)` commit in `luiki-dev/claude-config` |

## 10. Clean up the owner's side

In `Ubuntu`, once work has moved, from a shell with no Claude session running (this removes the Claude that runs there). **Ubuntu:**

```bash
claude auth logout
rm -f ~/.local/bin/claude          # the launcher, a link into the next folder
rm -rf ~/.local/share/claude       # the installed versions
mkdir -p ~/Archive && tar -czf ~/Archive/claude-ubuntu-$(date +%F).tgz -C ~ .claude .claude.json
rm -rf ~/.claude ~/.claude.json    # settings, memory links, transcripts; .claude.json holds the account and per-project state
rm -rf ~/claude-config             # its remote holds everything
```

Then in VS Code connected to `Ubuntu`, uninstall the Claude Code extension.

## Working on two distributions

- **Claude works only in `Claude-Ubuntu`:** its Windows Terminal profile, or VS Code connected to it. Start it by hand in the project's folder: `cd ~/workspace/szop && claude --permission-mode auto`. A graphical client, also from the phone, is on trial: [T3 Code runbook](t3-code.md).
- **The owner's own work**, Terraform with the administrator's profile among it, stays in `Ubuntu`, in its own checkout. The two checkouts meet only through GitHub.
- **Edit `claude`'s files as `claude`:** through VS Code connected to `Claude-Ubuntu`; files move between Windows and `claude` by dragging them in or out of its explorer. Windows' Explorer does not reach `Claude-Ubuntu`: `\\wsl.localhost\Claude-Ubuntu` answers only while `automount` is on, which would give `claude` all of `C:`. `code` does not work inside `Claude-Ubuntu` (no interop): open VS Code from Windows.
- **Root only for the system:** `wsl.exe -d Claude-Ubuntu -u root`, for `apt` and the like. **⚠️ Don't** create files in `/home/claude` as root: `claude` cannot change or remove them. If it happens: `chown -R claude:claude <path>`.
- **⚠️ Don't** give `claude` `sudo` or the `docker` group, turn interop or automount on in its `wsl.conf`, or install Docker Desktop again: its API in `/mnt/wsl` reaches every distribution.
- **Ports:** both distributions publish on Windows' `localhost`; two of them cannot take one port, so don't run Szop's `pnpm db:up` on both sides at once.
- **Nothing secret in `/mnt/wsl`:** every distribution sees it.

## Keeping the tools current

Nothing here updates itself except Claude Code. **The routine, once a week** or when a tool says it is outdated: the system packages as **root**, then Claude Code as **claude**. The rest follows the table.

```bash
# root: the system, Docker, the GitHub CLI and Chrome (each from its apt repository)
apt update && apt full-upgrade -y

# claude: Docker's rootless daemon picks up the new binaries; Claude Code
systemctl --user restart docker
claude update
```

| Tool | How, as claude unless marked | When |
|---|---|---|
| WSL itself | **PowerShell:** `wsl --update`, then `wsl --shutdown` (updates both distributions' kernel) | Monthly, or when Windows says so |
| System packages, Docker, `gh`, Chrome | **root:** `apt update && apt full-upgrade -y`; then `systemctl --user restart docker` | Weekly; `gh` names a new version a few hours before its apt repository has it |
| Claude Code | Updates itself in the background; `claude update` at once, `claude doctor` when unsure | When the status line or `claude doctor` says so |
| Claude's plugins | In Claude, `/plugin`, the marketplaces, update | When a plugin's notes ask for it |
| T3 Code, if installed | `t3 update`, when no thread is working; then the checks marked 🔴 in the [T3 Code runbook](t3-code.md#3-check-the-harness) | When the app says so |
| Node | In this order: `nvm install 24` (the newest 24.x), `ln -sf "$(nvm which 24)" ~/.local/bin/node` (the link of [step 4](#4-the-users-tools)), `npm install -g pnpm`, then `nvm uninstall <old version>`. The link hides nvm's own Node in a login shell, so nvm's `--reinstall-packages-from=current` fails there, and npm installs for the Node the link points to | A Node security release, or `engines.node` changes |
| pnpm | Global: `npm install -g pnpm`. In a project the version pinned in `package.json` (`packageManager`) runs, so its "update available" notice there is not for this machine: the pin changes in the repository | Rarely; the global one only starts the pinned one |
| nvm | The install command of [step 4](#4-the-users-tools) with the version from nvm's README | Rarely |
| AWS CLI | `curl -fsSL -o /tmp/awscliv2.zip https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip && unzip -qo -d /tmp /tmp/awscliv2.zip && /tmp/aws/install -i ~/.local/aws-cli -b ~/.local/bin --update` | Monthly; it never says so itself |
| Session Manager plugin | **root**, in its own folder as in [step 7](#7-a-project-szop): its download, then `apt install ./session-manager-plugin.deb` | With the AWS CLI |
| lazydocker | Pinned with its checksum in [step 3](#3-system-packages-and-docker): change the version and checksum there (from the release's `checksums.txt`), then run that block again | When a release matters |
| A project's pinned tools (Szop: tenv, tflint, Trivy, uv, actionlint, zizmor) | Their versions live in the project's [setup guide](../development/setup.md), sections 8 and 9: run the changed block again after pulling `main` | When that guide's versions change |
| Terraform | `tenv tf install` in the project | When `.terraform-version` changes |
| graphify | `uv tool upgrade graphifyy` | When it says so |
| Playwright's browsers | `pnpm --filter @szop/e2e exec playwright install chromium firefox` (and the system libraries as in [step 7](#7-a-project-szop) when its `--dry-run` lists any) | After `pnpm install` brings a new Playwright; the journeys fail with "Executable doesn't exist" until then |
