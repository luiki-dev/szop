# Setup guide

How to get from a clean Windows machine to a Szop checkout whose checks pass. It is steps only: each tool's page, linked from its step, explains what the tool is and why Szop uses it. Szop is developed in Windows Subsystem for Linux (WSL) with Ubuntu ([ADR 0005](../decisions/0005-development-environment.md)); every command below runs in the Ubuntu terminal unless a step says otherwise. A Claude Code session in the cloud needs a different setup, in [section 13](#13-claude-code-sessions-in-the-cloud).

## Contents

- [1. Windows: WSL and Ubuntu](#1-windows-wsl-and-ubuntu)
- [2. git](#2-git)
- [3. nvm and Node](#3-nvm-and-node)
- [4. pnpm](#4-pnpm)
- [5. VS Code](#5-vs-code)
- [6. Clone and install](#6-clone-and-install)
- [7. Docker Desktop and the database](#7-docker-desktop-and-the-database)
- [8. Terraform, tflint and the AWS CLI](#8-terraform-tflint-and-the-aws-cli)
- [9. actionlint, zizmor and uv](#9-actionlint-zizmor-and-uv)
  - [Optional: graphify](#optional-graphify)
- [10. Check that everything works](#10-check-that-everything-works)
  - [The end-to-end journeys](#the-end-to-end-journeys)
- [11. Run the API and the page](#11-run-the-api-and-the-page)
  - [Run the production build](#run-the-production-build)
  - [Run the container image](#run-the-container-image)
- [12. What the git hooks do](#12-what-the-git-hooks-do)
- [13. Claude Code sessions in the cloud](#13-claude-code-sessions-in-the-cloud)
  - [Allowed hosts](#allowed-hosts)
  - [All hosts, to paste](#all-hosts-to-paste)
  - [The setup script](#the-setup-script)
  - [At the start of every session](#at-the-start-of-every-session)
  - [What a cloud session cannot do](#what-a-cloud-session-cannot-do)
  - [Keeping the script in step](#keeping-the-script-in-step)
- [14. Claude Code's configuration backup](#14-claude-codes-configuration-backup)
- [15. Coming later](#15-coming-later)

## 1. Windows: WSL and Ubuntu

In **PowerShell run as administrator** (Windows terminal, not Ubuntu):

```powershell
wsl --install -d Ubuntu
```

Restart Windows when asked, then open "Ubuntu" from the Start menu and create the Linux user it asks for. Microsoft's guide: <https://learn.microsoft.com/windows/wsl/install>.

## 2. git

```bash
sudo apt update && sudo apt install -y git
git config --global user.name "Your Name"
git config --global user.email "you@example.com"
git config --global core.autocrlf false
```

`core.autocrlf false` because the repository's `.gitattributes` already handles line endings: line feed (LF) everywhere.

## 3. nvm and Node

Install nvm with the command in its README, which always shows the current version: <https://github.com/nvm-sh/nvm#installing-and-updating>. Then open a new terminal, so nvm is loaded, and install Node:

```bash
nvm install 24
```

Szop needs Node 24.12 or later, the first version whose type stripping is stable, since the API runs its TypeScript files with Node itself in production (`engines.node` is `>=24.12 <25`). The repository's `.nvmrc` holds `24` (the latest 24.x satisfies `engines.node`), so once the repository is cloned (step 6), a plain `nvm install` and `nvm use` in it read the file and pick the same version. The tool page, [Node and nvm](tools/node-and-nvm.md), explains the two files.

## 4. pnpm

```bash
npm install -g pnpm
```

Run it once per Node version. In the repository, pnpm switches to the version pinned in `package.json` by itself. More in [pnpm](tools/pnpm.md).

## 5. VS Code

1. Install VS Code on Windows (not in Ubuntu): <https://code.visualstudio.com/>.
2. Install its "WSL" extension.
3. In the Ubuntu terminal, inside the repository (after step 6), run `code .`. VS Code opens the folder from WSL.
4. Accept the prompt to install the recommended extensions. They are ESLint, Prettier, Vitest, Container Tools, Playwright Test, which runs the end-to-end journeys from the editor ([Playwright](tools/playwright.md#editor)), and Tailwind CSS IntelliSense, which completes the style classes ([Tailwind CSS](tools/tailwind-css.md)).

More in [VS Code](tools/vscode.md).

## 6. Clone and install

Clone into the Linux file system (your home directory, for example `~/workspace`), not under `/mnt/c`, which is slow.

```bash
mkdir -p ~/workspace && cd ~/workspace
git clone https://github.com/luiki-dev/szop.git
cd szop
nvm use
pnpm install
cp apps/api/.env.example apps/api/.env
```

`apps/api/.env` is the API's local configuration. Every variable in it is required (the API refuses to start without one), and `.env.example` documents each. `.env` is git-ignored and never committed.

**An `.env` copied before a setting existed lacks it.** The Redis settings `REDIS_HOST`, `REDIS_PORT`, `REDIS_TLS` and `REDIS_KEY_PREFIX`, added in [PH-39](../roadmap.md#ph-39-redis-in-the-stack), are the latest: an existing `apps/api/.env` needs all four lines from `.env.example`. Before them came the email settings `EMAIL_TRANSPORT`, `EMAIL_FROM`, `SMTP_HOST` and `SMTP_PORT`, added in [PH-18a](../roadmap.md#ph-18a-sending-email): an existing `apps/api/.env` needs all four lines from `.env.example`, or the API refuses to start naming them (locally they send to Mailpit, section 7). Before them came `BETTER_AUTH_SECRET` and `APP_ORIGIN`, added in PH-16a: an existing `apps/api/.env` needs both lines from `.env.example` (any secret of 32 or more characters works locally; the origin is the address the browser opens, `http://localhost:5173` under `pnpm dev`). Before them came `GIT_COMMIT`, added in [PH-12d](../roadmap.md#ph-12d-safe-redeploys): an existing `apps/api/.env` needs the line `GIT_COMMIT=unknown` from `.env.example` (the container image sets the real commit when it is built). Before it came `DATABASE_TLS`, added in [PH-12a](../roadmap.md#ph-12a-app-ready-for-the-cloud): an existing `apps/api/.env` needs the line `DATABASE_TLS=none` from `.env.example` (the local database container has no TLS; the demo uses `verify-full`, [ADR 0033](../decisions/0033-app-ready-for-the-cloud-details.md), decision 5). Before it came `TRUSTED_PROXIES`, added in [PH-06b](../roadmap.md#ph-06b-web-security-baseline), which needs the line `TRUSTED_PROXIES=none` (no proxy sits in front of the API on your machine; [ADR 0025](../decisions/0025-web-security-baseline-details.md), decision 7). Without such a line, the API and the API tests, which read the database settings from the same file, stop with `Invalid configuration` and, for example, `DATABASE_TLS: missing`.

`pnpm install` also sets up the git hooks. Pushing over HTTPS needs credentials: run `gh auth login` (GitHub CLI) or set up Git Credential Manager. If it stops with `ERR_PNPM_IGNORED_BUILDS`, a dependency wants to run an install script; see [pnpm](tools/pnpm.md) before allowing it.

## 7. Docker Desktop and the database

Install Docker Desktop for Windows (not in Ubuntu): <https://docs.docker.com/desktop/setup/install/windows-install/>. In *Settings → Resources → WSL integration*, turn it on for the Ubuntu distribution, and keep Docker Desktop running. Then, from the repository root:

```bash
pnpm db:up
```

`pnpm db:up` runs `docker compose up -d --wait`. It downloads the PostgreSQL, Redis and Mailpit images the first time, starts all three, and ends with a `Healthy` line for each, such as `Container szop-postgres-1 Healthy`. **Redis** holds the counters of the rate limits ([Redis](tools/redis.md)). **Mailpit** catches every email the API sends locally and delivers none; its web UI, at <http://localhost:8025>, shows each one ([Mailpit](tools/mailpit.md)). The database keeps running across restarts of Docker Desktop until `pnpm db:down` (`docker compose stop`), and its data survives `docker compose down`. Details, and how to open `psql`, are in [Docker Compose and PostgreSQL](tools/docker-compose.md).

## 8. Terraform, tflint and the AWS CLI

Szop's infrastructure on AWS is Terraform code in `infra/` ([Terraform](tools/terraform.md)). Five tools work with it, all in Ubuntu:

- **tenv** installs Terraform in the exact version of `.terraform-version`, the way nvm installs Node from `.nvmrc`. Terraform itself is never installed with `apt`, `snap` or a zip.
- **tflint** finds mistakes `terraform validate` does not ([tflint](tools/tflint.md)).
- **Trivy** scans the Terraform code and the `Dockerfile` for security misconfigurations, and the container image for known vulnerabilities ([Trivy](tools/trivy.md)).
- **The AWS CLI v2** signs in to AWS and runs single commands ([AWS CLI](tools/aws-cli.md)).
- **The Session Manager plugin** lets the AWS CLI open a shell in a running container, for debugging the demo.

Each download is checked against its SHA-256 checksum before it is installed; `sha256sum --check` prints `OK`, and anything else means stop. The commands use a scratch folder and the repository at `~/workspace/szop`; adjust the path if yours differs.

```bash
# tenv, which installs Terraform from .terraform-version
S=/tmp/szop-tools; mkdir -p "$S"; cd "$S"
curl -fsSLO https://github.com/tofuutils/tenv/releases/download/v4.15.1/tenv_v4.15.1_amd64.deb
echo "3d1b8afa3b4f1fdc6ac127a349c2547f447e42e36d5be116ee1602bb04a0a5b1  tenv_v4.15.1_amd64.deb" | sha256sum --check
sudo apt install ./tenv_v4.15.1_amd64.deb
cd ~/workspace/szop && tenv tf install && terraform version     # Terraform v1.16.5

# tflint
cd "$S"
curl -fsSLO https://github.com/terraform-linters/tflint/releases/download/v0.64.0/tflint_linux_amd64.zip
echo "cca9d13e2e1d7a2c627af60ff899a3c9b74212899416aeb96ec764d2ef954537  tflint_linux_amd64.zip" | sha256sum --check
mkdir -p ~/.local/bin && unzip -o tflint_linux_amd64.zip -d ~/.local/bin && tflint --version

# Trivy
curl -fsSLO https://github.com/aquasecurity/trivy/releases/download/v0.75.0/trivy_0.75.0_Linux-64bit.tar.gz
echo "c6e65abddb348e25f10549df887045629cf28cc72453cd1c63acb717316b3f3f  trivy_0.75.0_Linux-64bit.tar.gz" | sha256sum --check
tar -xzf trivy_0.75.0_Linux-64bit.tar.gz -C ~/.local/bin trivy && trivy --version     # Version: 0.75.0

# AWS CLI v2: skip if `aws --version` already prints aws-cli/2.x
curl -fsSL -o awscliv2.zip https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip
unzip -q awscliv2.zip && sudo ./aws/install --update && aws --version

# Session Manager plugin
curl -fsSLO https://s3.amazonaws.com/session-manager-downloads/plugin/latest/ubuntu_64bit/session-manager-plugin.deb
sudo apt install ./session-manager-plugin.deb && session-manager-plugin --version

# Back in the repository
cd ~/workspace/szop && pnpm check:infra && pnpm check:scan
```

- If `tflint --version` says `command not found`, `~/.local/bin` did not exist before and is not on your `PATH` yet: close the terminal, open a new one and try again (Ubuntu's `~/.profile` adds the folder when it exists).
- `pnpm check:infra` ends with tflint's output and exits with no `FAIL:` line. What it runs is in [Scripts](scripts.md).
- `pnpm check:scan` prints `BLOCKING (0)` twice (the config scan, then the image scan, which builds the image first and takes a few minutes), the findings that are only listed, and the exceptions the code accepts on purpose, and exits with no `FAIL:` line. What it runs is in [Scripts](scripts.md); the rules and exceptions are in [Trivy](tools/trivy.md).
- Signing in to AWS is not part of this guide: it needs the account set up first, and the [runbook](../operations/demo-environment.md) covers both. Do not run `aws configure` or create access keys.

## 9. actionlint, zizmor and uv

The workflow files in `.github/` are checked by two tools, run before each commit that touches them and by `pnpm check:workflows` ([ADR 0032](../decisions/0032-ci-access-and-teardown-details.md), decision 2):

- **actionlint** finds mistakes in the workflows ([actionlint](tools/actionlint.md)). It checks the shell scripts of `run:` steps through **shellcheck** when it finds it on the `PATH`.
- **zizmor** audits them for security problems ([zizmor](tools/zizmor.md)). It is a Python tool, installed with **uv**, a package manager that puts Python command-line tools in `~/.local/bin`.

The versions are the ones CI runs: actionlint's lives in `.github/workflows/ci.yml` (`ACTIONLINT_VERSION`), zizmor's in the same file (the `version:` of its step); change them together with this section. As in section 8, each archive is checked against its SHA-256 checksum (zizmor comes from PyPI in a pinned version and shellcheck from Ubuntu's packages, so neither has one of ours), and the commands use a scratch folder.

```bash
# shellcheck
sudo apt install -y shellcheck

# uv: skip if `uv --version` already prints a version
S=/tmp/szop-tools; mkdir -p "$S"; cd "$S"
curl -fsSLO https://github.com/astral-sh/uv/releases/download/0.13.0/uv-x86_64-unknown-linux-gnu.tar.gz
echo "1468ebd5a5541121837c5a2817b9972ba6090fa6caa3d142620850a47fb75154  uv-x86_64-unknown-linux-gnu.tar.gz" | sha256sum --check
mkdir -p ~/.local/bin
tar -xzf uv-x86_64-unknown-linux-gnu.tar.gz --strip-components=1 -C ~/.local/bin uv-x86_64-unknown-linux-gnu/uv uv-x86_64-unknown-linux-gnu/uvx
uv --version                                      # uv 0.13.0

# actionlint
curl -fsSLO https://github.com/rhysd/actionlint/releases/download/v1.7.12/actionlint_1.7.12_linux_amd64.tar.gz
echo "8aca8db96f1b94770f1b0d72b6dddcb1ebb8123cb3712530b08cc387b349a3d8  actionlint_1.7.12_linux_amd64.tar.gz" | sha256sum --check
tar -xzf actionlint_1.7.12_linux_amd64.tar.gz -C ~/.local/bin actionlint
actionlint -version                               # 1.7.12

# zizmor
uv tool install zizmor==1.30.1
zizmor --version                                  # zizmor 1.30.1

# Back in the repository
cd ~/workspace/szop && pnpm check:workflows
```

- `sha256sum --check` must print `OK` for each archive; anything else means stop.
- If a command says `command not found`, `~/.local/bin` did not exist before and is not on your `PATH` yet: close the terminal, open a new one and try again, as in section 8.
- `pnpm check:workflows` prints `==> actionlint` and `==> zizmor` and ends with `No findings to report. Good job!`. A missing tool stops it with `FAIL: <tool> not found` and a pointer to this section. What it runs is in [Scripts](scripts.md).
- The pre-commit hook needs these tools too: a commit that stages a workflow, a local action or `dependabot.yml` fails with `command not found` until they are installed.

### Optional: graphify

graphify builds a map of the code that Claude Code sessions query ([graphify](tools/graphify.md); [ADR 0056](../decisions/0056-claude-code-tooling.md), decision 3). Nothing else needs it, and the checks and the cloud sessions work without it. With uv from above:

```bash
uv tool install graphifyy
graphify update .                                 # the first, code-only build
```

## 10. Check that everything works

```bash
pnpm check
pnpm check:workflows
```

`pnpm check` runs, in this order and stopping at the first failure, `pnpm lint`, `pnpm format:check`, `pnpm typecheck` and `pnpm test`. Success looks like this, per script:

- `pnpm lint` (ESLint) and `pnpm typecheck` (the TypeScript compiler) print only the command they ran and exit with no errors or warnings.
- `pnpm format:check` (Prettier) lists the files Prettier would change and exits with an error if there are any; when all is well it prints `All matched files use Prettier code style!`.
- `pnpm test` (Vitest) ends with the lines `Test Files … passed` and `Tests … passed`, with no `failed` in between.
- `pnpm check:workflows` (actionlint and zizmor) ends with `No findings to report. Good job!`.

What each check is, and how it is configured: [TypeScript](tools/typescript.md), [ESLint](tools/eslint.md), [Prettier](tools/prettier.md), [actionlint](tools/actionlint.md), [zizmor](tools/zizmor.md) and [Vitest](tools/vitest.md). CI runs the same scripts, except that it runs `pnpm test:coverage`, which is `pnpm test --coverage`: the same tests, plus coverage, and it runs actionlint and zizmor directly, with zizmor's online audits too. Every script, with what it runs and when, is listed in [Scripts](scripts.md).

### The end-to-end journeys

The end-to-end (E2E) journeys drive a real browser, so Playwright needs its own browsers, downloaded once. With PostgreSQL running (step 7), from the repository root:

```bash
pnpm --filter @szop/e2e exec playwright install --with-deps chromium firefox
```

It downloads Chromium and Firefox to `~/.cache/ms-playwright/` and, because of `--with-deps`, installs the system libraries they need through `apt`, which asks for your `sudo` password. Run it again when Playwright's version changes. Then check:

```bash
pnpm test:e2e
```

Success looks like this: it builds the web app, then Playwright prints one line per test and project, and the run ends with `6 passed` (the number grows with the journeys). What the journeys are and how they are written: the [testing guide](testing.md#writing-an-e2e-journey); the tool: [Playwright](tools/playwright.md).

**If `pnpm test:e2e` hangs at the start and prints nothing,** WSL may be dropping connections to closed ports on `127.0.0.1`. Playwright's first step is to request the test server's address, `http://127.0.0.1:3100/api/health`, before the server exists, and it expects the connection to be refused at once. Test it:

```bash
timeout 3 bash -c 'echo > /dev/tcp/127.0.0.1/3100'
```

`Connection refused` is healthy. If it waits and `timeout` ends it instead, this is the problem. It appeared with WSL's mirrored networking mode (`networkingMode=mirrored` in `C:\Users\<you>\.wslconfig`), where a connection to a closed port on `127.0.0.1` hung for about two minutes instead of failing, so every run stalled. The fix is WSL's default mode, network address translation (NAT): remove the `networkingMode=mirrored` line from `.wslconfig` (or set `networkingMode=nat`), then run `wsl --shutdown` in PowerShell and open Ubuntu again.

## 11. Run the API and the page

PostgreSQL must be running first (section 7). Then one command starts both the API and the web app's dev server (Vite):

```bash
pnpm dev
```

In a second terminal:

```bash
curl http://127.0.0.1:3000/api/health
```

It answers `{"status":"ok","database":{"status":"up","schemaVersion":"0000_init"}}`. In the first terminal the log first shows `migrations applied` with the schema version, then a `Server listening at http://127.0.0.1:3000` line, and nothing for the request: health checks are left out of the log ([ADR 0033](../decisions/0033-app-ready-for-the-cloud-details.md), decision 7). Any other path, such as `curl http://127.0.0.1:3000/api/missing`, logs two lines: `incoming request` and `request completed`, with the status code and the time it took. Vite's own output, with a `Local: http://localhost:5173/` line, is in the same terminal.

- **Ctrl+C** stops both the API and Vite; the API's log says `shutting down` and pnpm prints `Done`.
- **Editing a file** under `apps/api/src` restarts it by itself.
- **A test email:** `pnpm --filter api exec node --env-file=.env src/send-test-email.ts someone@example.com` sends one through the app's own sender, prints `{"msg":"test email sent"}`, and the email appears in Mailpit's UI at <http://localhost:8025>. Any address works: Mailpit keeps them all.
- **With the database stopped** while the API runs, `/api/health` answers `503` with `"down"`; it recovers by itself once the database is back.
- **If it does not start**, `pnpm dev` keeps running and waits for a change after printing the error; fix the cause and save, or press Ctrl+C. `Invalid configuration` followed by variable names means `.env` is wrong: compare it with `.env.example`. `node: .env: not found` means step 6's `cp` was skipped, a `startup failed` line with `EADDRINUSE` means something else already uses the port, which is `PORT` in `.env`, and a `startup failed` line with `ECONNREFUSED` means the database is not running: start it with `docker compose up -d --wait`. `Invalid configuration` naming `DATABASE_…` variables means `.env` predates the database: copy the database block from `.env.example`.

**The page.** The same `pnpm dev` also starts Vite, which serves the web app. With PostgreSQL running, open the address Vite prints, `http://localhost:5173`, in a browser. Open that one, not the API's: Vite forwards the page's `/api` requests to the API, so the browser sees a single address. The page's heading is "Szop", and its menu ends with a Server line, `Server: ok`. It opens a dialog that says:

- **`API: ok`, `Database: up`, `Redis: up` and a `Schema version`** (the name of the latest migration, `0009_simple_harpoon` today): the whole chain works, from the page through the API to PostgreSQL.
- **`Server: problem`, with `API: reachable` and `Database: down`:** the API answers, but cannot reach PostgreSQL. Start it with `pnpm db:up`; the next time the browser tab regains focus (or on a reload) the page updates.
- **`Server: down`, with `API: can't be reached`:** the page got no usable answer. Either the API is not running (Vite's proxy then answers `502` with an empty body, which the page treats as a failure), or `PORT` in `apps/api/.env` is not 3000: the proxy's target is the constant `http://127.0.0.1:3000` in `apps/web/vite.config.ts`, not a setting.
- **`Server: checking…`** shows briefly while the request is in flight.

Any other address, such as `/nowhere`, shows React Router's default error screen: only `/` exists so far.

More in [Vite](tools/vite.md) (the dev server and the proxy), [tsx](tools/tsx.md) (what restarts the API), [pino-pretty](tools/pino-pretty.md) (what makes the log readable) and the [testing guide](testing.md).

### Run the production build

`pnpm dev` is for working on the code. To run the app the way it runs in production, build the web app and let the API serve it, with PostgreSQL running (section 7):

```bash
pnpm build
pnpm start
```

- **`pnpm build`** runs Vite's production build, which writes the web app to `apps/web/dist/`, with a `.br` and a `.gz` copy next to every text file, and prints a line such as `first-screen JavaScript: 109.8 KB Brotli of 200.0 KB (1 chunks)`. It fails when that size passes 200 KB ([Vite](tools/vite.md) explains both).
- **`pnpm start`** runs the API with Node itself, `node --env-file=.env src/server.ts`, not tsx: no watch mode, and the log stays JSON, as in production. Stop it with Ctrl+C.
- **Open `http://localhost:3000`,** the API's own address: it serves the page and `/api` on one port, as in production, with no Vite in between. The page shows the same Server line as in development.

The API finds the build through `WEB_ROOT` in `apps/api/.env`, the folder `pnpm build` writes, given relative to `apps/api`: `WEB_ROOT=../web/dist`. **An `.env` copied before this setting existed lacks it,** and the API then stops with `Invalid configuration` naming `WEB_ROOT`: add the line `WEB_ROOT=../web/dist` from `.env.example`. Until the first `pnpm build`, the folder does not exist, and `pnpm dev` logs a warning about it at startup. Opening a page on the API's own port (`http://localhost:3000`) before the first build also logs a warning per request (`Trying to send a NotFound error inside a 404 handler`) and answers a plain-text 404. Both are harmless, since in development the page is opened on Vite's port, `http://localhost:5173`, and Vite serves it. A new build is picked up when the API restarts.

### Run the container image

The container image is how the app will run on AWS: the API and the built page in one image, run by Docker ([Docker](tools/docker.md)). With Docker Desktop running (section 7):

```bash
pnpm check:image
```

It builds the image (a few minutes the first time, then mostly from Docker's cache), starts it next to PostgreSQL, checks it and removes it again. Success looks like this: it ends with `OK: the image starts, migrates, runs as node (uid 1000) and serves the app`. To keep it running and open it in the browser:

```bash
pnpm image:up
```

Open `http://localhost:8080`: the same page as `pnpm start`, served from inside the container, with the development database. It uses port 8080, so it can run next to `pnpm dev` or `pnpm start`. Stop it with Ctrl+C, and remove its containers with `pnpm image:down`, which also removes PostgreSQL's container (the data stays; `pnpm db:up` brings it back). The two scripts run `docker compose --profile app up --build` and `docker compose --profile app down`: the profile matters, since a plain `docker compose down` leaves out every service behind a profile, so it removes PostgreSQL but leaves the app running, and warns `Network szop_default Resource is still in use`. The [testing guide](testing.md#running-the-tests) explains a failed check.

`pnpm check:prodlike` starts a production-like copy with HTTPS and TLS to the database ([Docker](tools/docker.md#the-prodlike-profile)). Besides Docker it needs `openssl`, which Ubuntu ships (`openssl version` prints it). With `--keep` it stays up at `https://localhost:8443`: its certificate is signed by a throwaway authority made at each run and never installed, so the browser warns once per session; accept the warning to go on.

## 12. What the git hooks do

On every commit, a pre-commit hook formats and lints the staged files (a staged workflow under `.github/` goes through actionlint and zizmor, installed in section 9), and a commit-msg hook checks that the message follows Conventional Commits. See [husky and lint-staged](tools/husky-and-lint-staged.md) and [commitlint](tools/commitlint.md).

The post-commit, post-checkout, post-merge and post-rewrite hooks update graphify's code map after the git operation they are named for. They do nothing when graphify is not installed ([graphify](tools/graphify.md)).

## 13. Claude Code sessions in the cloud

Everything above sets up your own machine. A Claude Code session in the cloud runs in a fresh Linux container instead, created from an image, with the repository cloned into it, and thrown away after a period of inactivity ([ADR 0043](../decisions/0043-cloud-session-setup.md)). Nothing installed in one session is there in the next, so the tools the checks need are installed by a **setup script** that the environment runs when each session starts. The image has Node 22, pnpm, Docker's client, `psql` and Python; it lacks Node 24 (which `engines` requires), Terraform, tflint, Trivy, the AWS CLI, zizmor and actionlint.

### Allowed hosts

A cloud environment reaches the internet through an egress proxy, and only the hosts its network policy allows ( *the cloud environment menu in the session's title bar → Edit → Network access*). A host that is not allowed fails with a refused connection (`curl` prints `CONNECT tunnel failed, response 403`, or exit code 000). The setup script and the checks need these:

| Host | Needed for |
|---|---|
| `nodejs.org` | Node 24 and its checksums |
| `registry.npmjs.org`, `pypi.org`, `files.pythonhosted.org` | pnpm and the project's packages; zizmor |
| `releases.hashicorp.com` | the Terraform binary |
| `registry.terraform.io` | `terraform init`, which downloads the AWS provider: without it `pnpm check:infra` fails at its first step |
| `github.com`, `raw.githubusercontent.com`, `objects.githubusercontent.com` | the release binaries of tflint, its AWS ruleset and Trivy; cloning |
| `api.github.com` | the GitHub API: issues, labels, sub-issues, comments and PRs, through REST |
| `awscli.amazonaws.com` | the AWS CLI |
| `ghcr.io`, `mirror.gcr.io` | Trivy's vulnerability database and its mirror |
| `registry-1.docker.io`, `auth.docker.io`, `production.cloudflare.docker.com` | the container images (`postgres`, `redis`, `axllent/mailpit`, Node) that `pnpm db:up` and `pnpm check:image` pull from Docker Hub: the registry, its sign-in and its file store |
| `proxy.golang.org`, `sum.golang.org` | actionlint, installed with `go install` |
| `servicereference.us-east-1.amazonaws.com` | AWS's list of IAM actions, when a policy is written |

**Worth allowing as well,** because a session reads documentation while it works. Without them it works from memory, which is wrong for what changes often. In order of use:

| Host | Why |
|---|---|
| `docs.aws.amazon.com` | IAM actions, managed policies, service behaviour: every `infra/` change |
| `docs.github.com` | Actions, rulesets, environments, GitHub Apps, release notes: every workflow change |
| `developer.hashicorp.com` | Terraform's language and CLI |
| `aquasecurity.github.io` | Trivy's rules and the syntax of its exceptions |
| `aws.amazon.com` | prices, when a decision weighs cost |
| `mcp.context7.com` | the context7 MCP server ([ADR 0056](../decisions/0056-claude-code-tooling.md)): current documentation of a library, on request |

**For the MVP phases** ([Stage 4](../roadmap.md#stage-4-mvp)), the documentation of what the app is built with: `react.dev`, `reactrouter.com`, `tanstack.com`, `vite.dev`, `vitest.dev`, `fastify.dev`, `orm.drizzle.team`, `zod.dev`, `tailwindcss.com`, `playwright.dev`, `better-auth.com`, `typescriptlang.org`, `pnpm.io`, `www.postgresql.org` and `developer.mozilla.org`.

**Not needed:** `cdn.playwright.dev` (the image carries Playwright's browsers; never run `playwright install` there), `checkpoint-api.hashicorp.com` (Terraform's version check; the setup script sets `CHECKPOINT_DISABLE`).

### All hosts, to paste

Every host of the three groups above, one per line, for *Network access*. Hosts the environment allows already do no harm there. Of these, `docs.github.com`, `developer.hashicorp.com`, `aquasecurity.github.io`, `aws.amazon.com` and the documentation of the MVP phases were refused on 2026-10-23; the rest answered. `mcp.context7.com` was added later and was not tested on that date.

```text
nodejs.org
registry.npmjs.org
pypi.org
files.pythonhosted.org
releases.hashicorp.com
registry.terraform.io
github.com
api.github.com
raw.githubusercontent.com
objects.githubusercontent.com
awscli.amazonaws.com
ghcr.io
mirror.gcr.io
registry-1.docker.io
auth.docker.io
production.cloudflare.docker.com
proxy.golang.org
sum.golang.org
servicereference.us-east-1.amazonaws.com
docs.aws.amazon.com
docs.github.com
developer.hashicorp.com
aquasecurity.github.io
aws.amazon.com
mcp.context7.com
react.dev
reactrouter.com
tanstack.com
vite.dev
vitest.dev
fastify.dev
orm.drizzle.team
zod.dev
tailwindcss.com
playwright.dev
better-auth.com
typescriptlang.org
pnpm.io
www.postgresql.org
developer.mozilla.org
```

Add a host here, and to the table above, when a tool or a phase starts needing it; the table says why each one is there.

### The setup script

*The cloud environment menu in the session's title bar → Edit → Setup script.* The script runs as root, from the directory above the checkout, which is why it starts with `cd szop`. It cannot read the environment's secrets. Versions come from the files that already pin them (`.terraform-version`, `infra/.tflint.hcl`, `packageManager`), except Trivy's, which is pinned here and in `ci.yml`.

```bash
#!/usr/bin/env bash
set -euo pipefail
TMP=$(mktemp -d)
cd szop

# Node 24 (engines: >=24.12 <25) and the pnpm of packageManager
NODE=$(curl -sSf https://nodejs.org/dist/index.json | python3 -c "import json,sys;print([r['version'] for r in json.load(sys.stdin) if r['version'].startswith('v24.')][0])")
curl -sSfL -o "$TMP/node.tar.xz" "https://nodejs.org/dist/$NODE/node-$NODE-linux-x64.tar.xz"
curl -sSfL "https://nodejs.org/dist/$NODE/SHASUMS256.txt" | grep "node-$NODE-linux-x64.tar.xz" | sed "s|node-$NODE-linux-x64.tar.xz|$TMP/node.tar.xz|" | sha256sum -c -
tar xJf "$TMP/node.tar.xz" -C /usr/local --strip-components=1
export PATH=/usr/local/bin:$PATH
npm i -g "pnpm@$(python3 -c "import json;print(json.load(open('package.json'))['packageManager'].split('@')[1])")"

# Terraform, from .terraform-version, checked against HashiCorp's checksums
TF=$(cat .terraform-version); B="https://releases.hashicorp.com/terraform/$TF"
curl -sSfL -o "$TMP/tf.zip" "$B/terraform_${TF}_linux_amd64.zip"
curl -sSfL "$B/terraform_${TF}_SHA256SUMS" | grep linux_amd64.zip | sed "s|terraform_${TF}_linux_amd64.zip|$TMP/tf.zip|" | sha256sum -c -
unzip -oq "$TMP/tf.zip" terraform -d /usr/local/bin

# tflint, and its AWS ruleset by hand: tflint --init asks api.github.com for
# the ruleset's release, which a session may not do for another repository
curl -sSfL -o "$TMP/tflint.zip" https://github.com/terraform-linters/tflint/releases/download/v0.64.0/tflint_linux_amd64.zip
echo "cca9d13e2e1d7a2c627af60ff899a3c9b74212899416aeb96ec764d2ef954537  $TMP/tflint.zip" | sha256sum -c -
unzip -oq "$TMP/tflint.zip" tflint -d /usr/local/bin
RS=$(grep -A2 'plugin "aws"' infra/.tflint.hcl | sed -n 's/.*version *= *"\(.*\)"/\1/p')
RB="https://github.com/terraform-linters/tflint-ruleset-aws/releases/download/v$RS"
curl -sSfL -o "$TMP/tflint-ruleset-aws_linux_amd64.zip" "$RB/tflint-ruleset-aws_linux_amd64.zip"
(cd "$TMP" && curl -sSfL "$RB/checksums.txt" | grep linux_amd64.zip | sha256sum -c -)
P=~/.tflint.d/plugins/github.com/terraform-linters/tflint-ruleset-aws/$RS
mkdir -p "$P" && unzip -oq "$TMP/tflint-ruleset-aws_linux_amd64.zip" -d "$P"

# Trivy, with the checksum of ci.yml
curl -sSfL -o "$TMP/trivy.tgz" https://github.com/aquasecurity/trivy/releases/download/v0.75.0/trivy_0.75.0_Linux-64bit.tar.gz
echo "c6e65abddb348e25f10549df887045629cf28cc72453cd1c63acb717316b3f3f  $TMP/trivy.tgz" | sha256sum -c -
tar xzf "$TMP/trivy.tgz" -C /usr/local/bin trivy

# AWS CLI, zizmor and actionlint
curl -sSfL -o "$TMP/awscli.zip" https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip
unzip -oq "$TMP/awscli.zip" -d "$TMP" && "$TMP/aws/install" --update >/dev/null
pip install -q --break-system-packages zizmor==1.30.1 || pip install -q zizmor==1.30.1
GOBIN=/usr/local/bin go install github.com/rhysd/actionlint/cmd/actionlint@v1.7.12

# Dependencies, and the API's settings for the tests
pnpm install --frozen-lockfile
[ -f apps/api/.env ] || cp apps/api/.env.example apps/api/.env
echo 'export CHECKPOINT_DISABLE=1' >> /etc/profile.d/szop.sh
rm -rf "$TMP"
```

Every download is checked against a checksum (Node's, HashiCorp's, tflint's and Trivy's from `ci.yml`, the ruleset's from its release), as CI does. The script was assembled from steps run one by one in a cloud session; it has not run end to end on a clean container, so the first session after a change shows which command failed.

### At the start of every session

The setup script runs before the session, and a daemon it starts would not outlive it, so two things are done in the session itself. Claude does them when a task needs the tests:

```bash
setsid nohup dockerd > /tmp/dockerd.log 2>&1 < /dev/null &   # Docker's daemon; detached, or it stops with the shell
pnpm db:up                                                    # PostgreSQL, for the API tests
```

### What a cloud session cannot do

- **Reach AWS.** The AWS keys in the environment are placeholders (`aws sts get-caller-identity` answers `InvalidClientTokenId`), by design: CI reaches AWS with OIDC, and `terraform apply` is the owner's step ([definition of done](definition-of-done.md)). A session validates `infra/` with `pnpm check:infra` and `scripts/scan.sh config`; the plan and IAM Access Analyzer run in the PR's checks.
- **Press `demo-up` or `demo-down`,** merge, or write the Szop project's fields: the first two are the owner's, and the project is reachable only through GraphQL, which a session may not call. Issues, labels, sub-issues, comments and PRs work through the REST API.
- **Read another repository** through the GitHub API, such as `terraform-linters/tflint-ruleset-aws`'s releases (hence the manual ruleset install). A public repository can be cloned.
- **Run the checks if Docker is down.** `pnpm check` fails with `Cannot reach PostgreSQL` until `dockerd` and the database are up.

### Keeping the script in step

The script is pasted into the environment's settings, so this page is its master copy, and a change here is not a change there. Its versions and the places they live:

| Pin | Also in | After a bump |
|---|---|---|
| Trivy `0.75.0` and its SHA-256 | `ci.yml` (both scan jobs), [setup, section 8](#8-terraform-tflint-and-the-aws-cli) | change all four; paste the script again |
| tflint `0.64.0` and its SHA-256 | `ci.yml`'s `infra` job, section 8 | the same |
| actionlint `1.7.12` | `ci.yml`, section 9 | the same |
| zizmor `1.30.1` | `ci.yml` (the `version:` of its step), section 9 | the same |
| Terraform, the AWS ruleset, pnpm | `.terraform-version`, `infra/.tflint.hcl`, `packageManager` | nothing: the script reads them |

## 14. Claude Code's configuration backup

Claude Code's memory, its user settings and the statistics of past sessions are kept in the private repository `luiki-dev/claude-config`, so a lost machine or sandbox loses none of them ([ADR 0076](../decisions/0076-docker-sandbox-setup-phase-details.md), decisions 5 and 10). On WSL:

```bash
git clone https://github.com/luiki-dev/claude-config.git ~/claude-config
mkdir -p ~/.claude/hooks
cp ~/workspace/szop/sandbox/base/files/claude-backup.sh ~/workspace/szop/sandbox/base/files/strip-transcripts.py ~/.claude/hooks/
```

Then add two hooks to `~/.claude/settings.json`, next to any already there:

```json
"hooks": {
  "SessionStart": [{ "hooks": [{ "type": "command", "command": "bash ~/.claude/hooks/claude-backup.sh start", "timeout": 120 }] }],
  "SessionEnd": [{ "hooks": [{ "type": "command", "command": "bash ~/.claude/hooks/claude-backup.sh end", "timeout": 120 }] }]
}
```

Szop's `.claude/settings.json` points the memory into the clone (`autoMemoryDirectory`), so nothing else is needed. Run `~/.claude/hooks/claude-backup.sh end` once by hand: the first run copies every transcript, the next ones only the changed. The hook scripts are copied again by hand when they change in `sandbox/base/files/`, never taken from the configuration repository. What the hook copies, and how to resolve a conflict: [Docker Sandboxes, the backup hook](tools/docker-sandboxes.md#the-backup-hook). Building the sandbox Claude works in, and going back to WSL from it: the [Docker Sandbox runbook](../operations/docker-sandbox.md).

## 15. Coming later

- **Spinning the demo up and down** with the buttons, in [PH-11](../roadmap.md#ph-11-ci-access-to-aws-and-the-teardown-safety-net) and [PH-12b](../roadmap.md#ph-12b-network-and-the-demo-up-button), through the [runbook](../operations/demo-environment.md).

This guide grows with those phases.
