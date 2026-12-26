# Scripts

Every script Szop defines, in one place: what it runs, when to run it, and what else runs it. The scripts live in `package.json` files; `pnpm <script>` runs one from the repository root. The guides explain each in context: the [setup guide](setup.md) for getting started, the [testing guide](testing.md) for the test suites, the [CI/CD guide](ci-cd.md) for what CI runs.

## Contents

- [Running the app](#running-the-app)
- [The database and the container image](#the-database-and-the-container-image)
- [Checks](#checks)
- [Tests](#tests)
- [Formatting](#formatting)
- [Run by tools, not by hand](#run-by-tools-not-by-hand)
- [Scripts of the workspace packages](#scripts-of-the-workspace-packages)
- [Adding a script](#adding-a-script)

## Running the app

| Script | Purpose | Runs | When | Needs |
|---|---|---|---|---|
| `pnpm dev` | Run the dev environment | `pnpm -r --parallel dev`: the API with tsx in watch mode (its log through pino-pretty) and Vite's dev server, side by side | Working on the code: open `http://localhost:5173`; both reload on save | PostgreSQL (`pnpm db:up`), `apps/api/.env` |
| `pnpm build` | Build the web app for production | `pnpm -r build`: Vite's production build of the web app into `apps/web/dist`, with its `.br` and `.gz` copies and the first-screen budget check | Before `pnpm start`; `pnpm test:e2e` runs it itself | — |
| `pnpm start` | Run Szop the production way | The API's `start`: `node --env-file=.env src/server.ts` with `APP_ORIGIN` set to `http://localhost:3000` (the `.env`'s is Vite's, and Better Auth refuses any other origin; an `APP_ORIGIN` already in the environment wins), which serves the API and the built page on `http://localhost:3000`. Open it as `localhost`, not `127.0.0.1`: a different origin | Running the app the production way, without Docker | `pnpm build` first, PostgreSQL, `apps/api/.env` |

## The database and the container image

These call Docker Compose with `compose.yaml` ([Docker Compose](tools/docker-compose.md), [Docker](tools/docker.md)); Docker must be running.

| Script | Purpose | Runs | When |
|---|---|---|---|
| `pnpm worktree:add <type>/<name>` | Make the worktree of a branch | `scripts/worktree.sh add`: the folder `../szop-<name>` on the branch, new from `origin/main` when it does not exist, its dependencies, its `apps/api/.env`, its database `szop_<name>` in the shared container, and the code graph when graphify is installed | At the start of a branch ([Git workflow](git-workflow.md#1-start-a-branch)) |
| `pnpm worktree:remove ../szop-<name>` | Remove a merged branch's worktree | `scripts/worktree.sh remove`: removes the folder, the local branch, and the worktree's databases and test roles. It refuses the main checkout, uncommitted changes and a branch that is not in `origin/main` | After the merge |
| `pnpm db:up` | Start the local services | `docker compose up -d --wait`: starts PostgreSQL, Redis and Mailpit and waits until they are healthy | Before `pnpm dev`, `pnpm start` and the tests, whenever they are not running |
| `pnpm db:down` | Stop the local services | `docker compose stop`: stops them and keeps their containers and the database's data | To free the machine's resources; `pnpm db:up` brings it back at once. It stops them for every worktree, so an agent does not run it |
| `pnpm db:reset` | Wipe this checkout's database | `scripts/db-reset.sh`: starts the services when they are down, then drops and creates again the database that `apps/api/.env` names. The other worktrees' databases stay | When the API refuses to start because the database's migrations do not match the code's ([the migration check](tools/drizzle.md#the-migration-check)), or to start from empty. To remove everything, the test databases included, the owner runs `docker compose down --volumes` |
| `pnpm image:up` | Start Szop in containers | `docker compose --profile app up --build`: builds the container image and runs it next to PostgreSQL, in the foreground, on `http://127.0.0.1:8080` | Trying the app as AWS will run it. Ctrl+C stops it; `pnpm image:up -d --wait` runs it in the background |
| `pnpm image:down` | Stop and remove Szop's containers | `docker compose --profile app down`: removes the app's and PostgreSQL's containers (the data stays in its volume) | After `pnpm image:up`. Then `pnpm db:up` brings PostgreSQL back for `pnpm dev` and the tests |
| `pnpm check:image` | Prove the container image works | `scripts/check-image.sh`: builds the image, starts it next to PostgreSQL, checks that it is healthy, runs as `node`, serves the page and reports the commit it was built from and the release version in `/api/health`, then removes it | After changing the `Dockerfile`, `.dockerignore`, `compose.yaml` or the dependencies. CI's `docker` job runs it with `--no-build` on every code PR |
| `pnpm check:scale` | Prove two instances work together | `scripts/check-scale.sh`: builds the image, starts two of it (`app-a`, `app-b`) behind nginx on a fresh database `szop_scale` (the `scale` profile), checks that both become healthy, that 10 requests through nginx reach both, that each migration is recorded once and that of 15 new guests exactly 10 pass, so both count the limit together in Redis, then removes them, the database and their counters | After changing anything about startup, the migrations, the database connection, the limits or `compose.yaml`. CI's `docker` job runs it with `--no-build` after `check:image` |
| `pnpm check:prodlike` | Check a production-like copy on this machine | `scripts/check-prodlike.sh`: makes a throwaway certificate authority and certificates with `openssl` in `.prodlike/certs/`, builds the image, starts the `prodlike` profile (TLS-only PostgreSQL, `db-setup`, the app, nginx with TLS) on a fresh database, checks `/api/health` over HTTPS with the commit, the redirect from `http://localhost:8082`, HSTS and the CSP, that the app reaches PostgreSQL over TLS only, and runs the Playwright project in `e2e/prodlike/` (the `__Host-` cookie, no console message or CSP violation on any screen), then removes the profile. `--no-build` uses the image as it is, `--keep` leaves it up at `https://localhost:8443` (after a failure too), `--down` removes a kept one ([Docker](tools/docker.md#the-prodlike-profile)) | When `/demo-check` proposes it and the owner chooses it ([ADR 0064](../decisions/0064-leaner-demo-check-phase-details.md), decision 2); needs Docker and `openssl`. Never in CI |
| `pnpm prodlike:up` | Start the production-like copy and leave it up | `scripts/check-prodlike.sh --keep`: the same checks as `check:prodlike`, then the environment stays at `https://localhost:8443`. | To look at the app over HTTPS, run Lighthouse or check on a phone; needs Docker and `openssl` |
| `pnpm prodlike:down` | Remove the production-like copy | `scripts/check-prodlike.sh --down`: removes the profile's containers, volume and network, never the developer's database | After `pnpm prodlike:up` or `check:prodlike --keep` |

**One at a time across the worktrees:** `check:image`, `check:scale`, `check:prodlike`, `prodlike:up` and `check:scan` all build `szop:local`, so they run under `scripts/one-at-a-time.sh`: a second one says that it waits and starts when the first ends. `test:e2e` waits the same way for another end-to-end run. CI runs the scripts directly. `check:image`, `check:prodlike` and `prodlike:up` also refuse to start while the environment they would replace is up from another worktree (`scripts/refuse-foreign.sh`).

`db:reset` does not stop a running app, which loses its connections and its tables: start it again afterwards, so it migrates the empty database. `image:down` takes the profile with it on purpose: a plain `docker compose down` leaves out every service behind a profile and warns that the network is still in use ([Docker](tools/docker.md#everyday-use)).

## Checks

The same commands CI runs in its jobs ([CI/CD](ci-cd.md#the-jobs)); run them before pushing, all five at once with `pnpm check`.

| Script | Purpose | Runs | CI job |
|---|---|---|---|
| `pnpm check` | Run the everyday checks in one go | `pnpm lint && pnpm format:check && pnpm check:translations && pnpm typecheck && pnpm test`, in that order, stopping at the first failure. Needs PostgreSQL (`pnpm db:up`) for the tests | — (CI runs its parts as `lint`, `typecheck` and `test`) |
| `pnpm lint` | Find code problems | `eslint .`: ESLint over the whole repository ([ESLint](tools/eslint.md)) | `lint` |
| `pnpm format:check` | Check the formatting | `prettier --check .`: lists the files Prettier would change, and fails if there are any ([Prettier](tools/prettier.md)) | `lint` |
| `pnpm check:translations` | Check that the catalogs of texts match the code | `scripts/check-translations.sh`: `lingui extract` for both apps and `lingui compile` for the API, then fails when a committed catalog changed. The change is left in the working tree, to translate and commit | `lint` |
| `pnpm typecheck` | Check the types | `tsc --noEmit` for the root, then each package's own `typecheck` ([TypeScript](tools/typescript.md)) | `typecheck` |
| `pnpm check:infra` | Check the Terraform code | `scripts/check-infra.sh`: `terraform fmt -check`, then `terraform init -backend=false` and `terraform validate` in every module under `infra/`, then tflint; no AWS access ([Terraform](tools/terraform.md), [tflint](tools/tflint.md)). Needs the tools of the [setup guide](setup.md#8-terraform-tflint-and-the-aws-cli) | `infra` |
| `pnpm check:workflows` | Check the workflow files | `scripts/check-workflows.sh`: `actionlint` over every workflow, then `zizmor --offline .github`; no network access, so zizmor's online audits are skipped ([actionlint](tools/actionlint.md), [zizmor](tools/zizmor.md)). Needs the tools of the [setup guide](setup.md#9-actionlint-zizmor-and-uv). No CI job runs the script: CI's `workflows` job runs the two tools directly, with zizmor's online audits | — |
| `pnpm check:scan` | Scan the code and the image for security problems | `scripts/scan.sh all`: `scan.sh config`, Trivy over the Terraform code under `infra/` and the `Dockerfile` (`CRITICAL` and `HIGH` findings fail it, `MEDIUM` and `LOW` are listed, and so are the exceptions the code accepts with `# trivy:ignore` comments), then `scan.sh image`, which builds `szop:local` and scans it for known vulnerabilities (only a fixable `CRITICAL` or `HIGH` in a Node package fails it; the others are counted or listed). `scripts/scan.sh image --no-build` skips the build ([Trivy](tools/trivy.md)). Needs Trivy from the [setup guide](setup.md#8-terraform-tflint-and-the-aws-cli) and Docker | `scan-config` and `scan-image` (pull requests only; each runs its half, `scan-image` on the image `docker` saved) |

## Tests

How to run, filter and read them: the [testing guide](testing.md#running-the-tests).

| Script | Purpose | Runs | When | CI job |
|---|---|---|---|---|
| `pnpm test` | Run the tests | `vitest run`: every Vitest project once (API, database, component, unit and hook tests) | Before every push; needs PostgreSQL | `test` (as `test:coverage`) |
| `pnpm test:watch` | Rerun the tests while coding | `vitest`: stays running and reruns the tests a change affects | While writing code or tests | — |
| `pnpm test:coverage` | Run the tests and measure coverage | `pnpm test --coverage`: the same tests, plus a coverage report in `coverage/` | To see which code the tests reach | `test` |
| `pnpm test:mutation` | Judge whether the tests check anything | `stryker run`: mutates the application code and reruns the tests for each change ([StrykerJS](tools/stryker.md)); the report is `reports/mutation/mutation.html`. Accepts Stryker's flags, such as `--mutate <file>` | At the end of a phase, and while strengthening a file's tests; needs PostgreSQL | — (no CI job and no hook runs it) |
| `pnpm test:e2e` | Run the end-to-end journeys in real browsers | `pnpm build`, then Playwright's journeys on desktop Chromium, desktop Firefox and an emulated phone ([Playwright](tools/playwright.md)) | After a change to the web app, the API's responses or the security headers; needs PostgreSQL and Playwright's browsers | `e2e` |
| `pnpm test:e2e:report` | Read an end-to-end report | `playwright show-report`: serves the HTML report of the last E2E run, or of a folder given to it | After a failed E2E run, locally or downloaded from CI | — |
| `pnpm check:image` | Prove the container image works | See [the database and the container image](#the-database-and-the-container-image) | — | `docker` |
| `pnpm check:scale` | Prove two instances work together | See [the database and the container image](#the-database-and-the-container-image) | — | `docker` |
| `pnpm check:prodlike` | Check a production-like copy on this machine | See [the database and the container image](#the-database-and-the-container-image) | — | — (by hand only) |

## Formatting

| Script | Purpose | Runs | When |
|---|---|---|---|
| `pnpm format` | Fix the formatting | `prettier --write .`: formats every file Prettier knows (Markdown is excluded by `.prettierignore`) | After a `format:check` failure. The pre-commit hook already formats the staged files |
| `pnpm infra:fmt` | Fix the Terraform formatting | `terraform fmt -recursive infra`: rewrites every `.tf` file under `infra/` in Terraform's own style | After a `check:infra` formatting failure. The pre-commit hook already formats the staged `.tf` files |

## Run by tools, not by hand

| What | Purpose | Runs | Triggered by |
|---|---|---|---|
| `prepare` | Install the git hooks | `husky`: installs the git hooks into `.husky/` | pnpm, after every `pnpm install` ([husky and lint-staged](tools/husky-and-lint-staged.md)) |
| pre-commit hook | Clean up the files being committed | `pnpm exec lint-staged`: ESLint with `--fix` and Prettier on the staged code files, `terraform fmt` on the staged `.tf` files, actionlint and zizmor on the staged workflow files under `.github/` (the same tools as `pnpm check:workflows`, on the staged files only), Prettier on the other staged files | Every `git commit` |
| commit-msg hook | Check the commit message | `pnpm exec commitlint --edit`: checks the message against Conventional Commits ([commitlint](tools/commitlint.md)) | Every `git commit` |

## Scripts of the workspace packages

Each package in the workspace has its own `package.json` scripts. The root scripts call most of them; call one directly with `pnpm --filter <package> <script>`.

| Package | Script | Purpose | Runs | Called by |
|---|---|---|---|---|
| `@szop/api` | `dev` | Run the API in watch mode | `tsx watch --env-file=.env src/server.ts \| pino-pretty` | `pnpm dev` |
| `@szop/api` | `start` | Run the API | `APP_ORIGIN=${APP_ORIGIN:-http://localhost:3000} node --env-file=.env src/server.ts` | `pnpm start` |
| `@szop/api` | `db:generate` | Create a database migration | `drizzle-kit generate`: writes the next migration after a change to `schema.ts` ([Drizzle](tools/drizzle.md)) | By hand: `pnpm --filter @szop/api db:generate`; CI's `lint` job runs it too, to fail on a schema change without its migration |
| `@szop/web` | `dev` | Serve the web app for development | `vite`: the dev server on port 5173 ([Vite](tools/vite.md)) | `pnpm dev` |
| `@szop/web` | `build` | Build the web app | `vite build` | `pnpm build` |
| every package | `typecheck` | Check the package's types | `tsc --noEmit` | `pnpm typecheck` |
| `@szop/web` | `typecheck` | Check the web app's types, and its plain scripts in `public/` | `tsc --noEmit && tsc --noEmit -p tsconfig.public.json`: the second checks `public/*.js` with `checkJs`, since no `tsconfig.json` can sit in `public/`, whose files are served as they are | `pnpm typecheck` |

## Adding a script

- Put it in the root `package.json` when it is run from the root; a package's own script when it belongs to that package, called by a root script or with `--filter`.
- Name it after what it acts on and what it does, in the existing style: `test:e2e`, `db:up`, `check:image`.
- Add its row here, and explain it in the guide where it is used.
