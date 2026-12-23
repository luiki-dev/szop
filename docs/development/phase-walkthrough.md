# A phase, end to end

One example phase, from the first commit to the release, showing where each thing happens and in what order. It pulls together the [git workflow](git-workflow.md) ([ADR 0009](../decisions/0009-git-workflow.md)), the testing strategy ([ADR 0007](../decisions/0007-testing-strategy.md)), CI/CD ([ADR 0010](../decisions/0010-ci-cd.md)) and the demo environment ([ADR 0008](../decisions/0008-hosting.md)). The phase is made up; the names, numbers and hashes are only there to make the picture concrete.

**The example:** the roadmap phase *Templates*. When it starts, `main` is at release `v0.3.0` and has no open release PR. While the phase is under review, a Dependabot PR is merged into `main`. At the end, the phase is released as `v0.4.0`.

## Contents

- [Who and what takes part](#who-and-what-takes-part)
- [The whole phase in one graph](#the-whole-phase-in-one-graph)
- [Step by step](#step-by-step)
  - [Step 1 — Brainstorm and spec](#step-1--brainstorm-and-spec)
  - [Step 2 — Implement, task by task, test first](#step-2--implement-task-by-task-test-first)
  - [Step 3 — Check locally while implementing](#step-3--check-locally-while-implementing)
  - [Step 4 — Self-review, then open the PR](#step-4--self-review-then-open-the-pr)
  - [Step 5 — Run the checks the diff calls for](#step-5--run-the-checks-the-diff-calls-for)
  - [Step 6 — Review comments and a fix](#step-6--review-comments-and-a-fix)
  - [Step 7 — `main` moves: update the branch](#step-7--main-moves-update-the-branch)
  - [Step 8 — Repeat a check whose area changed](#step-8--repeat-a-check-whose-area-changed)
  - [Step 9 — The owner merges the phase](#step-9--the-owner-merges-the-phase)
  - [Step 10 — The release PR waits](#step-10--the-release-pr-waits)
  - [Step 11 — The owner merges the release PR](#step-11--the-owner-merges-the-release-pr)
- [What makes a release, and which number changes](#what-makes-a-release-and-which-number-changes)
- [Where each thing lives](#where-each-thing-lives)
- [What runs on which event](#what-runs-on-which-event)
- [When this all exists](#when-this-all-exists)
- [Open points for the releases phase](#open-points-for-the-releases-phase)

## Who and what takes part

| Actor | Where it acts | What it does |
|---|---|---|
| **Claude** | The owner's machine, the branch | Writes the spec, tests and code; builds alone between the approval and the PR; commits; pushes; opens the PR; answers review comments. Never merges, never presses `demo-up`/`demo-down` unless asked. |
| **Owner** | The owner's machine, GitHub | Approves the spec's part 1, validates the result and its summary, tries the app locally, reviews, presses `demo-up`/`demo-down`, merges PRs (the merge is the approval). |
| **CI** (`ci.yml`, `pr-title.yml`, CodeQL) | GitHub Actions | Checks every push to a branch with an open PR, and every push to `main`. |
| **Dependabot** | GitHub | Opens `build(deps)`, `build(deps-dev)` and `ci(deps)` PRs on Mondays. |
| **release-please** (`szop-release[bot]`) | GitHub Actions on `main` | Keeps the release PR up to date; on its merge, tags the version and publishes the GitHub Release. |
| **`demo-up` / `demo-down`** | GitHub Actions → AWS | Build the image if missing, create or update the demo; destroy it (by hand or nightly). |

## The whole phase in one graph

Time flows left to right. `●` is a commit, `M` a merge commit.

```
                                        dependabot/npm_and_yarn/...
                                              ●  (PR #13)
                                             / \
 main ──●───────────────────────────────────●───M13──────────────M12────────────M14───────▶
        │                                          \             /  \           /
      v0.3.0                                        \           /    ●─────────┘
        \                                            \         /     release-please--branches--main--components--szop
         \                                            \       /      (PR #14, szop-release[bot])
          ●───●───●───●───●───●───●───────●────────────M─────┘                  │
          1   2   3   4   5   6   7       8            9                      v0.4.0
          └──────────── feat/templates (PR #12) ──────────┘                   (tag on M14)
                                  ▲                    ▲
                  check:prodlike @ 7 (local)  check:prodlike @ 9 (re-run: a dependency bump came in)
```

| # | Branch | Commit message | Why it is there |
|---|---|---|---|
| 1 | `feat/templates` | `docs(spec): add the templates spec` | The spec, `docs/specs/2026-10-05-PH-28-templates.md`: four parts, part 3 the plan |
| 2 | `feat/templates` | `docs(spec): record the approval of part 1` | The owner approved part 1; the build starts |
| 3 | `feat/templates` | `feat(shared): add template schema` | Spec task 1: the schema and its tests (TDD) |
| 4 | `feat/templates` | `feat(api): add templates endpoints` | Spec task 2: the routes, services and their tests (TDD) |
| 5 | `feat/templates` | `feat(web): start a list from a template` | Spec task 3: the page and its component tests (test-after) |
| 6 | `feat/templates` | `test(e2e): cover the template journey` | Spec task 4: the Playwright journey |
| 7 | `feat/templates` | `docs: update architecture, roadmap and the ADR for templates` | Spec task 5 and `/finish-phase`: living docs, roadmap status, the phase's ADR and the summary in part 4 |
| 8 | `feat/templates` | `fix(web): keep the template name after a failed save` | Answer to a review comment: a **new** commit with a test reproducing the bug, no rewriting |
| 9 | `feat/templates` | `Merge branch 'main' into feat/templates` | *Update branch*: brings Dependabot's change in, because the PR must be up to date with `main` |
| M13 | `main` | `build(deps): bump the npm group (#13)` | The owner merged Dependabot's PR |
| M12 | `main` | `feat(templates): add templates (#12)` | The owner merged the phase: the **PR title** is the merge commit's message |
| — | `release-please--branches--main--components--szop` | `chore(main): release 0.4.0` | release-please's commit: version bump and `CHANGELOG.md` |
| M14 | `main` | `chore(main): release 0.4.0 (#14)` | The owner merged the release PR: **this is the release** |

## Step by step

### Step 1 — Brainstorm and spec

*Where: the owner's machine, then the branch.*

```
 main ──●  v0.3.0
         \
          ●───●            pnpm worktree:add feat/templates
          1   2            cd ../szop-templates
          feat/templates   commit 1: the spec, its plan in part 3   (/start-phase)
                           commit 2: the approval of part 1         (the owner)
```

- The branch name is `type/short-description`; a phase that adds a capability is `feat/…`. It has its own worktree beside the main checkout ([Git workflow](git-workflow.md#1-start-a-branch)).
- `/start-phase` runs the brainstorm with the owner, writes the spec and gets part 1 approved ([ADR 0087](../decisions/0087-autonomous-phases.md)). A small phase has a short spec, never none.
- When the brainstorm starts, the phase's issue moves to 🚧 In progress with its Started date, and the spec's link goes into its Spec field when it is committed ([project tracking](project-tracking.md#how-items-move)).

### Step 2 — Implement, task by task, test first

*Where: the owner's machine, the branch. The owner is away: Claude builds alone and stops only as [the stops](../specs/AGENTS.md#stops) say.*

```
          ●───●───●───●───●───●───●
          1   2   3   4   5   6   7
                  └── one commit per spec task ──┘

 inside one task (commit 4, "feat(api): add templates endpoints"):

   write a failing test ──▶ run it: RED ──▶ write the code ──▶ run it: GREEN ──▶ tidy up ──▶ git commit
   └─────────────────────────── all in the working tree ─────────────────────────────┘   test + code
                                                                                          in one commit
```

- **TDD where [ADR 0007](../decisions/0007-testing-strategy.md), decision 3 says so:** test first for domain rules, services and API routes; test-after for components and pages, in the same task. The spec's part 3 spells the red-green steps out in each task.
- **One commit per task, holding the tests and the code together**, made when the task is green and pushed at once, with the task's boxes ticked and the spec's part 4 kept. The red-green cycle happens in the working tree; it is not recorded as separate commits. Every commit then passes its own tests, so `git bisect` and a demo built from any commit work, and the diff shows the test next to the code it drives.
- On every `git commit`: the **pre-commit** hook formats and lints the staged files, the **commit-msg** hook runs commitlint on the message.
- Pushing the branch (`git push -u origin feat/templates`) is fine at any point: **without an open PR, no CI runs.**

### Step 3 — Check locally while implementing

*Where: the owner's machine.* The demo is only for a PR whose diff changes what only AWS can show; the day-to-day checks are local and take seconds to minutes ([ADR 0005](../decisions/0005-development-environment.md), [ADR 0007](../decisions/0007-testing-strategy.md)).

```
 docker compose up -d        PostgreSQL in a container
 pnpm dev                    SPA (Vite) + API (tsx watch), http://localhost:5173 → try the feature by hand
 pnpm test:watch             Vitest re-runs the affected tests on every save
 pnpm test                   all unit, API and component tests
 pnpm test:e2e               Playwright on a production build, both viewports
 pnpm typecheck              what CI's typecheck job runs
 pnpm lint / format:check    what CI's lint job runs
```

- CI runs the same scripts, so a green local run predicts a green CI run.
- `demo-up` can still be pressed on the branch at any time, for example to try a change to `infra/demo`, but a local check is the default.

### Step 4 — Self-review, then open the PR

*Where: GitHub.*

```
 feat/templates ─── ● 7 ──push──▶  PR #12  "feat(templates): add templates"
                                      │
                                      ├─▶ ci.yml         lint · typecheck · test · e2e · docker
                                      │                  · commits · infra · workflows
                                      │                  · scan-config · scan-image
                                      │                  · plan (only if infra/ changed) → ci-ok
                                      │                  · comment: plan and scans as one PR comment
                                      ├─▶ pr-title.yml   title follows Conventional Commits
                                      └─▶ CodeQL         no new high/critical alerts
```

- Claude finishes the branch with `/finish-phase`: the checks on the final head, a whole-branch review, the findings fixed, filed or dropped by Claude, the ADR and the summary in the spec's part 4, then the PR with the **template** filled in and a phone notification.
- The description has four sections: what and why (bullets, with a link to the spec's summary and the phase ADR), the acceptance criteria and the `Closes #N` lines (the phase's issue and each open point it settles), the definition-of-done labels, and token usage. It does not list the issue changes or the tests.
- The **PR title** matters most: it becomes the merge commit's message on `main`, and release-please reads it.
- CI tests `refs/pull/12/merge`: what `main` would look like after the merge. A newer push cancels the older run.
- Until a check's phase lands, `ci.yml` simply has no such job; the jobs today are listed in [CI/CD](ci-cd.md).

### Step 5 — Run the checks the diff calls for

*Where: the owner's machine; GitHub Actions → AWS only when the diff calls for it.*

```
 /demo-check   reads git diff main...HEAD, the spec's "How the owner validates" and the deferred-checks issue
     │
     ├─ proposes: # | bucket | check | why (from the diff) | who, where
     │            1 | Local  | pnpm check:prodlike         | apps/api/src/ changed (templates routes)
     │            2 | Local  | the spec's behaviors, https://localhost:8443 | the phase's screens
     │            3 | Local  | Lighthouse on a phone profile | apps/web/ changed (a new page)
     ├─ owner: run 1–3
     ├─ Claude: pnpm check:prodlike --keep → Lighthouse; owner: the behaviors in the browser
     └─ one line per check ✅/❌, the PR's "Checked by hand:" filled, pnpm check:prodlike --down
```

The templates phase changes the API and a page, not `infra/`, so `/demo-check` proposes only local checks ([definition of done](definition-of-done.md#the-checks)). The owner chooses which run; a declined check is dropped. The owner reviews the PR commit by commit.

The demo is needed only when the diff changes what only AWS can show: Terraform under `infra/` (beyond a provider lock bump), the demo workflows, a task definition's environment or secrets, or a behavior the spec says needs AWS. Then `/demo-check` adds the AWS rows, and the owner presses `demo-up` on the branch:

```
 owner: Actions ▶ demo-up ▶ ref = <branch>
          │
          ├─ resolve ref → full commit hash of the head
          ├─ ⏸ image and deploy jobs (environment "demo") wait → owner: Review deployments ▶ Approve
          ├─ image job:  ECR has the image? no → build and push szop:<hash>
          ├─ deploy job: terraform apply infra/demo   ~10–15 min (RDS)
          │                                   migrations run as the container starts
          ├─ re-enable the nightly demo-down schedule
          └─ wait for https://szop.dzwoniec.com/api/health → summary: URL, commit, image
 owner and Claude: the list /demo-check sent … done
 owner: demo-down ▶ ref = main ▶ terraform destroy infra/demo   (by hand, right away; no approval)
        safety net: demo-down also runs every night at 01:17 UTC, and does nothing if there is no demo
        both run in the environment "demo-teardown", which only main may use
```

The approval is the owner confirming that they started this run: a deploy nobody pressed, for example from a workflow a branch added, waits there and is rejected ([ADR 0012](../decisions/0012-security-baseline.md), decision 16). A check that could affect AWS without changing it, such as an AWS provider bump, is deferred to the next demo on the deferred-checks issue, at most four phase PRs later.

### Step 6 — Review comments and a fix

*Where: the branch.*

```
          ●───●───●───●───●───●───●───────●
          1                       7       8   fix(web): keep the template name…
                                          │   (a test reproducing the bug first, then the fix)
                                          └─ push → CI runs again on PR #12
```

- Every comment is answered with a **new commit**; no rebase, amend or force push once the PR is open.
- A bug fix starts with a failing test that reproduces it (ADR 0007, decision 3).
- Every review conversation must be **resolved** before the merge button unlocks.

### Step 7 — `main` moves: update the branch

*Where: GitHub, then the branch.*

```
                               dependabot/npm_and_yarn/...  ●  (PR #13)
                                                           / \
 main ──●─────────────────────────────────────────────────●───M13     ← owner merges #13
         \                                                      \
          ●───●───●───●───●───●───●───────●──────────────────────M 9  ← "Update branch"
          1                       7       8                           (merges main INTO the branch)
```

- `build(deps)` is not a releasable change, so release-please opens **no** release PR for M13 (see [what makes a release](#what-makes-a-release-and-which-number-changes)).
- PR #12 is now behind `main`, and the ruleset requires it to be up to date. *Update branch* (or `git merge main` locally) adds merge commit 9. **No rebase**, so hashes 1–8, and the local check at 7, stay valid.
- commitlint ignores merge commits such as 9. CI runs again on the new head.

### Step 8 — Repeat a check whose area changed

*Where: the owner's machine.*

```
 merge 9 brought szop's npm dependencies from M13 into the image
     → it changes what check:prodlike covers: /demo-check proposes it again
 owner: run it → Claude: pnpm check:prodlike --keep … ✅ → --down
 fix 8 changed a React component only
     → no check repeated for it, except Lighthouse if Lighthouse was chosen
```

- A check that passed is repeated only when a later commit changes what it covers ([definition of done](definition-of-done.md#when-a-check-must-be-repeated)). A documentation-only commit repeats none.
- Had the phase needed the demo, a later change in its area would mean `demo-up` again on the branch: with the demo up, the ECS service replaces its tasks one by one (a rolling update), then `demo-down`. `demo-up` and `demo-down` never run Terraform at the same time: each waits for the other's state lock, and neither cancels a running job. `demo-down` destroys with the Terraform code of the commit that was deployed, which `demo-up` records ([ADR 0011](../decisions/0011-design-sanity-check-follow-ups.md), decision 7).
- The `Checks` box of the [definition of done](definition-of-done.md) can now be ticked: every chosen check passed on the head that will be merged.
- Szop has no *rollout* in the usual sense (getting a new version to users, often gradually, with canary releases or feature flags): there are no users, and the demo exists only for a session.

### Step 9 — The owner merges the phase

*Where: GitHub, `main`.*

```
 main ──●──────────────────●───M13──────────────M12
        v0.3.0                   \              /      M12: "feat(templates): add templates (#12)"
                                  ●────────────●9
                                                       GitHub deletes feat/templates on the remote

 push to main triggers:
   ├─ ci.yml              the same checks, on main
   ├─ CodeQL
   └─ release-please.yml  finds a feat since v0.3.0 → opens PR #14 "chore(main): release 0.4.0"
```

The merge also closes the issues named with `Closes #N`, and the project sets them to ✅ Done.

Locally, afterwards:

```bash
git switch main && git pull
git fetch --prune
pnpm worktree:remove ../szop-templates
```

### Step 10 — The release PR waits

*Where: GitHub.*

```
 main ──…──M12──────────────────────▶  (more PRs may be merged here;
             \                          the release PR updates itself each time)
              ●  release-please--branches--main--components--szop
                 chore(main): release 0.4.0
                 ├─ package.json version    0.3.0 → 0.4.0
                 ├─ .release-please-manifest.json
                 └─ CHANGELOG.md            "## 0.4.0 … feat(templates): add templates by @luiki-dev in #12"
```

- The PR is authored by `szop-release[bot]` (the GitHub App), so CI and the required checks run on it like on any PR.
- **The notes list PRs, not commits** ([ADR 0042](../decisions/0042-releases-details.md), decision 1): PR #12 is one line, under its title. Its task commits and the review fix, commit 8, are not listed; they still count towards the version. A PR labelled `skip-changelog` would not be listed at all.
- **An open release PR is only a proposal.** Nothing forces a release now: the owner merges it when the milestone is worth marking, typically after a phase. Until then it collects whatever else is merged.

### Step 11 — The owner merges the release PR

*Where: GitHub, `main`.*

```
 main ──…──M12───────────M14 ──▶ tag v0.4.0 on M14   (immutable: the v* tag ruleset)
             \           /   ──▶ GitHub Release "v0.4.0" with the same notes
              ●─────────┘    ──▶ build, then publish (environment "release", main only):
                                   ECR has szop:0.4.0?
                                     yes → fail: the tag is taken, check its digest (ci-cd.md)
                                     no  → push the image built, with the tag 0.4.0 only
```

- **A version marks the code; it deploys nothing.** Nothing is running at this point, and that is fine.
- To show `v0.4.0` later: `demo-up` with ref `v0.4.0`, then `demo-down`.
- release-please runs again on this push, finds nothing releasable since `v0.4.0`, and opens no PR.

## What makes a release, and which number changes

release-please runs on **every** push to `main`, but it opens or updates the release PR only when `main` holds a **releasable** commit since the last version: a `feat`, a `fix`, a `perf` or a breaking change. Everything else (`docs`, `test`, `refactor`, `build`, `ci`, `chore`) goes to `main` without touching the release PR. The full table of types is in the [git workflow guide](git-workflow.md#2-commit).

| Merged into `main` since `v0.3.0` | Release PR | Next version while in `0.x` | After `1.0.0` (from `1.3.0`) |
|---|---|---|---|
| Only `docs`, `test`, `refactor`, `build`, `ci`, `chore` (a typo fix, a dependency bump) | None | — | — |
| At least one `fix` or `perf`, no `feat` | Opened or updated | `0.3.1` (PATCH) | `1.3.1` |
| At least one `feat` | Opened or updated | `0.4.0` (MINOR) | `1.4.0` |
| A breaking change (`feat!`, `fix!` or a `BREAKING CHANGE:` footer) | Opened or updated | `0.4.0` (MINOR, `bump-minor-pre-major`) | `2.0.0` (MAJOR) |
| A `Release-As: 1.0.0` footer | Opened or updated | `1.0.0` (the MVP is done) | — |

The highest bump wins: a `feat` and three `fix`es since `v0.3.0` make `0.4.0`. And since merging the release PR is a separate choice, a small releasable change (a one-word `fix` in a label) can simply wait in the open release PR for the next milestone.

## Where each thing lives

| Thing | Where | Name or example |
|---|---|---|
| Phase branch | GitHub, deleted after the merge | `type/short-description`: `feat/templates` |
| Branch outside a phase | GitHub | `docs/fix-typo`, `chore/bump-vitest` |
| Dependabot branch | GitHub | `dependabot/npm_and_yarn/…` |
| Release branch | GitHub, kept up to date by release-please, deleted at the merge and created again for the next release | `release-please--branches--main--components--szop` ([ADR 0042](../decisions/0042-releases-details.md), decision 7) |
| Commit message | Every commit | `type(scope): imperative description` |
| PR title → merge commit | `main` | `feat(templates): add templates (#12)` |
| Update-branch merge | The PR branch | `Merge branch 'main' into feat/templates` |
| Release PR / commit | `main` | `chore(main): release 0.4.0` |
| Version tag | git, immutable | `v0.4.0` |
| GitHub Release | GitHub | `v0.4.0`, body = the changelog entry |
| Image for any deploy | ECR, immutable | `szop:<commit hash>` |
| Image of a release | ECR, immutable, the same image | `szop:<hash of M14>` and `szop:0.4.0` |
| Spec | The phase branch, then `main` | `docs/specs/YYYY-MM-DD-PH-NN-<topic>.md` (the phase ID in uppercase; work outside phases leaves it out); specs and plans before [ADR 0087](../decisions/0087-autonomous-phases.md) stay in `docs/superpowers/` |
| Phase issue | GitHub Issues, on the Szop project | `PH-12 First deploy`, label `phase` |
| Open-point issue | GitHub Issues, a sub-issue of its phase | `OP-053 Build the app-wide web baseline`, label `open-point` |
| Demo | AWS, only during a session | `https://szop.dzwoniec.com` |

## What runs on which event

| Event | What runs |
|---|---|
| `git commit` (local) | pre-commit (format, lint), commit-msg (commitlint) |
| Push to a branch **without** a PR | Nothing |
| PR opened, or push to a PR branch | `ci.yml` (with the security scans, and the plan if `infra/` changed, in one PR comment), CodeQL |
| PR opened, title edited, or pushed to | `pr-title.yml` |
| Push to `main` (any merge) | `ci.yml`, CodeQL, `release-please.yml` |
| Release PR merged | release-please tags and publishes the release; the follow-up job tags the image |
| Owner presses `demo-up` | Image build if missing, `terraform apply` of `infra/demo`, health check |
| Owner presses `demo-down`, or every night at 01:17 UTC | `terraform destroy` of `infra/demo` |
| Monday | Dependabot version update PRs |

## When this all exists

This is the target state. The pieces arrive in the [roadmap](../roadmap.md)'s phases that introduce them ([ADR 0009](../decisions/0009-git-workflow.md), decision 16; [ADR 0010](../decisions/0010-ci-cd.md), decision 23):

| From | What works |
|---|---|
| Now (ADR 0009 merged) | Branches, PRs, merge commits only, the `main` and `v*` rulesets, the PR template |
| [PH-01](../roadmap.md#ph-01-monorepo-and-toolchain) | The local loop of step 3, the pre-commit and commit-msg hooks |
| [PH-02](../roadmap.md#ph-02-ci-checks) | CI checks (`ci.yml`, `pr-title.yml`), the required status checks, CodeQL and Dependabot |
| [PH-11](../roadmap.md#ph-11-ci-access-to-aws-and-the-teardown-safety-net), [PH-12b](../roadmap.md#ph-12b-network-and-the-demo-up-button) and [PH-13](../roadmap.md#ph-13-releases) | `demo-up`/`demo-down` (the nightly teardown and a placeholder `demo-up` merged before any demo, [ADR 0011](../decisions/0011-design-sanity-check-follow-ups.md), decision 2), release-please, versioned images |
| [PH-13](../roadmap.md#ph-13-releases), the end of the walking skeleton | The first release, `v0.1.0` |
| When the MVP is done | `1.0.0`, set with a `Release-As: 1.0.0` footer |

Until a piece exists, its step is simply skipped, and the matching [definition-of-done](definition-of-done.md) item in the PR is marked N/A, with the reason.

## Open points for the releases phase

The three details this walkthrough ran into were settled by [PH-13](../roadmap.md#ph-13-releases), after a trial of release-please with merge commits, and are recorded in [ADR 0042](../decisions/0042-releases-details.md):

- **Review fixes and duplicate entries in the changelog** ([OP-025](https://github.com/luiki-dev/szop/issues/89)): the release notes come from GitHub, one line per merged PR, so a phase appears once, under its PR title, and a review fix such as commit 8 does not appear at all (ADR 0042, decision 1).
- **Image version tag format** ([OP-026](https://github.com/luiki-dev/szop/issues/90)): `szop:0.4.0`, without the `v` of the git tag (decision 6).
- **release-please's branch name** ([OP-027](https://github.com/luiki-dev/szop/issues/91)): `release-please--branches--main--components--szop`, accepted as the one exception to the branch naming rule (decision 7).
