# Git workflow

How a change travels from an idea to `main`, and how releases are cut. The decisions and the alternatives behind them are in [ADR 0009](../decisions/0009-git-workflow.md); the GitHub settings that enforce them are listed in [github-settings.md](github-settings.md). Terms are explained in the [glossary](../glossary.md).

## Contents

- [The model in one picture](#the-model-in-one-picture)
- [1. Start a branch](#1-start-a-branch)
- [2. Commit](#2-commit)
- [3. Open a pull request](#3-open-a-pull-request)
- [4. Review](#4-review)
  - [Reviewing a fork's PR](#reviewing-a-forks-pr)
- [5. Keep the branch up to date](#5-keep-the-branch-up-to-date)
- [6. Merge](#6-merge)
- [7. Read the history](#7-read-the-history)
- [8. Release](#8-release)
- [What is enforced, and by what](#what-is-enforced-and-by-what)

## The model in one picture

Szop uses **GitHub flow**: `main` is the only long-lived branch and is always releasable. Every change is made on a short-lived branch and reaches `main` only through a pull request (PR).

```
main ──●─────────────────────●──────────────────●──── (merge commits mark phases)
        \                   / \                /
         ● spec  ● approval  ● task 1 … task n ● docs/fix-typo
         feat/shopping-lists                  (a small change outside a phase)
```

For the whole journey of one example phase, from the first commit to the release and the demo, see the [phase walkthrough](phase-walkthrough.md).

One **roadmap phase** is one branch and one PR. A change outside a phase (a foundation ADR, a typo fix, a dependency bump) gets its own small branch and PR.

## 1. Start a branch

Branch names are `type/short-description`, using the commit types below. The one exception is release-please's own branch, `release-please--branches--main--components--szop` ([8. Release](#8-release)).

```bash
pnpm worktree:add feat/shopping-lists
cd ../szop-shopping-lists
```

**Every branch an agent works on has its own worktree** (a second working directory of the repository, with another branch checked out), so two sessions, or the owner and a session, never switch each other's branch. The main checkout is the owner's.

`pnpm worktree:add <type>/<name>` ([`scripts/worktree.sh`](../../scripts/worktree.sh)) makes it in one step: the folder `szop-<name>` beside the main checkout, on the branch when it exists and otherwise on a new one from `origin/main`; the dependencies; `apps/api/.env` with a database of its own, `szop_<name>`; and the code graph, when graphify is installed.

The rules for an agent:

1. **It works only in its branch's worktree.** In the main checkout it does not switch branches, edit files or run the app. A cloud session has its own clone and needs no worktree.
2. **`/start-phase` makes the worktree** when the bundle is agreed, since the branch's name is known then, and moves the session into it.
3. **The build runs in a session started in the worktree.** Claude Code takes the hooks from the folder where the session started, so a build started from the main checkout would lose its guard when the owner switches branches there.
4. **The containers are shared.** `docker compose down`, `pnpm db:down` and `pnpm image:down` stop the database of every worktree: an agent does not run them. `pnpm db:reset` empties only the database of the worktree it runs in.
5. **A port that is taken may belong to another worktree:** 3000 and 5173 (`pnpm dev`), 3100 (an end-to-end run that was killed), 8080 (`image:up`), 8082 and 8443 (`prodlike:up`). Look at the process's folder (`readlink /proc/<pid>/cwd`) or at `docker ps`, and stop only what you started yourself; otherwise do the rest of the work first and try again.
6. **`pnpm test` may run in several worktrees at once.** `pnpm test:e2e` and the image checks wait for each other by themselves ([`scripts/one-at-a-time.sh`](../../scripts/one-at-a-time.sh)), so an agent runs them in the background, where waiting does not hit a command's time limit. An environment left up with `prodlike:up`, `check:prodlike --keep` or `image:up` holds no lock: `check:image` and `check:prodlike` then refuse to start in another worktree and name the folder it belongs to. Someone may be checking a PR on it, so an agent asks the owner before removing it.

**To look at an agent's branch in the main checkout,** the owner runs `git switch --detach origin/<branch>` and `pnpm install`: git does not check out one branch in two places.

## 2. Commit

Commit messages follow **Conventional Commits**:

```
type(scope): short imperative description

Optional body explaining why the change is needed, when that is not
obvious, wrapped at about 72 characters.

Optional footers, such as BREAKING CHANGE: … or Co-Authored-By: …
```

| Type | For | Effect on the version |
|---|---|---|
| `feat` | A new capability for users | Raises MINOR |
| `fix` | A bug fix | Raises PATCH |
| `docs` | Documentation only | None |
| `test` | Tests only | None |
| `refactor` | Code change that neither fixes a bug nor adds a feature | None |
| `perf` | A performance improvement | Raises PATCH |
| `build` | Build system, dependencies, Dockerfile | None |
| `ci` | CI configuration | None |
| `chore` | Anything else (tooling, housekeeping) | None |

- **The scope is optional**, and when given it must be on the allow-list in `commitlint.config.js` ([ADR 0016](../decisions/0016-toolchain-details.md)): a workspace or test layer (`web`, `api`, `shared`, `e2e`), a feature area, one per requirement area (`lists`, `templates`, …), a kind of doc (`adr`, `spec`, `plan`, `requirements`, `audit`, `roadmap`) or tooling (`infra`, `deps` and `deps-dev` for Dependabot, `main` for release-please, `claude`). A phase's PR title may name its feature area (`feat(templates): add templates`), since the phase spans several workspaces. A PR that needs a new scope adds it to the list.
- **A breaking change** is marked with `!` after the type (`feat(api)!: …`) or a `BREAKING CHANGE:` footer. While Szop is in `0.x`, it raises MINOR.
- **Subjects are imperative**: "add", not "added" or "adds". Read it as "this commit will… add list totals".

Examples:

```
feat(web): add list totals
fix(api): reject empty list names
docs(adr): add ADR 0009 git workflow
build(deps): bump vitest to 3.2
build(deps-dev): bump eslint to 10.12
```

**Within a phase, commits follow the spec's tasks**, each pushed when it is done, so the PR can be reviewed one task at a time.

**One commit per task holds its tests and its code together**, made once the task's tests pass. Test-driven development (TDD, [ADR 0007](../decisions/0007-testing-strategy.md), decision 3) happens in the working tree: write a failing test, see it fail, write the code, see it pass, tidy up, then commit. The plan spells these steps out in each task. Committing the failing test separately would record the TDD cycle in the history, but leave commits that fail their own tests, which breaks `git bisect` and a demo built from such a commit. With test and code together, every commit passes its tests and the diff shows each test next to the code it drives.

Two git hooks run on every commit: the **pre-commit** hook formats and lints the staged files ([ADR 0005](../decisions/0005-development-environment.md), decision 13; see [husky and lint-staged](tools/husky-and-lint-staged.md)), and the **commit-msg** hook runs commitlint, which rejects a message that does not follow the format ([ADR 0009](../decisions/0009-git-workflow.md), decision 9; see [commitlint](tools/commitlint.md)).

## 3. Open a pull request

Before opening the PR, the agent reviews its own changes (the superpowers code review step) and fixes what it finds. Then:

```bash
git push -u origin feat/shopping-lists
gh pr create --title "feat(lists): add shopping lists"
```

`gh` opens an editor with the PR template for the description.

- **The PR title follows Conventional Commits**: it becomes the merge commit's message on `main`.
- **The description follows the PR template** (`.github/pull_request_template.md`): what and why (bullets, with a link to the spec's summary and the phase ADR, or to the ADR the PR adds), the acceptance criteria and the `Closes #N` lines, the definition-of-done labels, and, for a phase PR, token usage.
- **The description closes the PR's issues** with `Closes #N`, one per line: a phase's issue, each open point it settles and, for an ADR made outside a phase, its `adr` issue. The merge closes them, and the project marks them ✅ Done ([project tracking](project-tracking.md)).
- A phase's spec is already on the branch, so the PR shows the design and the plan next to the code.

CI then checks the PR: what runs and how to read a failed run are in [CI/CD](ci-cd.md).

## 4. Review

The owner reviews; the agent addresses the comments.

- **Review commit by commit** in the PR's *Commits* tab, or pick a commit from the *Files changed* tab's commit menu. Each commit is one task of the spec. Look at the whole diff last.
- **Comments are answered with new commits on the branch**, not by rewriting existing ones. Rewriting history during a review (a rebase and force push) hides what changed since the last look, and changes the hashes of commits whose images may already have been checked.
- **Before pushing a follow-up, check that the PR is still open:** `gh pr list --head <branch> --state all`. The owner may have merged it already, and a push to a merged branch reaches nobody; then the follow-up gets a new branch and PR.
- **Every conversation must be resolved** before the merge button unlocks, so no comment is skipped by accident.

### Reviewing a fork's PR

A fork's branch can change the husky hooks and the scripts in `package.json`, and git and pnpm run them as the owner. `HUSKY=0` does not stop the hooks: a fork can force-add files under `.husky/_` (gitignored locally, so a checkout overwrites them), and git runs them directly through `core.hooksPath=.husky/_`, never calling husky's wrapper that reads `HUSKY` ([ADR 0065](../decisions/0065-minor-security-fixes.md), decision 3). Nothing enforces this procedure:

- **Read it on GitHub first:** the *Files changed* tab and CI's results need nothing on the machine.
- **To run it locally, use a fresh clone in a separate directory:** `gh repo clone luiki-dev/szop <directory>`, then `gh pr checkout <N>` there. A fresh clone has no `core.hooksPath`, so no hook runs. Never check a fork's branch out in the working checkout.
- **Never run `pnpm install` or a `pnpm` script in it** until its `package.json`, lockfile and `.husky/` have been read: install runs `prepare` and the dependencies' install scripts. Delete the clone when done.

## 5. Keep the branch up to date

If `main` moves while a branch is open (for example, a release PR was merged), bring it in by **merging `main` into the branch**, which is what GitHub's *Update branch* button does:

```bash
git fetch
git merge origin/main   # in the branch's worktree
```

Rebasing the branch onto `main` would also work, but it gives every commit a new hash; merging keeps them.

GitHub requires the branch to be up to date before merging (the `main` ruleset, [PH-02](../roadmap.md#ph-02-ci-checks)), so what lands on `main` is exactly what CI tested.

## 6. Merge

**Only the owner merges, after approving the PR.** Since [PH-49](../roadmap.md#ph-49-reproducible-docker-sandbox-setup), the `main` ruleset requires one approval, since Claude opens PRs as the [machine account](github-settings.md#the-machine-account), which has Write. The owner approves the machine account's, release-please's and Dependabot's PRs and then merges. GitHub does not let an author approve their own PR, so a PR opened from the owner's account is approved by the owner signed in as the machine account. A new commit after the approval dismisses it. Since [ADR 0077](../decisions/0077-only-the-owner-merges-into-main.md), only the owner's account can merge, and GitHub asks it to tick *Merge without waiting for requirements to be met (bypass rules)* each time: GitHub offers the box only once the PR is approved and green, and it lifts only the `main-merge` ruleset's restriction.

A PR is merged when the [definition of done](definition-of-done.md) is met on the branch. For a phase, that includes the checks `/demo-check` proposes from the diff ([definition of done](definition-of-done.md#the-checks)), covering the PR's final head; a demo on AWS (`demo-up`, [ADR 0010](../decisions/0010-ci-cd.md)) only when the diff changes what only AWS can show ([ADR 0064](../decisions/0064-leaner-demo-check-phase-details.md), decision 1).

The only merge method is a **merge commit**. GitHub deletes the remote branch afterwards. Locally:

```bash
git switch main
git pull
git fetch --prune   # forget remote branches that no longer exist
pnpm worktree:remove ../szop-shopping-lists
```

`worktree:remove` takes away the folder, the local branch and the worktree's databases. It refuses the main checkout, a worktree with uncommitted changes and a branch that is not in `origin/main`. What git ignores goes with the folder, `.sessions/` with its handoffs and notes included. `/finish-phase` names the command for its branch, and `/start-phase` offers to remove the worktrees that are already merged.

## 7. Read the history

Merge commits keep every task commit and mark where each phase landed:

```bash
git log --oneline --first-parent main   # one line per merged PR (phase)
git log --oneline --graph               # every commit, with the branch structure
git bisect start                        # find the commit that introduced a bug,
                                        # down to a single task
```

## 8. Release

Szop uses **Semantic Versioning (SemVer)**, `MAJOR.MINOR.PATCH`, with one version for the whole repository:

- **`0.x` until the MVP is complete.** A `feat` raises MINOR, a `fix` raises PATCH, and a breaking change also raises only MINOR.
- **`1.0.0` marks the finished MVP.**

Releases are cut by **[release-please](tools/release-please.md)**, set up in [PH-13](../roadmap.md#ph-13-releases) ([ADR 0042](../decisions/0042-releases-details.md)). It reads the commits on `main` to work out the next version and keeps an open **release PR** titled like `chore(main): release 0.3.0`, from the branch `release-please--branches--main--components--szop`. The PR raises the version in `package.json` and adds the release's notes to `CHANGELOG.md`, and updates itself as more changes are merged. It is authored by `szop-release[bot]` and checked by CI like any PR.

**The release notes list PRs, not commits:** one line per merged PR, with its title, author and link, as GitHub generates them. So a PR's title is what readers of the notes see. Two kinds of PR are left out:

- Dependabot's, always.
- **PRs labelled `skip-changelog`.** Add the label to a PR whose change readers of the notes do not need, such as Claude Code's settings or the process docs. It only hides the PR from the notes; the version is still worked out from its commits. Add it any time before the release PR is merged: the notes are made again on every push to `main`.

**Merging the release PR is the release.** It creates the `v0.3.0` tag and a GitHub Release with the same notes, and pushes the release commit's image as `szop:0.3.0` (without the `v`). Merge it when a milestone is worth marking, typically after a phase. The first release, `v0.1.0`, comes with [PH-13](../roadmap.md#ph-13-releases), at the end of the walking skeleton.

**`1.0.0`** is set when the MVP is done, with a commit whose footer is `Release-As: 1.0.0`, merged through a PR like any other; an empty commit is enough:

```bash
git commit --allow-empty -m "chore: release 1.0.0" -m "Release-As: 1.0.0"
```

A version marks a state of the code; it deploys nothing. The demo environment can be created from any image, versioned or not ([ADR 0008](../decisions/0008-hosting.md), decision 13); to show a release, press `demo-up` with its tag as the `ref`.

## What is enforced, and by what

| Rule | Enforced by | From |
|---|---|---|
| No direct pushes, force pushes or deletion of `main` | Ruleset for `main` | ADR 0009's merge |
| Every change goes through a PR | Ruleset for `main` | ADR 0009's merge |
| Merge commits only | Ruleset for `main` and repository settings | ADR 0009's merge |
| Review conversations resolved before merging | Ruleset for `main` | ADR 0009's merge |
| Version tags cannot be moved or deleted | Ruleset for `v*` tags | ADR 0009's merge |
| Version tags are created only by release-please | Ruleset for `v*` tags (restrict creations; only the release App bypasses it) | ADR 0011's merge |
| Secrets cannot be pushed | Secret scanning push protection | ADR 0009's merge |
| Staged files formatted and linted | pre-commit hook | [PH-01](../roadmap.md#ph-01-monorepo-and-toolchain) |
| Commit messages follow Conventional Commits | commit-msg hook (commitlint) | [PH-01](../roadmap.md#ph-01-monorepo-and-toolchain) |
| Every commit of a PR follows Conventional Commits, even if the hook was skipped | CI check (commitlint) | [PH-02](../roadmap.md#ph-02-ci-checks) |
| CI green and branch up to date before merging | Ruleset for `main` (required status checks `ci-ok` and the PR title check) | [PH-02](../roadmap.md#ph-02-ci-checks) |
| No new high or critical code scanning alerts | Ruleset for `main` (code scanning results) | [PH-02](../roadmap.md#ph-02-ci-checks) |
| PR title follows Conventional Commits | CI check | [PH-02](../roadmap.md#ph-02-ci-checks) |
| Workflow files are correct and free of known security mistakes | CI checks (actionlint, zizmor) and CodeQL | [PH-02](../roadmap.md#ph-02-ci-checks) |
| An agent never merges a PR | `AGENTS.md`, backed by the command guard, `.claude/hooks/guard-git-push.ts`, and for Claude also by a deny rule in `.claude/settings.json` | ADR 0009's merge; the deny rule from ADR 0012's merge |
| An agent never triggers `demo-up` or `demo-down` unless asked | `AGENTS.md`, backed by the same guard and deny rules | ADR 0011's merge; the deny rule from ADR 0012's merge |
| An agent never force-pushes, deletes remote branches or pushes tags | The deny rules, the command guard for the forms they miss, and `.husky/pre-push`, which git runs for every push of `luiki-dev-claude`, also from a script (and the rulesets, for `main` and `v*` tags). A guard that cannot run refuses every shell command in Claude Code ([ADR 0096](../decisions/0096-push-hook-fails-closed.md)); the other tools are [not verified yet](../operations/codex-and-antigravity.md) | ADR 0012's merge; the hook from ADR 0015's merge |
| Every deploy is approved by the owner | Required reviewer on the `demo` environment; the teardown's `demo-teardown` environment is usable from `main` only | [PH-11](../roadmap.md#ph-11-ci-access-to-aws-and-the-teardown-safety-net) and [PH-12b](../roadmap.md#ph-12b-network-and-the-demo-up-button) |
