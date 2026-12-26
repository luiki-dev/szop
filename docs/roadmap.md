# Roadmap

What is built in which order, and how far along it is. Each **phase** is a brainstorm with the owner, a spec, and a build by Claude ([ADR 0087](decisions/0087-autonomous-phases.md)); one spec, one branch and one PR may cover a bundle of phases. **Stages** group the phases into milestones. Why the roadmap is shaped this way is recorded in [ADR 0014](decisions/0014-roadmap.md), on top of [ADR 0004](decisions/0004-implementation-process.md).

## Contents

- [How it works](#how-it-works)
- [Stage 1: Local foundations](#stage-1-local-foundations)
  - [PH-01 Monorepo and toolchain](#ph-01-monorepo-and-toolchain)
  - [PH-02 CI checks](#ph-02-ci-checks)
- [Stage 2: Walking skeleton, running locally](#stage-2-walking-skeleton-running-locally)
  - [PH-03 API skeleton](#ph-03-api-skeleton)
  - [PH-04 Database](#ph-04-database)
  - [PH-05 SPA skeleton](#ph-05-spa-skeleton)
  - [PH-06a Production build and serving](#ph-06a-production-build-and-serving)
  - [PH-06b Web security baseline](#ph-06b-web-security-baseline)
  - [PH-07 First E2E journey](#ph-07-first-e2e-journey)
  - [PH-08 Container image](#ph-08-container-image)
- [Stage 3: Walking skeleton, deployed and released](#stage-3-walking-skeleton-deployed-and-released)
  - [PH-09 AWS account and Terraform bootstrap](#ph-09-aws-account-and-terraform-bootstrap)
  - [PH-10 Domain and base infrastructure](#ph-10-domain-and-base-infrastructure)
  - [PH-11 CI access to AWS and the teardown safety net](#ph-11-ci-access-to-aws-and-the-teardown-safety-net)
  - [PH-12a App ready for the cloud](#ph-12a-app-ready-for-the-cloud)
  - [PH-12b Network and the demo-up button](#ph-12b-network-and-the-demo-up-button)
  - [PH-36 Scalability and isolation analysis](#ph-36-scalability-and-isolation-analysis)
  - [PH-12c App on ECS and RDS](#ph-12c-app-on-ecs-and-rds)
  - [PH-12d Safe redeploys](#ph-12d-safe-redeploys)
  - [PH-37 Two tasks](#ph-37-two-tasks)
  - [PH-35 Security scanners](#ph-35-security-scanners)
  - [PH-13 Releases](#ph-13-releases)
  - [PH-34 Landing page and demo status](#ph-34-landing-page-and-demo-status)
- [Stage 4: MVP](#stage-4-mvp)
  - [PH-14a Design system](#ph-14a-design-system)
  - [PH-14b App shell](#ph-14b-app-shell)
  - [PH-41 Faster, steadier CI](#ph-41-faster-steadier-ci)
  - [PH-15a Seed catalog, read-only](#ph-15a-seed-catalog-read-only)
  - [PH-15b Mutation testing](#ph-15b-mutation-testing)
  - [PH-16a Guest's first list](#ph-16a-guests-first-list)
  - [PH-16b Workspace from the default data](#ph-16b-workspace-from-the-default-data)
  - [PH-42 Urgent security fixes](#ph-42-urgent-security-fixes)
  - [PH-43 Minor security fixes](#ph-43-minor-security-fixes)
  - [PH-44 Leaner demo check](#ph-44-leaner-demo-check)
  - [PH-16c Managing lists](#ph-16c-managing-lists)
  - [PH-16d Resilient changes](#ph-16d-resilient-changes)
  - [PH-17 List items](#ph-17-list-items)
  - [PH-46 List items polish](#ph-46-list-items-polish)
  - [PH-47 Read-only AWS access for Claude Code](#ph-47-read-only-aws-access-for-claude-code)
  - [PH-48 Docker Sandbox proof of concept](#ph-48-docker-sandbox-proof-of-concept)
  - [PH-49 Reproducible Docker Sandbox setup](#ph-49-reproducible-docker-sandbox-setup)
  - [PH-18a Sending email](#ph-18a-sending-email)
  - [PH-18b Registration](#ph-18b-registration)
  - [PH-18c Login and logout](#ph-18c-login-and-logout)
  - [PH-19 Guest data on login](#ph-19-guest-data-on-login)
  - [PH-50 Visual design review and standardization](#ph-50-visual-design-review-and-standardization)
  - [PH-39 Redis in the stack](#ph-39-redis-in-the-stack)
  - [PH-20 Quotas and rate limits](#ph-20-quotas-and-rate-limits)
  - [PH-21 Shop in a store](#ph-21-shop-in-a-store)
  - [PH-22 Offline state](#ph-22-offline-state)
  - [PH-23 Smart input](#ph-23-smart-input)
  - [PH-24 Catalog browser](#ph-24-catalog-browser)
  - [PH-25 Archive and duplicate](#ph-25-archive-and-duplicate)
  - [PH-26 Catalog and units](#ph-26-catalog-and-units)
  - [PH-51 Units](#ph-51-units)
  - [PH-27 Categories](#ph-27-categories)
  - [PH-54 Categories order schemes](#ph-54-categories-order-schemes)
  - [PH-28 Templates](#ph-28-templates)
  - [PH-29 Password reset and change](#ph-29-password-reset-and-change)
  - [PH-30 Settings and account deletion](#ph-30-settings-and-account-deletion)
  - [PH-52 Keyboard navigation on desktop](#ph-52-keyboard-navigation-on-desktop)
  - [PH-31 Automatic cleanup](#ph-31-automatic-cleanup)
- [Stage 5: Later](#stage-5-later)
  - [PH-45 Internationalization](#ph-45-internationalization)
  - [PH-32 Sharing](#ph-32-sharing)
  - [PH-33 Live updates](#ph-33-live-updates)
  - [PH-38 Autoscaling](#ph-38-autoscaling)
  - [PH-53 Categories and products icons](#ph-53-categories-and-products-icons)
  - [PH-56 Alternative hosting and Szop 24/7](#ph-56-alternative-hosting-and-szop-247)
- [Candidates](#candidates)

## How it works

- **A stage** is a milestone with an exit criterion. It only groups phases: it has no brainstorm, branch or PR of its own.
- **A phase** is the work item: one brainstorm, one branch, one PR (shared with the other phases of its bundle, when it has one), merged when it meets the [definition of done](development/definition-of-done.md). Its ID (`PH-01`, `PH-02`, …) never changes and is never reused; the order is the order on this page.
- **Status lives on GitHub and is mirrored in each stage's table:** ⬜ Not started, 🚧 In progress, ✅ Done, ✖️ Dropped (with the reason). When a phase's work starts, its row gets 🚧 and the spec's link when it is committed; the Plan column says "➖ N/A: in the spec" for a spec under [ADR 0087](decisions/0087-autonomous-phases.md), whose part 3 is the plan (a bounded phase before it has "➖ N/A: bounded"); the PR link follows when the PR opens. Before the merge, the PR sets the row to ✅, which becomes true when the owner merges it.
- **Each phase entry** says:
  - **Goal:** what works when the phase is done. It is also what the hand checks look at.
  - **Delivers:** the requirements and use cases it implements, as links, marked "part" when it delivers only part of one, naming the acceptance criteria it covers where that makes the part clearer; for tooling and infrastructure, what it builds and the ADRs behind it.
  - **Depends on:** what must happen first, when that is more than the order on this page, such as a spike.
  - **Owner steps:** what only the owner can do. The owner's items of the definition of done (applying `infra/base` from the branch, the checks) are named only where a phase needs them for the first time or in an unusual way.
  - **Expected path:** written before [ADR 0087](decisions/0087-autonomous-phases.md), which replaced the full and bounded paths with one spec that scales; kept in the entries as a hint of the phase's weight, not a rule.
  - **Open points:** the phase issue's sub-issues labelled `open-point` on GitHub, and the open points its **Also** section lists; the brainstorm starts from them.
- **Size of the work: set each time** ([ADR 0087](decisions/0087-autonomous-phases.md), decision 5). A phase ends with something working. At the start of a brainstorm Claude proposes a bundle of phases, open points and bugs, with a reason, and the owner approves or changes it; one spec, one branch, one PR and one ADR for the bundle, while each phase keeps its issue. Past what one spec holds, Claude recommends a split, and the owner can ask for one at any time.
- **Changing the roadmap** is expected as phases teach us things. A split phase becomes `PH-16a`, `PH-16b` and so on, and its old ID is retired; a new phase gets the next free number. A change needs an ADR only when it reflects a significant decision ([ADR 0004](decisions/0004-implementation-process.md), decision 6). A new feature goes through the [functional requirements](requirements/functional-requirements.md) first (decision 10).
- **Not on the roadmap:** work outside phases (dependency updates, documentation fixes, ADR-only PRs), and spikes, which run before the phase that needs them and are listed under its "depends on".
- **On GitHub:** each phase, open point, owner step and ADR made outside a phase is an issue on the [Szop project](https://github.com/users/luiki-dev/projects/3). This page is the source of each phase's plan, and the phase issue's body links it; the status lives on GitHub, and the stage tables mirror it ([ADR 0027](decisions/0027-open-points-on-github.md), decisions 3 and 4).

## Stage 1: Local foundations

**Exit:** the repository is a pnpm monorepo whose lint, type and commit message checks run on every commit and every PR, and a failing check blocks the merge.

| Phase | Status | Spec | Plan | PR | Issue |
|---|---|---|---|---|---|
| [PH-01 Monorepo and toolchain](#ph-01-monorepo-and-toolchain) | ✅ Done | [Spec](superpowers/specs/2026-10-02-PH-01-monorepo-and-toolchain-design.md) | [Plan](superpowers/plans/2026-10-02-PH-01-monorepo-and-toolchain.md) | [#11](https://github.com/luiki-dev/szop/pull/11) | [#29](https://github.com/luiki-dev/szop/issues/29) |
| [PH-02 CI checks](#ph-02-ci-checks) | ✅ Done | [Spec](superpowers/specs/2026-10-04-PH-02-ci-checks-design.md) | [Plan](superpowers/plans/2026-10-04-PH-02-ci-checks.md) | [#14](https://github.com/luiki-dev/szop/pull/14) | [#30](https://github.com/luiki-dev/szop/issues/30) |

### PH-01 Monorepo and toolchain

- **Goal:** the repository is a pnpm workspace in strict TypeScript. `pnpm lint` and `pnpm typecheck` pass, staged files are formatted and linted on every commit, and a commit message that does not follow Conventional Commits is rejected.
- **Delivers:** the development environment of [ADR 0005](decisions/0005-development-environment.md): Node pinned, pnpm workspaces, strict ESM TypeScript, ESLint and Prettier, husky with lint-staged, the VS Code settings and `.gitattributes`; commitlint ([ADR 0009](decisions/0009-git-workflow.md), decision 16); `docs/development/setup.md` with a page per tool, and the README's "Development" section.
- **Depends on:** —
- **Owner steps:** set up the machine following `setup.md`.
- **Expected path:** full.
- **Open points:** the sub-issues of [#29](https://github.com/luiki-dev/szop/issues/29).

### PH-02 CI checks

- **Goal:** every PR runs the lint, type and commit message checks in GitHub Actions and has its title checked, and a failing check blocks the merge. CodeQL scans the code and the workflows, and Dependabot proposes updates every week.
- **Delivers:** from [ADR 0010](decisions/0010-ci-cd.md): `ci.yml` with change detection, `lint`, `typecheck`, `commits` and `ci-ok`; `pr-title.yml`; the composite setup action; actionlint and zizmor; `dependabot.yml`; CodeQL's default setup; the Actions settings and the required checks; `docs/development/ci-cd.md` and its tool pages.
- **Depends on:** —
- **Owner steps:** apply the Actions settings (actions pinned to a full commit SHA, a read-only default token, approval for every outside contributor's runs); turn on CodeQL's default setup; add the required checks (`ci-ok` and the PR title check, with branches up to date) to the `main` ruleset, and the code scanning rule once CodeQL has run on `main`.
- **Expected path:** full.
- **Open points:** the sub-issues of [#30](https://github.com/luiki-dev/szop/issues/30).

## Stage 2: Walking skeleton, running locally

**Exit:** `pnpm dev` shows a page that reads the API's status, which reads PostgreSQL. Every test layer has its first test, and CI runs them all, against a production build and in the container image.

| Phase | Status | Spec | Plan | PR | Issue |
|---|---|---|---|---|---|
| [PH-03 API skeleton](#ph-03-api-skeleton) | ✅ Done | [Spec](superpowers/specs/2026-10-05-PH-03-api-skeleton-design.md) | [Plan](superpowers/plans/2026-10-05-PH-03-api-skeleton.md) | [#18](https://github.com/luiki-dev/szop/pull/18) | [#31](https://github.com/luiki-dev/szop/issues/31) |
| [PH-04 Database](#ph-04-database) | ✅ Done | [Spec](superpowers/specs/2026-10-05-PH-04-database-design.md) | [Plan](superpowers/plans/2026-10-05-PH-04-database.md) | [#20](https://github.com/luiki-dev/szop/pull/20) | [#32](https://github.com/luiki-dev/szop/issues/32) |
| [PH-05 SPA skeleton](#ph-05-spa-skeleton) | ✅ Done | [Spec](superpowers/specs/2026-10-07-PH-05-spa-skeleton-design.md) | [Plan](superpowers/plans/2026-10-07-PH-05-spa-skeleton.md) | [#22](https://github.com/luiki-dev/szop/pull/22) | [#33](https://github.com/luiki-dev/szop/issues/33) |
| [PH-06a Production build and serving](#ph-06a-production-build-and-serving) | ✅ Done | [Spec](superpowers/specs/2026-10-08-PH-06a-production-build-and-serving-design.md) | [Plan](superpowers/plans/2026-10-08-PH-06a-production-build-and-serving.md) | [#23](https://github.com/luiki-dev/szop/pull/23) | [#35](https://github.com/luiki-dev/szop/issues/35) |
| [PH-06b Web security baseline](#ph-06b-web-security-baseline) | ✅ Done | [Spec](superpowers/specs/2026-10-10-PH-06b-web-security-baseline-design.md) | [Plan](superpowers/plans/2026-10-10-PH-06b-web-security-baseline.md) | [#158](https://github.com/luiki-dev/szop/pull/158) | [#25](https://github.com/luiki-dev/szop/issues/25) |
| [PH-07 First E2E journey](#ph-07-first-e2e-journey) | ✅ Done | [Spec](superpowers/specs/2026-10-11-PH-07-first-e2e-journey-design.md) | [Plan](superpowers/plans/2026-10-11-PH-07-first-e2e-journey.md) | [#163](https://github.com/luiki-dev/szop/pull/163) | [#36](https://github.com/luiki-dev/szop/issues/36) |
| [PH-08 Container image](#ph-08-container-image) | ✅ Done | [Spec](superpowers/specs/2026-10-12-PH-08-container-image-design.md) | [Plan](superpowers/plans/2026-10-12-PH-08-container-image.md) | [#196](https://github.com/luiki-dev/szop/pull/196) | [#37](https://github.com/luiki-dev/szop/issues/37) |

### PH-03 API skeleton

- **Goal:** the Fastify API starts with `pnpm dev`, `GET /api/health` answers, and the first API test passes locally and in CI.
- **Delivers:** `apps/api`, assembled by `buildApp(deps)` with its configuration and request logging ([architecture](architecture/architecture.md)); `GET /api/health`; Vitest and the first API test ([ADR 0007](decisions/0007-testing-strategy.md)); `docs/development/testing.md`; the `test` job in CI.
- **Depends on:** —
- **Owner steps:** none.
- **Expected path:** full.
- **Open points:** the sub-issues of [#31](https://github.com/luiki-dev/szop/issues/31).

### PH-04 Database

- **Goal:** PostgreSQL runs locally in Docker Compose. The API applies its migrations at startup and reports whether the database is reachable and which schema version it holds. Tests run against isolated test databases, locally and in CI.
- **Delivers:** `compose.yaml` with PostgreSQL and the database's settings in `.env.example`; Drizzle with the first migration, applied at startup ([ADR 0008](decisions/0008-hosting.md), decision 14); a template database per Vitest worker and cleanup between tests ([ADR 0007](decisions/0007-testing-strategy.md), decisions 12 and 13); CI's PostgreSQL from `compose.yaml`.
- **Depends on:** —
- **Owner steps:** have Docker Desktop running, with its WSL integration turned on.
- **Expected path:** full.
- **Open points:** the sub-issues of [#32](https://github.com/luiki-dev/szop/issues/32).

### PH-05 SPA skeleton

- **Goal:** `pnpm dev` serves a page showing the API's status through Vite's proxy, so the slice runs from the single-page application (SPA) through the API to the database.
- **Delivers:** `apps/web` with Vite, React, React Router and TanStack Query ([ADR 0002](decisions/0002-technical-architecture.md)); the development proxy for `/api`; Testing Library and Mock Service Worker (MSW) with the first component test; `packages/shared` with the health response schema, used by the web client, the MSW handlers and the API's health test ([ADR 0021](decisions/0021-spa-skeleton-details.md)).
- **Depends on:** —
- **Owner steps:** none.
- **Expected path:** full.
- **Open points:** the sub-issues of [#33](https://github.com/luiki-dev/szop/issues/33).

### PH-06a Production build and serving

- **Goal:** `pnpm build` and `pnpm start` serve the SPA from the API on one port, compressed and cached, and CI fails a build whose first screen needs more than 200 KB of JavaScript.
- **Delivers:** the API run in production by Node's type stripping, with `packages/shared` from source; the SPA served by `@fastify/static`, precompressed and with the cache headers of [ADR 0013](decisions/0013-visual-design.md), decision 5, and a fallback for client-side routes; the bundle-size gate of [NFR-3](requirements/NFR-non-functional-requirements.md#nfr-3), run by a `build` job in CI ([ADR 0023](decisions/0023-production-build-and-serving-details.md)).
- **Split from:** PH-06 Production build and web baseline, now retired: it held two new concepts, the production build and the web security baseline ([ADR 0014](decisions/0014-roadmap.md), decision 6).
- **Depends on:** —
- **Owner steps:** none.
- **Expected path:** full.
- **Open points:** the sub-issues of [#35](https://github.com/luiki-dev/szop/issues/35).

### PH-06b Web security baseline

- **Goal:** every response carries the security headers and every unsafe request is checked, before the first endpoint that changes data exists. API tests prove the headers, the request checks, the client address behind a forged `X-Forwarded-For` and the tokens stripped from logged URLs.
- **Delivers:** the web baseline of [ADR 0012](decisions/0012-security-baseline.md), decisions 7–9 and 13: `@fastify/helmet` with the Content Security Policy (CSP), HTTP Strict Transport Security (HSTS) and `Referrer-Policy`; the `Sec-Fetch-Site` check and JSON-only bodies on unsafe methods; `TRUSTED_PROXIES`; tokens stripped from logged URLs ([ADR 0025](decisions/0025-web-security-baseline-details.md)).
- **Split from:** PH-06 Production build and web baseline, now retired (see [PH-06a](#ph-06a-production-build-and-serving)).
- **Depends on:** —
- **Owner steps:** none.
- **Expected path:** full.
- **Open points:** the sub-issues of [#25](https://github.com/luiki-dev/szop/issues/25).

### PH-07 First E2E journey

- **Goal:** a Playwright journey drives the production build on a phone and on desktop Chromium and Firefox, scans every page with axe in light and dark mode, and fails on any CSP violation. CI keeps the report and traces of a failed run.
- **Delivers:** `e2e/` with Playwright and axe ([ADR 0007](decisions/0007-testing-strategy.md); [ADR 0013](decisions/0013-visual-design.md), decisions 2, 3, 9 and 11); the CSP violation guard; the `e2e` job in CI ([ADR 0010](decisions/0010-ci-cd.md), decisions 7 and 9); the groundwork for [NFR-1](requirements/NFR-non-functional-requirements.md#nfr-1) and [NFR-2](requirements/NFR-non-functional-requirements.md#nfr-2) ([ADR 0026](decisions/0026-first-e2e-journey-details.md)).
- **Depends on:** —
- **Owner steps:** install Playwright's browsers and the system libraries they need in WSL, once, following `setup.md`.
- **Expected path:** full.
- **Open points:** the sub-issues of [#36](https://github.com/luiki-dev/szop/issues/36).

### PH-08 Container image

- **Goal:** one image holds the API and the built SPA, runs as a non-root user and starts next to PostgreSQL, locally and in CI.
- **Delivers:** the multi-stage Dockerfile of [ADR 0008](decisions/0008-hosting.md), decision 12, with the certificate authority bundle of Amazon Relational Database Service (RDS); the `docker` job in CI and a job proving the image starts; Dependabot for the Node base image ([ADR 0028](decisions/0028-container-image-details.md)).
- **Depends on:** —
- **Owner steps:** none.
- **Expected path:** full.
- **Open points:** the sub-issues of [#37](https://github.com/luiki-dev/szop/issues/37).

## Stage 3: Walking skeleton, deployed and released

**Exit:** one button creates a demo of any commit at `szop.dzwoniec.com`, a nightly run destroys it, `dzwoniec.com` shows whether it is up, and `v0.1.0` is released.

| Phase | Status | Spec | Plan | PR | Issue |
|---|---|---|---|---|---|
| [PH-09 AWS account and Terraform bootstrap](#ph-09-aws-account-and-terraform-bootstrap) | ✅ Done | [Spec](superpowers/specs/2026-10-14-PH-09-aws-account-and-terraform-bootstrap-design.md) | [Plan](superpowers/plans/2026-10-14-PH-09-aws-account-and-terraform-bootstrap.md) | [#203](https://github.com/luiki-dev/szop/pull/203) | [#38](https://github.com/luiki-dev/szop/issues/38) |
| [PH-10 Domain and base infrastructure](#ph-10-domain-and-base-infrastructure) | ✅ Done | [Spec](superpowers/specs/2026-10-15-PH-10-domain-and-base-infrastructure-design.md) | [Plan](superpowers/plans/2026-10-16-PH-10-domain-and-base-infrastructure.md) | [#207](https://github.com/luiki-dev/szop/pull/207) | [#39](https://github.com/luiki-dev/szop/issues/39) |
| [PH-11 CI access to AWS and the teardown safety net](#ph-11-ci-access-to-aws-and-the-teardown-safety-net) | ✅ Done | [Spec](superpowers/specs/2026-10-17-PH-11-ci-access-to-aws-and-the-teardown-safety-net-design.md) | [Plan](superpowers/plans/2026-10-17-PH-11-ci-access-to-aws-and-the-teardown-safety-net.md) | [#215](https://github.com/luiki-dev/szop/pull/215) | [#40](https://github.com/luiki-dev/szop/issues/40) |
| [PH-12a App ready for the cloud](#ph-12a-app-ready-for-the-cloud) | ✅ Done | [Spec](superpowers/specs/2026-10-18-PH-12a-app-ready-for-the-cloud-design.md) | [Plan](superpowers/plans/2026-10-18-PH-12a-app-ready-for-the-cloud.md) | [#226](https://github.com/luiki-dev/szop/pull/226) | [#219](https://github.com/luiki-dev/szop/issues/219) |
| [PH-12b Network and the demo-up button](#ph-12b-network-and-the-demo-up-button) | ✅ Done | [Spec](superpowers/specs/2026-10-18-PH-12b-network-and-the-demo-up-button-design.md) | [Plan](superpowers/plans/2026-10-18-PH-12b-network-and-the-demo-up-button.md) | [#227](https://github.com/luiki-dev/szop/pull/227) | [#220](https://github.com/luiki-dev/szop/issues/220) |
| [PH-36 Scalability and isolation analysis](#ph-36-scalability-and-isolation-analysis) | ✅ Done | [Spec](superpowers/specs/2026-10-19-PH-36-scalability-and-isolation-analysis-design.md) | [Plan](superpowers/plans/2026-10-19-PH-36-scalability-and-isolation-analysis.md) | [#242](https://github.com/luiki-dev/szop/pull/242) | [#229](https://github.com/luiki-dev/szop/issues/229) |
| [PH-12c App on ECS and RDS](#ph-12c-app-on-ecs-and-rds) | ✅ Done | [Spec](superpowers/specs/2026-10-20-PH-12c-app-on-ecs-and-rds-design.md) | [Plan](superpowers/plans/2026-10-20-PH-12c-app-on-ecs-and-rds.md) | [#246](https://github.com/luiki-dev/szop/pull/246) | [#221](https://github.com/luiki-dev/szop/issues/221) |
| [PH-12d Safe redeploys](#ph-12d-safe-redeploys) | ✅ Done | [Spec](superpowers/specs/2026-10-21-PH-12d-safe-redeploys-design.md) | [Plan](superpowers/plans/2026-10-21-PH-12d-safe-redeploys.md) | [#251](https://github.com/luiki-dev/szop/pull/251) | [#244](https://github.com/luiki-dev/szop/issues/244) |
| [PH-37 Two tasks](#ph-37-two-tasks) | ✅ Done | [Spec](superpowers/specs/2026-10-21-PH-37-two-tasks-design.md) | [Plan](superpowers/plans/2026-10-21-PH-37-two-tasks.md) | [#254](https://github.com/luiki-dev/szop/pull/254) | [#233](https://github.com/luiki-dev/szop/issues/233) |
| [PH-35 Security scanners](#ph-35-security-scanners) | ✅ Done | [Spec](superpowers/specs/2026-10-22-PH-35-security-scanners-design.md) | [Plan](superpowers/plans/2026-10-22-PH-35-security-scanners.md) | [#260](https://github.com/luiki-dev/szop/pull/260) | [#213](https://github.com/luiki-dev/szop/issues/213) |
| [PH-13 Releases](#ph-13-releases) | ✅ Done | [Spec](superpowers/specs/2026-10-23-PH-13-releases-design.md) | [Plan](superpowers/plans/2026-10-23-PH-13-releases.md) | [#263](https://github.com/luiki-dev/szop/pull/263) | [#42](https://github.com/luiki-dev/szop/issues/42) |
| [PH-34 Landing page and demo status](#ph-34-landing-page-and-demo-status) | ✅ Done | [Spec](superpowers/specs/2026-10-23-PH-34-landing-page-and-demo-status-design.md) | [Plan](superpowers/plans/2026-10-23-PH-34-landing-page-and-demo-status.md) | [#271](https://github.com/luiki-dev/szop/pull/271) | [#205](https://github.com/luiki-dev/szop/issues/205) |

### PH-09 AWS account and Terraform bootstrap

- **Goal:** Szop has its own AWS account, managed with Terraform. The state lives in a locked-down S3 bucket, budget alerts watch the costs, and CI checks every Terraform change.
- **Delivers:** `infra/bootstrap` with the state bucket and the budget alerts ([ADR 0008](decisions/0008-hosting.md)); the Terraform checks in `ci.yml` ([ADR 0010](decisions/0010-ci-cd.md)); `pnpm check:infra` (formatting, validation and tflint, locally and in CI); the start of the runbook `docs/operations/demo-environment.md`, the tool pages for Terraform, tflint and the AWS CLI, and their place in the setup guide; Dependabot for the AWS provider ([ADR 0029](decisions/0029-aws-account-and-terraform-bootstrap-details.md)).
- **Depends on:** —
- **Owner steps:** clean up the existing AWS account, secure its root user with multi-factor authentication (MFA) and set up IAM Identity Center, which upgrades the account to the Paid plan, following the runbook; install tenv (and through it Terraform), tflint and the Session Manager plugin, and check the AWS CLI, following the setup guide; apply `infra/bootstrap` from the branch, then move its state into the bucket, following the runbook.
- **Expected path:** full.
- **Open points:** the sub-issues of [#38](https://github.com/luiki-dev/szop/issues/38).

### PH-10 Domain and base infrastructure

- **Goal:** Szop's domain `dzwoniec.com` resolves through Route 53, only Amazon may issue certificates for it, and Amazon Simple Email Service (SES) has verified it and tells receivers to reject mail forged in its name. The image registry, the Better Auth secret and the log group are ready for the first deploy.
- **Delivers:** the permanent part of `infra/base` ([ADR 0008](decisions/0008-hosting.md); [ADR 0030](decisions/0030-domain-and-base-infrastructure-details.md)): the DNS zone, imported from the registration, with a Certification Authority Authorization (CAA) record and a null MX; the SES identity with the records that let receiving servers check its mail and refuse forgeries (DKIM, DMARC and SPF); the Elastic Container Registry (ECR) with lifecycle rules that keep released images; the Better Auth secret, written through a write-only argument so its value never enters Terraform state; the log group; the runbook's chapters on buying the domain and applying base.
- **Depends on:** —
- **Owner steps:** buy `dzwoniec.com` in Route 53 and confirm its registrant email, following the runbook; apply `infra/base` from the branch and run its checks, and again from `main` after the merge.
- **Expected path:** full.
- **Open points:** the sub-issues of [#39](https://github.com/luiki-dev/szop/issues/39).

### PH-11 CI access to AWS and the teardown safety net

- **Goal:** CI reaches AWS without stored keys. PRs touching `infra/` get a `terraform plan` comment, and `demo-down` destroys the demo by hand and every night, before any demo can exist.
- **Delivers:** in `infra/base`, the GitHub OpenID Connect (OIDC) provider and the `szop-ci-plan` and `szop-ci-deploy` roles, checked by IAM Access Analyzer ([ADR 0010](decisions/0010-ci-cd.md), decisions 15 and 16; [ADR 0012](decisions/0012-security-baseline.md), decisions 16 and 17); `infra-plan.yml`; the real `demo-down.yml` in the `demo-teardown` environment; `infra/demo` with only its backend and provider; a placeholder `demo-up.yml` ([ADR 0011](decisions/0011-design-sanity-check-follow-ups.md), decision 2); actionlint and zizmor in the pre-commit hook.
- **Depends on:** nothing beyond the order, but no demo runs, and no local apply of `infra/demo` happens, before it is merged ([ADR 0011](decisions/0011-design-sanity-check-follow-ups.md), decision 2).
- **Owner steps:** create the `demo-teardown` environment (no reviewer, `main` only); apply `infra/base` from the branch, and again from `main` after the merge; store the plan and deploy roles' ARNs as GitHub variables; after the merge, run `demo-down` once and see it succeed; as the root user, activate IAM access to billing, then the `project` and `group` cost allocation tags, following the runbook.
- **Expected path:** full.
- **Open points:** the sub-issues of [#40](https://github.com/luiki-dev/szop/issues/40).

### PH-12a App ready for the cloud

- **Goal:** the app is ready for Elastic Container Service (ECS) and RDS before it gets there. It refuses to start, with a clear log message, against a database holding migrations it does not know or one it would skip; it connects to the database with TLS and full certificate verification when configured to; it exits within ECS's stop timeout even while connections stay open; and the load balancer's health checks no longer fill the log.
- **Delivers:** the migration check at startup, refining [ADR 0008](decisions/0008-hosting.md), decision 14; the pool's TLS settings, with the RDS certificate bundle of [ADR 0028](decisions/0028-container-image-details.md); a bounded shutdown, refining the graceful shutdown of [ADR 0019](decisions/0019-api-skeleton-details.md), decision 8; quieter request logs for `/api/health`.
- **Split from:** PH-12 First deploy, now retired: it held about twenty tasks and two new concepts, the network with the push-button deploy, and the app running on ECS with a managed database ([ADR 0014](decisions/0014-roadmap.md), decision 6). The app's preparation for both became a phase of its own.
- **Depends on:** —
- **Owner steps:** none.
- **Expected path:** full.
- **Open points:** the sub-issues of [#219](https://github.com/luiki-dev/szop/issues/219).

### PH-12b Network and the demo-up button

- **Goal:** pressing `demo-up` on a branch creates the demo's network, load balancer and certificate, and `https://szop.dzwoniec.com` answers with a placeholder page. `demo-down` removes everything again.
- **Delivers:** `infra/demo` with the network, the load balancer answering with a fixed placeholder page, the certificate for `szop.dzwoniec.com` with its validation record ([ADR 0030](decisions/0030-domain-and-base-infrastructure-details.md), decision 5) and the `szop` DNS record ([ADR 0008](decisions/0008-hosting.md)); `szop-ci-deploy` widened for these resources, and `demo` added to its trust ([ADR 0032](decisions/0032-ci-access-and-teardown-details.md), decisions 3 and 10); the real `demo-up.yml` in the `demo` environment, which writes the `deployed_commit` output `demo-down` reads and re-enables `demo-down` ([ADR 0010](decisions/0010-ci-cd.md), decision 11; [ADR 0011](decisions/0011-design-sanity-check-follow-ups.md), decision 7); the runbook's sections on spinning up and tearing down, and on destroying base.
- **Split from:** PH-12 First deploy, now retired (see [PH-12a](#ph-12a-app-ready-for-the-cloud)).
- **Depends on:** PH-11 merged, and its first `demo-down` run seen succeeding.
- **Owner steps:** create the `demo` environment with the owner as required reviewer and "prevent self-review" off; apply `infra/base` from the branch, and again from `main` after the merge; press `demo-up` on the branch, check the placeholder page at `szop.dzwoniec.com`, then press `demo-down`.
- **Expected path:** full.
- **Open points:** the sub-issues of [#220](https://github.com/luiki-dev/szop/issues/220).

### PH-36 Scalability and isolation analysis

- **Goal:** we know what it takes for Szop to run as two or more tasks, and whether it is worth it: which parts of the architecture depend on the number of tasks, how far each is built, what goes wrong with several, the solution and its cost, and how a problem shows up locally before AWS. The owner decides to go ahead or stay with one task, and the roadmap and the open points are adjusted to match. We also know whether what Szop deploys to AWS is isolated and marked well enough for other apps to share the account.
- **Delivers:** an analysis of scalability: the app tier (migrations, the event bus and WebSockets, the rate-limit counters, the cleanup job, sessions, seed data, quotas, rolling deploys and connection draining, health checks), the database (connections per task against RDS's limit, Multi-AZ, scaling it) and load-based scaling, each with its current state, its impact, the options, the solution and its cost per demo hour and per month, and how two instances run locally and in the tests; an analysis of isolation of Szop's footprint in the AWS account (names, tags, IAM scope, network ranges, the shared hosted zone, budgets, the Terraform state); an ADR with the decisions, refining or superseding [ADR 0008](decisions/0008-hosting.md), decisions 10, 14 and 32, and [ADR 0012](decisions/0012-security-baseline.md), decision 15, if the owner goes ahead; the roadmap revisited: new or changed phases and open points, their goals, order and size, and the living docs in line. No code or infrastructure changes.
- **Depends on:** —
- **Owner steps:** —
- **Expected path:** full.
- **Open points:** the sub-issues of [#229](https://github.com/luiki-dev/szop/issues/229).

### PH-12c App on ECS and RDS

- **Goal:** pressing `demo-up` on a branch builds that commit's image and serves the walking skeleton from one ECS task backed by RDS: `https://szop.dzwoniec.com` shows the API and the database up, with the schema version. `demo-down` removes everything again.
- **Delivers:** in `infra/demo`, the service on ECS and RDS, in place of the placeholder page ([ADR 0008](decisions/0008-hosting.md)); `db-setup`, a one-off task that creates the database role `szop_app`, which owns the database and which the app connects as, in place of the master user ([ADR 0038](decisions/0038-app-on-ecs-and-rds-details.md)); the app's task execution role and task role, and `szop_app`'s password, in `infra/base`; `szop-ci-deploy` widened for the resources it adds ([ADR 0032](decisions/0032-ci-access-and-teardown-details.md), decision 3), and `szop-ci-plan` denied the data reads they open, such as RDS log files; `demo-up`'s image job, which builds and pushes the commit's image ([ADR 0010](decisions/0010-ci-cd.md), decisions 10 and 11), and its wait for `/api/health` in place of the placeholder page, with the timeouts revisited ([ADR 0034](decisions/0034-network-and-demo-up-details.md)); the TLS connection to RDS; `TRUSTED_PROXIES` set from Terraform; the runbook's section on debugging, with the migration check's message and how to switch branches.
- **Split from:** PH-12 First deploy, now retired (see [PH-12a](#ph-12a-app-ready-for-the-cloud)). Its safe redeploys, which [ADR 0036](decisions/0036-scalability-and-isolation.md) added, became [PH-12d](#ph-12d-safe-redeploys).
- **Depends on:** —
- **Owner steps:** apply `infra/base` from the branch, and again from `main` after the merge; press `demo-up` on the branch, check the demo (including that the log shows the owner's real IP address, also for a request with a forged `X-Forwarded-For` header, that a query through ECS Exec shows the database connection uses TLS, and a Lighthouse run), then press `demo-down`.
- **Expected path:** full.
- **Open points:** the sub-issues of [#221](https://github.com/luiki-dev/szop/issues/221).

### PH-12d Safe redeploys

- **Goal:** redeploying a running demo keeps it up: the old and the new version serve side by side until the new one is healthy, a deploy whose tasks keep failing is marked failed instead of retrying for ever, and a database outage no longer replaces healthy tasks.
- **Delivers:** rolling deploys at a minimum of 100% and a maximum of 200% healthy, with the deployment circuit breaker and no rollback; a 30-second deregistration delay on the target group; the load balancer checking a process-only liveness route while `/api/health` stays the readiness check, with the health check's grace period, interval and thresholds tuned; the expand-then-contract rule for migrations in `drizzle.md` ([ADR 0036](decisions/0036-scalability-and-isolation.md), decisions 3 to 5); the commit the image was built from, in both bodies of `/api/health`; `scripts/watch-demo.sh`, which asks `/api/health` every second during a redeploy and summarizes the versions that answered; `pnpm check`, one command for lint, formatting, types and tests; and [OP-101](https://github.com/luiki-dev/szop/issues/247)'s hardening: `demo-up`'s waits run to deadlines and stop at once on a failed deployment, `db-setup` has statement and lock timeouts and is stopped when it overruns, and the deploy role may create the database's master secret only through RDS, create the database only with a managed master password and no public address, and stop `db-setup`'s tasks. The details are in [ADR 0039](decisions/0039-safe-redeploys-details.md).
- **Split from:** [PH-12c](#ph-12c-app-on-ecs-and-rds): with safe redeploys it held about twelve tasks and three concepts new to the project, ECS, RDS and rolling deploys with two versions at once ([ADR 0014](decisions/0014-roadmap.md), decision 6).
- **Depends on:** PH-12c.
- **Owner steps:** two. (1) Apply `infra/base` from the branch and check that a second plan shows no changes, and again from `main` after the merge. (2) Press `demo-up` on the branch and check that `/api/health` shows its commit; start the watch script and press `demo-up` again to see the site keep answering through the redeploy; with the script running, press `demo-up` with the `ref` of a throwaway branch whose app exits at startup and check that the run fails at *Start the app* while the old version keeps answering; press `demo-up` on the branch again to fix forward; press `demo-down`; and delete the throwaway branch.
- **Expected path:** full.
- **Open points:** the sub-issues of [#244](https://github.com/luiki-dev/szop/issues/244).

### PH-37 Two tasks

- **Goal:** the demo runs two tasks, one in each availability zone. They migrate the database one at a time, a request does not depend on which task answers it, and a deploy or a stopped task loses no request. Two instances run locally and in CI too, so a problem between tasks shows up there first.
- **Delivers:** a PostgreSQL advisory lock around the migration check and the migration, with a test of two migrators at once; a pool of at most 5 connections per task and the connection budget, checked against `SHOW max_connections` on the demo (79, which the app logs at startup); request IDs unique across tasks, always a random UUID; an instance ID per process in `/api/health` and in `scripts/watch-demo.sh`, so the answers show which task gave them; the ECS service's desired count at 2; a Compose profile `scale` with two app containers behind nginx, and its check script, `pnpm check:scale`, in CI's `docker` job; [OP-103](https://github.com/luiki-dev/szop/issues/249)'s gap accepted; the stack overview's section on running several instances brought in line ([ADR 0036](decisions/0036-scalability-and-isolation.md), decisions 1, 2, 10, 11 and 14). The details are in [ADR 0040](decisions/0040-two-tasks-details.md).
- **Depends on:** PH-12d.
- **Owner steps:** press `demo-up` on the branch, check that requests reach both tasks, then press `demo-down`.
- **Expected path:** full.
- **Open points:** the sub-issues of [#233](https://github.com/luiki-dev/szop/issues/233).

### PH-35 Security scanners

- **Goal:** CI scans the Terraform code for security misconfigurations and the container image for known vulnerabilities; the Dockerfile's security checks are part of the config scan, with no linter.
- **Delivers:** Trivy for both scans, run as a pinned, checksum-checked binary in two jobs of `ci.yml` and locally as `pnpm check:scan`: its config scan over the Terraform code and the `Dockerfile`, and its image scan of the container image; no Dockerfile linter, since the config scan covers the Dockerfile's security checks ([ADR 0041](decisions/0041-security-scanners-details.md), decision 3). The thresholds: `CRITICAL` and `HIGH` misconfigurations block, and in the image only `CRITICAL` and `HIGH` vulnerabilities with a fix in a Node package; IAM Access Analyzer's `ERROR` and `SECURITY_WARNING` block too; everything else is listed. `infra-plan.yml` folded into `ci.yml`, so the plan, Access Analyzer and both scans share one gate, `ci-ok`, and one PR comment; npm, npx and Corepack removed from the image; three accepted findings, each with an inline exception; [OP-104](https://github.com/luiki-dev/szop/issues/253)'s `Deny` on turning off the demo database's managed master password. The details are in [ADR 0041](decisions/0041-security-scanners-details.md).
- **Depends on:** PH-12c, which brings the first real image, and RDS with PH-12b's security groups and load balancer, all worth scanning.
- **Owner steps:** apply `infra/base` from the branch, and again from `main` after the merge; press `demo-up` on the branch, check that `/api/health` answers `200`, then press `demo-down`.
- **Expected path:** full.
- **Open points:** the sub-issues of [#213](https://github.com/luiki-dev/szop/issues/213).

### PH-13 Releases

- **Goal:** merging release-please's PR tags a version, publishes a GitHub Release and pushes the versioned image. The walking skeleton is released as `v0.1.0`.
- **Delivers:** `release-please.yml` and its configuration ([ADR 0009](decisions/0009-git-workflow.md); [ADR 0010](decisions/0010-ci-cd.md), decision 17; [ADR 0042](decisions/0042-releases-details.md)), with release notes from GitHub, one line per merged PR, leaving out Dependabot's and those labelled `skip-changelog`; the `szop-ci-release` role; the versioned image `szop:X.Y.Z`, which ECR's lifecycle policy keeps; the plan role denied the remaining reads of log contents ([OP-102](https://github.com/luiki-dev/szop/issues/248)).
- **Depends on:** the trial of release-please with merge commits in a throwaway repository, before the brainstorm: done on 2026-10-23 ([#150](https://github.com/luiki-dev/szop/issues/150)).
- **Owner steps:** run that trial; create the `release` environment; create the `szop-release` GitHub App, install it on the repository, store its client ID and private key in the `release` environment and put the App on the `version-tags` ruleset's bypass list; apply `infra/base` from the branch, and again from `main` after the merge; store the release role's ARN as a GitHub variable; press `demo-up` on the branch, check that `/api/health` answers `200`, then press `demo-down`; merge the first release PR, then check the tag `v0.1.0`, the GitHub Release and `szop:0.1.0` in ECR.
- **Expected path:** full.
- **Open points:** the sub-issues of [#42](https://github.com/luiki-dev/szop/issues/42).

### PH-34 Landing page and demo status

- **Goal:** `dzwoniec.com` always serves a static page, hosted on GitHub Pages, with a drawing of the greenfinch, a short text and a footer link to Szop whose dot shows whether the demo is up.
- **Delivers:** the page in `apps/landing/` (plain HTML, CSS and JavaScript, no build, on paper like the drawing, with a dot for the demo's state: a filled green dot for up, a grey ring for down) and `pages.yml`, which deploys it to GitHub Pages; the DNS records Pages needs in `infra/base` (A and AAAA for the apex, `www`, the domain's verification TXT), the apex's CAA record also allowing Let's Encrypt and a CAA record of its own on `szop.dzwoniec.com` that keeps the app's name with Amazon; the status check, a `no-cors` request to `/api/health` every 30 seconds while the tab is visible, with unit tests; **no redirect** from `szop.dzwoniec.com` while the demo is down, which [ADR 0030](decisions/0030-domain-and-base-infrastructure-details.md), decision 13, had planned and which needed a second repository or CloudFront. The details are in [ADR 0044](decisions/0044-landing-page-details.md).
- **Depends on:** PH-12c.
- **Owner steps:** add `dzwoniec.com` as a verified domain in the account's Pages settings; apply `infra/base` from the branch, and again from `main` after the merge; set Pages up (source _GitHub Actions_, custom domain `dzwoniec.com`), allow the phase's branch in the `github-pages` environment, wait for the certificate and tick _Enforce HTTPS_; after the merge, remove the branch from the environment's rule. The page is not part of the demo, so there is no `demo-up` check.
- **Expected path:** full.
- **Open points:** the sub-issues of [#205](https://github.com/luiki-dev/szop/issues/205).

## Stage 4: MVP

**Exit:** every 🎯 requirement is delivered and meets [NFR-1](requirements/NFR-non-functional-requirements.md#nfr-1) to [NFR-3](requirements/NFR-non-functional-requirements.md#nfr-3), every MVP use case has a passing E2E journey, and `1.0.0` is released: a `Release-As: 1.0.0` footer reaches `main` and the owner merges the release PR ([ADR 0009](decisions/0009-git-workflow.md)).

| Phase | Status | Spec | Plan | PR | Issue |
|---|---|---|---|---|---|
| [PH-14a Design system](#ph-14a-design-system) | ✅ Done | [Spec](superpowers/specs/2026-10-24-PH-14a-design-system-design.md) | [Plan](superpowers/plans/2026-10-24-PH-14a-design-system.md) | [#282](https://github.com/luiki-dev/szop/pull/282) | [#280](https://github.com/luiki-dev/szop/issues/280) |
| [PH-14b App shell](#ph-14b-app-shell) | ✅ Done | [Spec](superpowers/specs/2026-10-25-PH-14b-app-shell-design.md) | [Plan](superpowers/plans/2026-10-25-PH-14b-app-shell.md) | [#285](https://github.com/luiki-dev/szop/pull/285) | [#281](https://github.com/luiki-dev/szop/issues/281) |
| [PH-40 Acceptance criteria](#ph-40-acceptance-criteria) | ✅ Done | [Spec](superpowers/specs/2026-10-26-PH-40-acceptance-criteria-design.md) | [Plan](superpowers/plans/2026-10-26-PH-40-acceptance-criteria.md) | [#293](https://github.com/luiki-dev/szop/pull/293) | [#289](https://github.com/luiki-dev/szop/issues/289) |
| [PH-41 Faster, steadier CI](#ph-41-faster-steadier-ci) | ✅ Done | ➖ N/A: bounded | ➖ N/A: bounded | [#303](https://github.com/luiki-dev/szop/pull/303) | [#295](https://github.com/luiki-dev/szop/issues/295) |
| [PH-15a Seed catalog, read-only](#ph-15a-seed-catalog-read-only) | ✅ Done | [Spec](superpowers/specs/2026-10-25-PH-15a-seed-catalog-design.md) | [Plan](superpowers/plans/2026-10-27-PH-15a-seed-catalog.md) | [#306](https://github.com/luiki-dev/szop/pull/306) | [#287](https://github.com/luiki-dev/szop/issues/287) |
| [PH-15b Mutation testing](#ph-15b-mutation-testing) | ✅ Done | [Spec](superpowers/specs/2026-10-28-PH-15b-mutation-testing-design.md) | [Plan](superpowers/plans/2026-10-28-PH-15b-mutation-testing.md) | [#310](https://github.com/luiki-dev/szop/pull/310) | [#288](https://github.com/luiki-dev/szop/issues/288) |
| [PH-16a Guest's first list](#ph-16a-guests-first-list) | ✅ Done | [Spec](superpowers/specs/2026-10-30-PH-16a-guests-first-list-design.md) | [Plan](superpowers/plans/2026-10-30-PH-16a-guests-first-list.md) | [#322](https://github.com/luiki-dev/szop/pull/322) | [#313](https://github.com/luiki-dev/szop/issues/313) |
| [PH-16b Workspace from the default data](#ph-16b-workspace-from-the-default-data) | ✅ Done | [Spec](superpowers/specs/2026-11-01-PH-16b-workspace-from-default-data-design.md) | [Plan](superpowers/plans/2026-11-01-PH-16b-workspace-from-default-data.md) | [#330](https://github.com/luiki-dev/szop/pull/330) | [#314](https://github.com/luiki-dev/szop/issues/314) |
| [PH-42 Urgent security fixes](#ph-42-urgent-security-fixes) | ✅ Done | ➖ N/A: bounded | ➖ N/A: bounded | [#369](https://github.com/luiki-dev/szop/pull/369) | [#336](https://github.com/luiki-dev/szop/issues/336) |
| [PH-43 Minor security fixes](#ph-43-minor-security-fixes) | 🚧 In progress | ➖ N/A: bounded | ➖ N/A: bounded | [#381](https://github.com/luiki-dev/szop/pull/381) | [#337](https://github.com/luiki-dev/szop/issues/337) |
| [PH-44 Leaner demo check](#ph-44-leaner-demo-check) | 🚧 In progress | [Spec](superpowers/specs/2026-11-03-PH-44-leaner-demo-check-design.md) | [Plan](superpowers/plans/2026-11-03-PH-44-leaner-demo-check.md) | [#378](https://github.com/luiki-dev/szop/pull/378) | [#376](https://github.com/luiki-dev/szop/issues/376) |
| [PH-16c Managing lists](#ph-16c-managing-lists) | ✅ Done | [Spec](superpowers/specs/2026-11-04-PH-16c-managing-lists-design.md) | [Plan](superpowers/plans/2026-11-04-PH-16c-managing-lists.md) | [#384](https://github.com/luiki-dev/szop/pull/384) | [#315](https://github.com/luiki-dev/szop/issues/315) |
| [PH-16d Resilient changes](#ph-16d-resilient-changes) | 🚧 In progress | [Spec](superpowers/specs/2026-11-05-PH-16d-resilient-changes-design.md) | [Plan](superpowers/plans/2026-11-05-PH-16d-resilient-changes.md) | [#396](https://github.com/luiki-dev/szop/pull/396) | [#382](https://github.com/luiki-dev/szop/issues/382) |
| [PH-17 List items](#ph-17-list-items) | 🚧 In progress | [Spec](superpowers/specs/2026-11-06-PH-17-list-items-design.md) | [Plan](superpowers/plans/2026-11-06-PH-17-list-items.md) | [#403](https://github.com/luiki-dev/szop/pull/403) | [#46](https://github.com/luiki-dev/szop/issues/46) |
| [PH-46 List items polish](#ph-46-list-items-polish) | 🚧 In progress | ➖ N/A: bounded | ➖ N/A: bounded | [#420](https://github.com/luiki-dev/szop/pull/420) | [#407](https://github.com/luiki-dev/szop/issues/407) |
| [PH-47 Read-only AWS access for Claude Code](#ph-47-read-only-aws-access-for-claude-code) | 🚧 In progress | ➖ N/A: bounded | ➖ N/A: bounded | [#425](https://github.com/luiki-dev/szop/pull/425) | [#423](https://github.com/luiki-dev/szop/issues/423) |
| [PH-48 Docker Sandbox proof of concept](#ph-48-docker-sandbox-proof-of-concept) | 🚧 In progress | ➖ N/A: bounded | ➖ N/A: bounded | [#436](https://github.com/luiki-dev/szop/pull/436) | [#427](https://github.com/luiki-dev/szop/issues/427) |
| [PH-49 Reproducible Docker Sandbox setup](#ph-49-reproducible-docker-sandbox-setup) | 🚧 In progress | [Spec](superpowers/specs/2026-11-12-PH-49-docker-sandbox-setup-design.md) | [Plan](superpowers/plans/2026-11-12-PH-49-docker-sandbox-setup.md) | [#439](https://github.com/luiki-dev/szop/pull/439) | [#429](https://github.com/luiki-dev/szop/issues/429) |
| [PH-18a Sending email](#ph-18a-sending-email) | ✅ Done | [Spec](superpowers/specs/2026-11-16-PH-18a-sending-email-design.md) | [Plan](superpowers/plans/2026-11-18-PH-18a-sending-email.md) | [#457](https://github.com/luiki-dev/szop/pull/457) | [#446](https://github.com/luiki-dev/szop/issues/446) |
| [PH-18b Registration](#ph-18b-registration) | ✅ Done | [Spec](superpowers/specs/2026-11-20-PH-18b-registration-design.md) | [Plan](superpowers/plans/2026-11-20-PH-18b-registration.md) | [#464](https://github.com/luiki-dev/szop/pull/464) | [#447](https://github.com/luiki-dev/szop/issues/447) |
| [PH-18c Login and logout](#ph-18c-login-and-logout) | ✅ Done | [Spec](superpowers/specs/2026-11-28-PH-18c-login-and-logout-design.md) | [Plan](superpowers/plans/2026-11-28-PH-18c-login-and-logout.md) | [#474](https://github.com/luiki-dev/szop/pull/474) | [#458](https://github.com/luiki-dev/szop/issues/458) |
| [PH-19 Guest data on login](#ph-19-guest-data-on-login) | 🚧 In progress | [Spec](superpowers/specs/2026-11-29-PH-19-guest-data-on-login-design.md) | [Plan](superpowers/plans/2026-11-29-PH-19-guest-data-on-login.md) | [#490](https://github.com/luiki-dev/szop/pull/490) | [#48](https://github.com/luiki-dev/szop/issues/48) |
| [PH-50 Visual design review and standardization](#ph-50-visual-design-review-and-standardization) | 🚧 In progress | [Spec](superpowers/specs/2026-12-05-PH-50-visual-design-standard-design.md) | [Plan](superpowers/plans/2026-12-05-PH-50-visual-design-standard.md) | [#497](https://github.com/luiki-dev/szop/pull/497) | [#478](https://github.com/luiki-dev/szop/issues/478) |
| [PH-39 Redis in the stack](#ph-39-redis-in-the-stack) | 🚧 In progress | [Spec](specs/2026-12-12-PH-39-redis-and-limits.md) | — | [#518](https://github.com/luiki-dev/szop/pull/518) | [#235](https://github.com/luiki-dev/szop/issues/235) |
| [PH-20 Quotas and rate limits](#ph-20-quotas-and-rate-limits) | 🚧 In progress | [Spec](specs/2026-12-12-PH-39-redis-and-limits.md) | — | [#518](https://github.com/luiki-dev/szop/pull/518) | [#49](https://github.com/luiki-dev/szop/issues/49) |
| [PH-21 Shop in a store](#ph-21-shop-in-a-store) | 🚧 In progress | [Spec](specs/2026-12-19-PH-27-categories-units-and-amounts.md) | — | [#548](https://github.com/luiki-dev/szop/pull/548) | [#50](https://github.com/luiki-dev/szop/issues/50) |
| [PH-22 Offline state](#ph-22-offline-state) | 🚧 In progress | [Spec](specs/2026-12-24-PH-22-offline-state.md) | ➖ N/A: in the spec | [#584](https://github.com/luiki-dev/szop/pull/584) | [#51](https://github.com/luiki-dev/szop/issues/51) |
| [PH-23 Smart input](#ph-23-smart-input) | 🚧 In progress | [Spec](specs/2026-12-13-PH-26-catalog-to-list.md) | — | [#529](https://github.com/luiki-dev/szop/pull/529) | [#52](https://github.com/luiki-dev/szop/issues/52) |
| [PH-24 Catalog browser](#ph-24-catalog-browser) | 🚧 In progress | [Spec](specs/2026-12-13-PH-26-catalog-to-list.md) | — | [#529](https://github.com/luiki-dev/szop/pull/529) | [#53](https://github.com/luiki-dev/szop/issues/53) |
| [PH-25 Archive and duplicate](#ph-25-archive-and-duplicate) | 🚧 In progress | [Spec](specs/2026-12-20-PH-25-archive-orders-templates.md) | ➖ N/A: in the spec | [#565](https://github.com/luiki-dev/szop/pull/565) | [#54](https://github.com/luiki-dev/szop/issues/54) |
| [PH-26 Catalog and units](#ph-26-catalog-and-units) | 🚧 In progress | [Spec](specs/2026-12-13-PH-26-catalog-to-list.md) | — | [#529](https://github.com/luiki-dev/szop/pull/529) | [#55](https://github.com/luiki-dev/szop/issues/55) |
| [PH-51 Units](#ph-51-units) | 🚧 In progress | [Spec](specs/2026-12-19-PH-27-categories-units-and-amounts.md) | — | [#548](https://github.com/luiki-dev/szop/pull/548) | [#521](https://github.com/luiki-dev/szop/issues/521) |
| [PH-27 Categories](#ph-27-categories) | 🚧 In progress | [Spec](specs/2026-12-19-PH-27-categories-units-and-amounts.md) | — | [#548](https://github.com/luiki-dev/szop/pull/548) | [#56](https://github.com/luiki-dev/szop/issues/56) |
| [PH-55 Remove the Docker Sandbox](#ph-55-remove-the-docker-sandbox) | 🚧 In progress | [Spec](specs/2026-12-23-PH-55-remove-docker-sandbox.md) | ➖ N/A: in the spec | [#578](https://github.com/luiki-dev/szop/pull/578) | [#554](https://github.com/luiki-dev/szop/issues/554) |
| [PH-54 Categories order schemes](#ph-54-categories-order-schemes) | 🚧 In progress | [Spec](specs/2026-12-20-PH-25-archive-orders-templates.md) | ➖ N/A: in the spec | [#565](https://github.com/luiki-dev/szop/pull/565) | [#546](https://github.com/luiki-dev/szop/issues/546) |
| [PH-28 Templates](#ph-28-templates) | 🚧 In progress | [Spec](specs/2026-12-20-PH-25-archive-orders-templates.md) | ➖ N/A: in the spec | [#565](https://github.com/luiki-dev/szop/pull/565) | [#57](https://github.com/luiki-dev/szop/issues/57) |
| [PH-29 Password reset and change](#ph-29-password-reset-and-change) | 🚧 In progress | [Spec](specs/2026-12-23-PH-29-accounts-settings-cleanup.md) | ➖ N/A: in the spec | [#583](https://github.com/luiki-dev/szop/pull/583) | [#58](https://github.com/luiki-dev/szop/issues/58) |
| [PH-30 Settings and account deletion](#ph-30-settings-and-account-deletion) | 🚧 In progress | [Spec](specs/2026-12-23-PH-29-accounts-settings-cleanup.md) | ➖ N/A: in the spec | [#583](https://github.com/luiki-dev/szop/pull/583) | [#59](https://github.com/luiki-dev/szop/issues/59) |
| [PH-52 Keyboard navigation on desktop](#ph-52-keyboard-navigation-on-desktop) | 🚧 In progress | [spec](specs/2026-12-25-PH-45-languages-and-keyboard.md) | ➖ N/A: in the spec | [#591](https://github.com/luiki-dev/szop/pull/591) | [#538](https://github.com/luiki-dev/szop/issues/538) |
| [PH-31 Automatic cleanup](#ph-31-automatic-cleanup) | 🚧 In progress | [Spec](specs/2026-12-23-PH-29-accounts-settings-cleanup.md) | ➖ N/A: in the spec | [#583](https://github.com/luiki-dev/szop/pull/583) | [#60](https://github.com/luiki-dev/szop/issues/60) |

### PH-14a Design system

- **Goal:** the app is styled with Szop's design tokens, in light and dark mode following the system setting, and a public `/design` page shows every color role, the type, the buttons, the icons and the shapes. The walking skeleton's health page at `/` is restyled with them and links to `/design`.
- **Delivers:** the styling foundation of [ADR 0013](decisions/0013-visual-design.md) and [ADR 0022](decisions/0022-ring-tail-redesign.md), and the [visual design](architecture/visual-design.md): Tailwind CSS, shadcn/ui on Base UI under the CSP with its first component (Button), the design tokens with their contrast checked, Gabarito, Lucide, the page's meta description; `prettier-plugin-tailwindcss`, the Tailwind CSS IntelliSense extension and the tool pages for Tailwind CSS and shadcn/ui.
- **Split from:** PH-14 App shell and design system, now retired: it held about ten tasks and two new concepts, the styling system and the responsive app shell with its navigation ([ADR 0014](decisions/0014-roadmap.md), decision 6). The styling system became a phase of its own.
- **Depends on:** —
- **Owner steps:** none.
- **Expected path:** full.
- **Open points:** the sub-issues of [#280](https://github.com/luiki-dev/szop/issues/280).

### PH-14b App shell

- **Goal:** every page sits in Szop's app shell, with the raccoon logo, the navigation (a drawer on phones, a sidebar on larger screens) and the API's status in the menu. `/` is a Start page and `/design` sits under its own heading in the menu. The user picks the color scheme (system, light or dark) in the menu.
- **Delivers:** the app shell of [ADR 0013](decisions/0013-visual-design.md), decision 17, and the [visual design](architecture/visual-design.md#5-layout-and-navigation); the favicon and the menu's logo, traced from the owner's raccoon artwork ([ADR 0049](decisions/0049-app-shell-phase-details.md)); the manual theme toggle ([APR-1](requirements/APR-appearance.md#apr-1)), brought into the MVP by [ADR 0048](decisions/0048-design-system-phase-details.md); the health journey replaced ([OP-087](https://github.com/luiki-dev/szop/issues/160)).
- **Split from:** PH-14 App shell and design system, now retired (see [PH-14a](#ph-14a-design-system)).
- **Depends on:** —
- **Owner steps:** none.
- **Expected path:** full.
- **Open points:** the sub-issues of [#281](https://github.com/luiki-dev/szop/issues/281).

### PH-40 Acceptance criteria

- **Goal:** every requirement has acceptance criteria with a status, so the requirements show what each one means in detail, what is delivered and what is left. The requirements live in one file per area, with an index that holds the status of every requirement.
- **Delivers:** ADR 0051 (acceptance criteria and their status); `docs/requirements/` split into an index, one file per area and the use cases, with every link updated; acceptance criteria for every requirement, written from the decisions taken so far, ✅ where delivered and covered by a test whose title carries the criterion's ID; a new area, APP (app-wide behavior), and NFR-4 (security); tests for five delivered criteria that had none; PH-17 split into [PH-17a](#ph-17-list-items) and [PH-17b](#ph-17-list-items), and the new requirements given to the phases that deliver them; the process documents updated ([ADR 0004](decisions/0004-implementation-process.md)'s table of sources, the [definition of done](development/definition-of-done.md), the PR template, [testing.md](development/testing.md), [project-tracking.md](development/project-tracking.md), `CLAUDE.md`); the roadmap changes the criteria call for ([ADR 0051](decisions/0051-acceptance-criteria.md)).
- **Depends on:** —
- **Owner steps:** none.
- **Expected path:** full.
- **Open points:** the sub-issues of [#289](https://github.com/luiki-dev/szop/issues/289).

### PH-41 Faster, steadier CI

- **Goal:** CI's longest runs no longer depend on a slow Ubuntu mirror, a stuck step fails in minutes instead of running out the job's timeout, and pull requests no longer fill the cache that the image build relies on, measured against the baseline of the [CI run analysis of 2026-10-26](audits/2026-10-26-ci-run-analysis.md).
- **Delivers:** the CI run analysis and its page; [ADR 0053](decisions/0053-faster-steadier-ci.md): the browsers installed without apt, timeouts on the steps that download, and the Docker layer cache written by pushes to `main` only, from [OP-108](https://github.com/luiki-dev/szop/issues/294); the later measurement left to [OP-111](https://github.com/luiki-dev/szop/issues/304).
- **Depends on:** —
- **Owner steps:** none.
- **Expected path:** bounded.
- **Open points:** the sub-issues of [#295](https://github.com/luiki-dev/szop/issues/295).

### PH-15a Seed catalog, read-only

- **Goal:** a visitor without a session browses the default catalog by category and searches it by name, with the categories in their depth-first order.
- **Delivers:** [ACC-1](requirements/ACC-accounts-and-guest-mode.md#acc-1) (part: the seed data before the first change), [PRD-2](requirements/PRD-catalog.md#prd-2), [ORD-2](requirements/ORD-list-display-and-ordering.md#ord-2) and [ORD-3](requirements/ORD-list-display-and-ordering.md#ord-3) (part: the category order rule in `packages/shared`), [APP-1](requirements/APP-app-wide-behavior.md#app-1) (part: APP-1.9, the setup pages' heading in the menu, and APP-1.10, the scroll position between pages, except the catalog's expansion and search, left to [OP-112](https://github.com/luiki-dev/szop/issues/305)), [APP-4](requirements/APP-app-wide-behavior.md#app-4) (part: APP-4.1 and APP-4.3, loading and failing to load), [NFR-4](requirements/NFR-non-functional-requirements.md#nfr-4) (part: NFR-4.11, no details in an unexpected error), [NFR-2](requirements/NFR-non-functional-requirements.md#nfr-2) (part: NFR-2.8, the focus ring on links); the seed data in YAML, read by the API; `GET /api/catalog` with the JSON error shape and responses serialized through the shared schemas; the `/catalog` page; fast-check property tests ([ADR 0007](decisions/0007-testing-strategy.md)).
- **Split from:** PH-15 Seed catalog, read-only, now retired: with mutation testing it held about ten tasks and two new concepts, the first data route with its page and mutation testing ([ADR 0014](decisions/0014-roadmap.md), decision 6). Mutation testing became a phase of its own.
- **Depends on:** —
- **Owner steps:** none.
- **Expected path:** full.
- **Open points:** the sub-issues of [#287](https://github.com/luiki-dev/szop/issues/287).

### PH-15b Mutation testing

- **Goal:** mutation testing shows how well the tests catch changes to the application's logic, wherever it lives, with `pnpm test:mutation`, and the survivors of its first run are reviewed ([ADR 0055](decisions/0055-mutation-testing-phase-details.md)).
- **Delivers:** StrykerJS, `pnpm test:mutation` and the tool page ([ADR 0007](decisions/0007-testing-strategy.md)); no `mutation.yml` ([ADR 0055](decisions/0055-mutation-testing-phase-details.md), decision 2).
- **Split from:** PH-15 Seed catalog, read-only, now retired (see [PH-15a](#ph-15a-seed-catalog-read-only)).
- **Depends on:** [PH-15a](#ph-15a-seed-catalog-read-only), which brings the first domain logic to mutate.
- **Owner steps:** none.
- **Expected path:** full.
- **Open points:** the sub-issues of [#288](https://github.com/luiki-dev/szop/issues/288).

### PH-16a Guest's first list

- **Goal:** a guest creates their first list, which gives them an anonymous session and an empty workspace. They see their lists on the home screen, newest first, open one and rename it, and nobody else can reach them.
- **Delivers:** [ACC-1](requirements/ACC-accounts-and-guest-mode.md#acc-1) (part: ACC-1.1, ACC-1.7 and ACC-1.8), [LST-1](requirements/LST-shopping-lists.md#lst-1) (part: creating and renaming, LST-1.1, LST-1.2, LST-1.4 and LST-1.5), [LST-2](requirements/LST-shopping-lists.md#lst-2) (part: active lists, LST-2.1 and LST-2.3), [APP-1](requirements/APP-app-wide-behavior.md#app-1) (part: APP-1.5, APP-1.6 and APP-1.8, the lists as the home screen, the back arrow inside a list and "New list"), [APP-4](requirements/APP-app-wide-behavior.md#app-4) (part: APP-4.2, empty pages), [LIM-2](requirements/LIM-limits.md#lim-2) (part: list names), [NFR-4](requirements/NFR-non-functional-requirements.md#nfr-4) (part: NFR-4.9, the session cookie, and NFR-4.10 for lists); Better Auth with its anonymous plugin and a 30-day sliding session; the first tables and the data model conventions every later migration follows; the access layer for lists ([ADR 0012](decisions/0012-security-baseline.md), decisions 3–6); the check that migrations match the schema in CI. The details are in [ADR 0057](decisions/0057-guests-first-list-phase-details.md).
- **Split from:** PH-16 Guest workspace and lists, now retired: it held about 25 acceptance criteria and three new concepts, anonymous sessions, workspace-owned data with the access layer, and the SPA's first changes ([ADR 0014](decisions/0014-roadmap.md), decision 6; [ADR 0057](decisions/0057-guests-first-list-phase-details.md)). The copy of the default data became [PH-16b](#ph-16b-workspace-from-the-default-data), deleting lists and resilient changes [PH-16c](#ph-16c-managing-lists).
- **Depends on:** the spike on Better Auth's anonymous plugin, done on 2026-10-30 ([OP-038](https://github.com/luiki-dev/szop/issues/97)).
- **Owner steps:** none.
- **Expected path:** full.
- **Open points:** the sub-issues of [#313](https://github.com/luiki-dev/szop/issues/313).

### PH-16b Workspace from the default data

- **Goal:** a guest's workspace is created as a copy of the default catalog, categories and units, with IDs that stay the same in the seed and every copy, so a later first change can refer to default data. The catalog page shows the guest's own copy, and a guest's concurrent first changes end up in one workspace.
- **Delivers:** [ACC-1](requirements/ACC-accounts-and-guest-mode.md#acc-1) (part: ACC-1.4 and ACC-1.9, and the server's side of ACC-1.6: one user's concurrent first changes make one workspace), [UNT-1](requirements/UNT-units.md#unt-1) (part: UNT-1.1, the default units); the workspace's catalog, category and unit tables with composite keys; the two-workspace test helper and the schema test over PostgreSQL's catalog ([ADR 0012](decisions/0012-security-baseline.md), decision 6); [ADR 0060](decisions/0060-workspace-from-default-data-phase-details.md).
- **Split from:** PH-16 Guest workspace and lists, now retired (see [PH-16a](#ph-16a-guests-first-list)).
- **Depends on:** —
- **Owner steps:** none.
- **Expected path:** full.
- **Open points:** the sub-issues of [#314](https://github.com/luiki-dev/szop/issues/314).

### PH-42 Urgent security fixes

- **Goal:** the demo can no longer be filled or taken down through Better Auth's unused endpoints, a Claude session can neither merge, dispatch, re-run nor approve a deploy, an advisory in any production dependency reaches the owner, and an approved or nightly run executes only code from this repository's branches.
- **Delivers:** the fixes of the [security audit of 2026-11-01](audits/2026-11-01-security-audit.md)'s suggested order, points 1 to 5: [ADR 0062](decisions/0062-urgent-security-fixes.md); [NFR-4](requirements/NFR-non-functional-requirements.md#nfr-4) (NFR-4.12 and NFR-4.13); SEC-01 only Szop's auth paths and a body limit ([#338](https://github.com/luiki-dev/szop/issues/338)); SEC-06 and SEC-07 the `gh` deny rules and a token of Claude's own, with a note on [ADR 0012](decisions/0012-security-baseline.md), decision 16 ([#339](https://github.com/luiki-dev/szop/issues/339), [#340](https://github.com/luiki-dev/szop/issues/340)); SEC-12 and SEC-13 a scheduled dependency audit of `main` and the three updates ([#341](https://github.com/luiki-dev/szop/issues/341), [#342](https://github.com/luiki-dev/szop/issues/342)); SEC-02's interim bound on the database's growth ([OP-121](https://github.com/luiki-dev/szop/issues/354)); SEC-14, SEC-15, SEC-16 and part of SEC-18, what `demo-up` and `demo-down` may run ([#343](https://github.com/luiki-dev/szop/issues/343), [OP-122](https://github.com/luiki-dev/szop/issues/355), [OP-123](https://github.com/luiki-dev/szop/issues/356), [OP-124](https://github.com/luiki-dev/szop/issues/357)).
- **Depends on:** —
- **Owner steps:** give Claude sessions a GitHub token of their own ([#360](https://github.com/luiki-dev/szop/issues/360)); apply `infra/base` after the PR opens and before the merge, for `tag:GetResources` ([#366](https://github.com/luiki-dev/szop/issues/366)).
- **Expected path:** bounded.
- **Open points:** the sub-issues of [#336](https://github.com/luiki-dev/szop/issues/336).

### PH-43 Minor security fixes

- **Goal:** the remaining minor findings of the security audit are fixed: the push hook catches the spellings it misses, a fork's branch can be reviewed safely, a vulnerability can be reported privately, no administrator bypasses an environment, the plan role reads no personal data, no wildcard certificate covers the app, and the threat model matches the code.
- **Delivers:** the [security audit of 2026-11-01](audits/2026-11-01-security-audit.md)'s SEC-08 to SEC-11 and SEC-19 to SEC-21 ([#347](https://github.com/luiki-dev/szop/issues/347), [#348](https://github.com/luiki-dev/szop/issues/348), [#349](https://github.com/luiki-dev/szop/issues/349), [#350](https://github.com/luiki-dev/szop/issues/350), [#351](https://github.com/luiki-dev/szop/issues/351), [#352](https://github.com/luiki-dev/szop/issues/352), [#353](https://github.com/luiki-dev/szop/issues/353)), and the cheap observations (`.env.*` in `.gitignore`). The audit's other findings go with the phases that change their code: SEC-05 and the list name's control characters with [PH-16c](#ph-16c-managing-lists), SEC-04's code with [PH-18c](#ph-18c-login-and-logout), SEC-03 with [PH-20](#ph-20-quotas-and-rate-limits), SEC-17 and the rest of SEC-18 with [PH-39](#ph-39-redis-in-the-stack).
- **Depends on:** —
- **Owner steps:** turn on private vulnerability reporting ([#361](https://github.com/luiki-dev/szop/issues/361)); switch off the administrators' bypass on the four environments ([#362](https://github.com/luiki-dev/szop/issues/362)); apply `infra/base` from the branch, and again from `main` after the merge ([#363](https://github.com/luiki-dev/szop/issues/363)).
- **Expected path:** bounded.
- **Open points:** the sub-issues of [#337](https://github.com/luiki-dev/szop/issues/337).

### PH-44 Leaner demo check

- **Goal:** the demo environment is spun up only when a PR changes what only AWS can show; what a local copy of production can show is checked on the owner's machine, at the owner's choice; checks made "just in case" wait for the next demo, at most four phases; and Claude sessions act on GitHub with the owner's own login.
- **Delivers:** the demo check of the [definition of done](development/definition-of-done.md) split by what the diff touches; a local production-like environment (the image behind a TLS proxy, PostgreSQL over TLS) and a script that checks it; `/demo-check` proposing the checks from the diff; an issue of deferred demo checks; the fine-grained token of [#360](https://github.com/luiki-dev/szop/issues/360) withdrawn.
- **Depends on:** —
- **Owner steps:** —
- **Expected path:** full.
- **Open points:** —

### PH-16c Managing lists

- **Goal:** a guest deletes a list from its screen, or several at once from the lists page, after confirming it; an address that leads nowhere shows a page saying so; and the lists screens get their pending fixes.
- **Delivers:** [LST-1](requirements/LST-shopping-lists.md#lst-1) (part: LST-1.3 and LST-1.6 to LST-1.9, deleting, selecting lists and the new list's Create), [APP-3](requirements/APP-app-wide-behavior.md#app-3) (part: APP-3.3, confirming a list's deletion), [APP-5](requirements/APP-app-wide-behavior.md#app-5); the new list's Create button ([OP-115](https://github.com/luiki-dev/szop/issues/318)), the raccoon at the window's edge ([#323](https://github.com/luiki-dev/szop/issues/323)), the list ID checked before it reaches an API path ([#345](https://github.com/luiki-dev/szop/issues/345)), control characters refused in a list's name ([#346](https://github.com/luiki-dev/szop/issues/346)), the app's version in the menu ([OP-130](https://github.com/luiki-dev/szop/issues/380)) ([ADR 0066](decisions/0066-managing-lists-phase-details.md#changes-to-the-roadmap)).
- **Split from:** PH-16 Guest workspace and lists, now retired (see [PH-16a](#ph-16a-guests-first-list)); split again at its brainstorm, the resilient changes becoming [PH-16d](#ph-16d-resilient-changes) ([ADR 0066](decisions/0066-managing-lists-phase-details.md), decision 1).
- **Depends on:** —
- **Owner steps:** none.
- **Expected path:** full.
- **Open points:** the sub-issues of [#315](https://github.com/luiki-dev/szop/issues/315).

### PH-16d Resilient changes

- **Goal:** a change sent on a weak connection fails visibly instead of hanging or being lost, is sent once, and a guest's writes need no session check first; two fresh tabs end up in one anonymous session.
- **Delivers:** [NET-1](requirements/NET-connectivity.md#net-1) (part: NET-1.3 to NET-1.8, the time limit, the "not saved" state, refetching after a failed change, the retry and no leaving while a change is saved, [OP-040](https://github.com/luiki-dev/szop/issues/99)); [ACC-1](requirements/ACC-accounts-and-guest-mode.md#acc-1) (part: ACC-1.6, one anonymous session across tabs, [OP-120](https://github.com/luiki-dev/szop/issues/329)); a change sent once ([#320](https://github.com/luiki-dev/szop/issues/320)); no session check before each write ([OP-116](https://github.com/luiki-dev/szop/issues/319)); selecting lists without moving them ([OP-131](https://github.com/luiki-dev/szop/issues/385)) and the raccoon under the sidebar ([OP-132](https://github.com/luiki-dev/szop/issues/386)) ([ADR 0070](decisions/0070-resilient-changes-phase-details.md#changes-to-the-roadmap)).
- **Split from:** [PH-16c](#ph-16c-managing-lists), at its brainstorm ([ADR 0066](decisions/0066-managing-lists-phase-details.md), decision 1).
- **Depends on:** —
- **Owner steps:** none.
- **Expected path:** full.
- **Open points:** the sub-issues of [#382](https://github.com/luiki-dev/szop/issues/382).

### PH-17 List items

- **Goal:** a user adds items to a list by name, edits any of their fields, checks, unchecks and removes them, and sees the list sorted by category order or in the order they were added. Checked items drop into the haul, a dark tray at the bottom of the list, as a row of chips with the most recent first; a tap on a chip puts the item back. The haul shows how many items are done, and its drawer shows every checked item.
- **Delivers:** [ITM-1](requirements/ITM-list-items.md#itm-1) (part: ITM-1.1 and ITM-1.2; prices in a fixed €), [ITM-2](requirements/ITM-list-items.md#itm-2) (part: ITM-2.3 and ITM-2.4, adding a typed name), [ITM-6](requirements/ITM-list-items.md#itm-6), [ITM-7](requirements/ITM-list-items.md#itm-7), [ORD-1](requirements/ORD-list-display-and-ordering.md#ord-1) (all but the amounts of ORD-1.5 and ORD-1.8), [ORD-2](requirements/ORD-list-display-and-ordering.md#ord-2), [ORD-3](requirements/ORD-list-display-and-ordering.md#ord-3), [ORD-5](requirements/ORD-list-display-and-ordering.md#ord-5), [APP-3](requirements/APP-app-wide-behavior.md#app-3) (part: APP-3.1 and APP-3.2, messages and undoing a removal), [APP-6](requirements/APP-app-wide-behavior.md#app-6), [APP-7](requirements/APP-app-wide-behavior.md#app-7), [APR-2](requirements/APR-appearance.md#apr-2), [LIM-2](requirements/LIM-limits.md#lim-2) (part: item names and notes), [ACC-1](requirements/ACC-accounts-and-guest-mode.md#acc-1) (part: ACC-1.5, a first change that refers to default data), [NFR-4](requirements/NFR-non-functional-requirements.md#nfr-4) (part: NFR-4.10 for references between records, [ADR 0060](decisions/0060-workspace-from-default-data-phase-details.md#changes-to-the-roadmap)); optimistic updates; forms with React Hook Form; the haul with its chips and drawer ([ADR 0022](decisions/0022-ring-tail-redesign.md)).
- **Merged back from:** PH-17a List items and PH-17b The haul, split from PH-17 by [ADR 0051](decisions/0051-acceptance-criteria.md), decision 16. The owner merged them back as an experiment with one large phase, against [ADR 0014](decisions/0014-roadmap.md), decision 6; the rules and results are in the [context-size audit](audits/2026-11-06-ph-17-context-experiment.md).
- **Depends on:** —
- **Owner steps:** none.
- **Expected path:** full.
- **Open points:** the sub-issues of [#46](https://github.com/luiki-dev/szop/issues/46).

### PH-46 List items polish

- **Goal:** the list screen of PH-17 behaves as a phone and a desktop user expect: the list stays put when the keyboard opens, the haul's chips can be seen while adding, the edit form's fields line up, the toast sits over the haul, a closed form leaves no stray focus ring, and renaming a list ends with Enter.
- **Delivers:** the fixes of the bugs found in PH-17's hand checks ([#412](https://github.com/luiki-dev/szop/issues/412), [#413](https://github.com/luiki-dev/szop/issues/413), [#414](https://github.com/luiki-dev/szop/issues/414), [#415](https://github.com/luiki-dev/szop/issues/415), [#416](https://github.com/luiki-dev/szop/issues/416), [#417](https://github.com/luiki-dev/szop/issues/417)), when the haul folds ([OP-138](https://github.com/luiki-dev/szop/issues/408)), where a save's state shows ([OP-139](https://github.com/luiki-dev/szop/issues/409)), error toasts that look like errors ([APP-3](requirements/APP-app-wide-behavior.md#app-3).4), and Firefox for Android among the supported browsers ([NFR-1](requirements/NFR-non-functional-requirements.md#nfr-1)); the details are in [ADR 0073](decisions/0073-list-items-polish-phase-details.md).
- **Depends on:** [PH-17](#ph-17-list-items).
- **Owner steps:** none.
- **Expected path:** bounded.
- **Open points:** the sub-issues of [#407](https://github.com/luiki-dev/szop/issues/407).

### PH-47 Read-only AWS access for Claude Code

- **Goal:** a Claude Code session reads AWS through its own user and cannot change anything, read a secret value, a log line or a Terraform state; and `demo-down` no longer fails on resources the tagging API lists after they are deleted.
- **Delivers:** the separate read-only profile ([OP-142](https://github.com/luiki-dev/szop/issues/422)) and the fix of the leftovers check ([#421](https://github.com/luiki-dev/szop/issues/421)); the details are in [ADR 0074](decisions/0074-read-only-aws-access-phase-details.md).
- **Depends on:** —
- **Owner steps:** in the console, create the `claude` user, the permission set `ClaudeReadOnly` and the assignment; add the `claude-readonly` profile and sign in ([runbook](operations/demo-environment.md#read-only-access-for-claude-code)).
- **Expected path:** bounded.
- **Open points:** the sub-issues of [#423](https://github.com/luiki-dev/szop/issues/423).

### PH-48 Docker Sandbox proof of concept

- **Goal:** know whether Claude Code can work on Szop in Docker Sandboxes, with Windows, the owner's cloud files and the AWS and GitHub accounts out of reach, and decide GO or NO-GO.
- **Delivers:** the [record of the proof of concept](audits/2026-11-08-docker-sandbox-poc.md) and the decision; the details are in [ADR 0075](decisions/0075-docker-sandbox-poc-phase-details.md). No change to Szop's code or infrastructure.
- **Depends on:** —
- **Owner steps:** run the steps of the record by hand, on Windows and in the sandbox; create a Docker account, a GitHub machine account, a test repository and a test project.
- **Expected path:** bounded.
- **Open points:** the sub-issues of [#427](https://github.com/luiki-dev/szop/issues/427).

### PH-49 Reproducible Docker Sandbox setup

- **Goal:** rebuild the whole working environment in a sandbox from what is in the repository, after a lost sandbox or a lost machine.
- **Delivers:** the environment defined in source (runtimes, tools, Docker, plugins, allowed hosts); the machine account on Szop's repository and project; a tested rebuild from nothing. The evaluation over a full phase follows it ([OP-144](https://github.com/luiki-dev/szop/issues/430)).
- **Depends on:** a GO from [PH-48](#ph-48-docker-sandbox-proof-of-concept).
- **Owner steps:** apply the machine account's settings on Szop's repository; create the private configuration repository; run the host's `sbx` settings and decide the network policy's groups; the logins a rebuild needs; the rebuild of a lost sandbox; read the lost machine runbook through.
- **Expected path:** full.
- **Open points:** the sub-issues of [#429](https://github.com/luiki-dev/szop/issues/429).

### PH-18a Sending email

- **Goal:** the API can send email: through Mailpit locally and in CI, through Amazon SES on the demo, from `noreply@szop.dzwoniec.com`. A test script run through ECS Exec proves the demo's path.
- **Delivers:** the `EmailSender` with nodemailer's SMTP and SES transports, its settings and its failure contract; Mailpit in `compose.yaml`; the task role's `ses:SendRawEmail`, limited to the sender address; the test script and its runbook steps; the brainstorm's decisions file in the process docs. The details are in [ADR 0078](decisions/0078-sending-email-phase-details.md).
- **Split from:** PH-18 Registration and login, now retired: it held two new concepts, transactional email and email-and-password authentication with verification, and about 12 to 14 tasks ([ADR 0014](decisions/0014-roadmap.md), decision 6; [ADR 0078](decisions/0078-sending-email-phase-details.md)). The authentication flows became [PH-18b](#ph-18b-registration).
- **Depends on:** —
- **Owner steps:** apply `infra/base` from the branch, and again from `main` after the merge; verify the email addresses the demo will send to, while SES is in its sandbox; press `demo-up` on the branch, run the test script through ECS Exec and check that the email arrives with `dkim=pass`, then press `demo-down`.
- **Expected path:** full.
- **Open points:** the sub-issues of [#446](https://github.com/luiki-dev/szop/issues/446).

### PH-18b Registration

- **Goal:** a guest creates an account with a display name, an email address and a password, confirms the address through an emailed link, and keeps this browser's lists as the account's.
- **Delivers:** [ACC-2](requirements/ACC-accounts-and-guest-mode.md#acc-2) (all but ACC-2.8), [ACC-3](requirements/ACC-accounts-and-guest-mode.md#acc-3) (part: resending the link, ACC-3.5, and the verification link of ACC-3.9), [NFR-4](requirements/NFR-non-functional-requirements.md#nfr-4) (part: NFR-4.8 for the verification token); the screens of registration and the menu's account box; the E2E email helper; the dialog strip ([#424](https://github.com/luiki-dev/szop/issues/424)). The screens of registration and login are designed together on one mockup. The details are in [ADR 0079](decisions/0079-registration-phase-details.md).
- **Split from:** PH-18b Registration and login: about 13 tasks, past the size [ADR 0072](decisions/0072-phase-approach-per-phase.md), decision 1, aims for ([ADR 0079](decisions/0079-registration-phase-details.md), decision 2). Logging in became [PH-18c](#ph-18c-login-and-logout).
- **Depends on:** [PH-18a](#ph-18a-sending-email).
- **Owner steps:** supply the illustrations (envelope, hourglass, broken link) as SVG before the screen tasks.
- **Expected path:** full.
- **Open points:** the sub-issues of [#447](https://github.com/luiki-dev/szop/issues/447).

### PH-18c Login and logout

- **Goal:** a registered user logs in and out, on any device, from the screens [PH-18b](#ph-18b-registration) designed.
- **Delivers:** [ACC-2](requirements/ACC-accounts-and-guest-mode.md#acc-2) (part: ACC-2.8, which finalizes its list), [ACC-3](requirements/ACC-accounts-and-guest-mode.md#acc-3) (part: ACC-3.1, 3.2, 3.11 and 3.12); the login form and Log out; SEC-04's code ([#344](https://github.com/luiki-dev/szop/issues/344)); the registration's loose ends from PH-18b's finishing triage and two minor web bugs ([ADR 0081](decisions/0081-login-and-logout-phase-details.md)); completes [UC-8](requirements/UC-use-cases.md#uc-8-guest-becomes-a-user).
- **Split from:** PH-18b Registration and login (see [PH-18b](#ph-18b-registration)).
- **Depends on:** [PH-18b](#ph-18b-registration).
- **Owner steps:** none known yet.
- **Expected path:** full.
- **Open points:** the sub-issues of [#458](https://github.com/luiki-dev/szop/issues/458).

### PH-19 Guest data on login

- **Goal:** logging into an existing account from a browser that holds guest data offers to import the guest's lists or to discard them. Imported items find the account's categories by name.
- **Delivers:** [ACC-4](requirements/ACC-accounts-and-guest-mode.md#acc-4) (part: lists, without ACC-4.5; [PH-28](#ph-28-templates) adds templates, [PH-20](#ph-20-quotas-and-rate-limits) ACC-4.5) ([ADR 0083](decisions/0083-guest-data-on-login-phase-details.md)); completes [UC-9](requirements/UC-use-cases.md#uc-9-log-in-on-a-device-with-guest-data).
- **Depends on:** —
- **Owner steps:** none.
- **Expected path:** full.
- **Open points:** the sub-issues of [#48](https://github.com/luiki-dev/szop/issues/48).

### PH-50 Visual design review and standardization

- **Goal:** every screen built so far follows one design standard, and later phases have a guide that keeps new screens in it.
- **Delivers:** a review, in the code and on screen, of every screen and use case built so far, each case with several solutions settled with the owner; one guide for screens in later phases, from the design system's present rules, which are partly inconsistent and too weakly enforced; the fixes of the differences found, among them [OP-154](https://github.com/luiki-dev/szop/issues/479), [OP-155](https://github.com/luiki-dev/szop/issues/480), [OP-158](https://github.com/luiki-dev/szop/issues/492) and bug [#433](https://github.com/luiki-dev/szop/issues/433); [NFR-2](requirements/NFR-non-functional-requirements.md#nfr-2).9, [NFR-3](requirements/NFR-non-functional-requirements.md#nfr-3).4 and [ACC-4](requirements/ACC-accounts-and-guest-mode.md#acc-4).9 ([ADR 0086](decisions/0086-visual-design-standard-phase-details.md)); screenshot comparison in the end-to-end journeys; a way to extend the standard when a new component or visual element appears.
- **Depends on:** [PH-19](#ph-19-guest-data-on-login).
- **Owner steps:** none.
- **Expected path:** full.
- **Open points:** the sub-issues of [#478](https://github.com/luiki-dev/szop/issues/478).

### PH-39 Redis in the stack

- **Goal:** Redis runs next to PostgreSQL wherever Szop runs: one ElastiCache node in the demo, a container locally and in CI. The API connects to it and reports it in `/api/health`, ready for the rate limits and the event bus.
- **Delivers:** ElastiCache for Redis OSS, one `cache.t4g.micro` node in `infra/demo`'s private subnets, with encryption in transit, an AUTH token and a security group open only to the tasks; the deploy and plan roles' permissions for it; Redis in `compose.yaml` and in CI; the API's Redis client and its settings, and Redis in the readiness check; the threat model's second data store ([ADR 0036](decisions/0036-scalability-and-isolation.md), decision 6).
- **Depends on:** PH-37.
- **Owner steps:** apply `infra/base` from the branch, and again from `main` after the merge; press `demo-up` on the branch, check that `/api/health` reports Redis, then press `demo-down`.
- **Expected path:** full.
- **Open points:** the sub-issues of [#235](https://github.com/luiki-dev/szop/issues/235).

### PH-20 Quotas and rate limits

- **Goal:** a workspace cannot outgrow its quotas, and a script cannot flood the API, guest creation, registration or login. A user who hits a limit is told which one and what to do about it.
- **Delivers:** [LIM-1](requirements/LIM-limits.md#lim-1) (part: lists and items), [LIM-3](requirements/LIM-limits.md#lim-3), [LIM-4](requirements/LIM-limits.md#lim-4) (part: everything except password reset), [ACC-4](requirements/ACC-accounts-and-guest-mode.md#acc-4) (part: ACC-4.5, the import over a quota, from [PH-19](#ph-19-guest-data-on-login)); one limiter of the API's own, counting in Redis, so a limit holds across tasks, with a test across two instances ([ADR 0036](decisions/0036-scalability-and-isolation.md), decision 8). Later phases add their own quotas and limits.
- **Depends on:** PH-39: Redis.
- **Owner steps:** none.
- **Expected path:** full.
- **Open points:** the sub-issues of [#49](https://github.com/luiki-dev/szop/issues/49).

### PH-21 Shop in a store

- **Goal:** in the store, a user checks items off into the haul and sees in it the spent and remaining totals; afterwards, "Put all back" resets the list for next week.
- **Delivers:** [ITM-8](requirements/ITM-list-items.md#itm-8) (the amounts in the haul), [ORD-1](requirements/ORD-list-display-and-ordering.md#ord-1) (the rest: the amounts of ORD-1.5 and ORD-1.8, [ADR 0071](decisions/0071-list-items-phase-details.md#changes-to-the-roadmap)), [LST-5](requirements/LST-shopping-lists.md#lst-5) ("Put all back" with "Undo"); completes [UC-3](requirements/UC-use-cases.md#uc-3-shop-in-a-store) and [UC-4](requirements/UC-use-cases.md#uc-4-reuse-a-weekly-list).
- **Depends on:** —
- **Owner steps:** none.
- **Expected path:** full.
- **Open points:** the sub-issues of [#50](https://github.com/luiki-dev/szop/issues/50).
- **Bundled with:** [PH-51](#ph-51-units) and [PH-27](#ph-27-categories), in one spec and PR. The list owner's currency ([ITM-1](requirements/ITM-list-items.md#itm-1).3) moved to [PH-30](#ph-30-settings-and-account-deletion): the currency stays € until then.

### PH-22 Offline state

- **Goal:** when the connection drops or hangs, the app says so clearly and blocks changes instead of losing them.
- **Delivers:** [NET-1](requirements/NET-connectivity.md#net-1) (the rest: NET-1.1 and NET-1.2, the banner and the disabled controls, with the end-to-end journey with the network cut or slowed, [OP-040](https://github.com/luiki-dev/szop/issues/99)); NET-1.3 to NET-1.8 came with [PH-16d](#ph-16d-resilient-changes).
- **Depends on:** —
- **Owner steps:** none.
- **Expected path:** bounded, likely.
- **Open points:** the sub-issues of [#51](https://github.com/luiki-dev/szop/issues/51).

### PH-23 Smart input

- **Goal:** typing into a list's input suggests catalog products, and picking one adds it with its category, unit and price, then asks for the quantity. Enter adds the typed text as a one-off item, with an offer to save it to the catalog, and a duplicate offers to increase the existing item's quantity. An item in the haul can be edited.
- **Delivers:** [ITM-2](requirements/ITM-list-items.md#itm-2) (the rest; ITM-2.4 came with [PH-17](#ph-17-list-items) and ITM-2.6 with [PH-46](#ph-46-list-items-polish)), [ITM-3](requirements/ITM-list-items.md#itm-3), [ITM-4](requirements/ITM-list-items.md#itm-4), [ITM-6](requirements/ITM-list-items.md#itm-6) (part: ITM-6.5 and ITM-6.6), [ORD-1](requirements/ORD-list-display-and-ordering.md#ord-1) (part: ORD-1.7), [LST-1](requirements/LST-shopping-lists.md#lst-1) (part: LST-1.10); completes [UC-1](requirements/UC-use-cases.md#uc-1-first-visit-as-a-guest).
- **Depends on:** —
- **Owner steps:** none.
- **Expected path:** full.
- **Open points:** the sub-issues of [#52](https://github.com/luiki-dev/szop/issues/52).

### PH-24 Catalog browser

- **Goal:** from a list, a user browses the catalog's category tree, selects several products and adds them in one go.
- **Delivers:** [ITM-5](requirements/ITM-list-items.md#itm-5) (with ITM-5.3, moved from [ORD-5](requirements/ORD-list-display-and-ordering.md#ord-5).2 by [ADR 0071](decisions/0071-list-items-phase-details.md#changes-to-the-roadmap)); completes [UC-2](requirements/UC-use-cases.md#uc-2-plan-a-grocery-trip).
- **Depends on:** —
- **Owner steps:** none.
- **Expected path:** full.
- **Open points:** the sub-issues of [#53](https://github.com/luiki-dev/szop/issues/53).

### PH-25 Archive and duplicate

- **Goal:** a user archives a finished list, finds it read-only in the archive, unarchives it, and duplicates any list with every item unchecked.
- **Delivers:** [LST-2](requirements/LST-shopping-lists.md#lst-2), [LST-3](requirements/LST-shopping-lists.md#lst-3), [LST-4](requirements/LST-shopping-lists.md#lst-4); completes [UC-13](requirements/UC-use-cases.md#uc-13-archive-after-a-project).
- **Depends on:** —
- **Owner steps:** none.
- **Expected path:** bounded, likely.
- **Open points:** the sub-issues of [#54](https://github.com/luiki-dev/szop/issues/54).

### PH-26 Catalog and units

- **Goal:** a user adds, edits and deletes catalog products, with prices. The smart input suggests the new products, and items already on lists stay as they were. The units moved to [PH-51](#ph-51-units).
- **Delivers:** [PRD-1](requirements/PRD-catalog.md#prd-1), [PRD-3](requirements/PRD-catalog.md#prd-3), [ITM-6](requirements/ITM-list-items.md#itm-6) (part: ITM-6.2 and ITM-6.4), [ACC-4](requirements/ACC-accounts-and-guest-mode.md#acc-4) (part: ACC-4.10), [LIM-1](requirements/LIM-limits.md#lim-1) (part: products), [LIM-2](requirements/LIM-limits.md#lim-2) (part: product names); completes [UC-7](requirements/UC-use-cases.md#uc-7-customize-the-catalog).
- **Depends on:** —
- **Owner steps:** none.
- **Expected path:** full.
- **Open points:** the sub-issues of [#55](https://github.com/luiki-dev/szop/issues/55).

### PH-51 Units

- **Goal:** a user adds, renames and deletes units on a page of their own, and sets the step by which − and + change a quantity in each.
- **Delivers:** [UNT-1](requirements/UNT-units.md#unt-1) (the rest), [ACC-4](requirements/ACC-accounts-and-guest-mode.md#acc-4) (part: ACC-4.10, own units), [LIM-1](requirements/LIM-limits.md#lim-1) (part: units), [LIM-2](requirements/LIM-limits.md#lim-2) (part: unit names).
- **Depends on:** [PH-26](#ph-26-catalog-and-units), which adds the step to the units.
- **Owner steps:** none.
- **Expected path:** bounded, likely.
- **Open points:** the sub-issues of [#521](https://github.com/luiki-dev/szop/issues/521).

### PH-27 Categories

- **Goal:** a user shapes their own category tree in a category mode of the catalog: creates, renames, moves, reorders and deletes categories, and every list re-sorts to match the store.
- **Delivers:** [CAT-1](requirements/CAT-categories.md#cat-1), [CAT-2](requirements/CAT-categories.md#cat-2), [CAT-3](requirements/CAT-categories.md#cat-3) (part: products and list items; template items in [PH-28](#ph-28-templates)), [ACC-4](requirements/ACC-accounts-and-guest-mode.md#acc-4) (part: ACC-4.10, own categories), [LIM-1](requirements/LIM-limits.md#lim-1) (part: categories and their depth), [LIM-2](requirements/LIM-limits.md#lim-2) (part: category names); completes [UC-6](requirements/UC-use-cases.md#uc-6-match-the-store-layout).
- **Depends on:** —
- **Owner steps:** none.
- **Expected path:** full.
- **Open points:** the sub-issues of [#56](https://github.com/luiki-dev/szop/issues/56).
- **Also:** the marking of required fields in every form ([OP-171](https://github.com/luiki-dev/szop/issues/522)). The saved orders moved to [PH-54](#ph-54-categories-order-schemes).

### PH-55 Remove the Docker Sandbox

- **Goal:** Claude Code works only in the WSL distribution `Claude-Ubuntu`, and nothing in the repository or its documents still describes the Docker Sandbox (sbx) as where it works.
- **Delivers:** `sandbox/` and its CI job removed, with the tag `rip-sandbox` on the last commit that has them; the backup hook's scripts in `scripts/claude-backup/`; `sbx`'s permission rules dropped; the two documents of the sandbox in `docs/archive/`; the living documents and the ADR of [OP-178](https://github.com/luiki-dev/szop/issues/552), which supersedes [ADR 0076](decisions/0076-docker-sandbox-setup-phase-details.md), decision 13; the [Claude on WSL runbook](operations/claude-wsl.md) written for setting `Claude-Ubuntu` up again.
- **Depends on:** the runbook's branch merged ([#553](https://github.com/luiki-dev/szop/pull/553)).
- **Owner steps:** before the phase, Claude Code out of `Ubuntu` and sbx uninstalled (done); before the merge, push the tag `rip-sandbox`; after it, copy the hook scripts to `~/.claude/hooks/` again.
- **Expected path:** bounded.
- **Open points:** the sub-issues of [#554](https://github.com/luiki-dev/szop/issues/554).

### PH-54 Categories order schemes

- **Goal:** a user saves the order of the categories under a name ("Biedronka", "Lidl"), loads a saved order into the current one, and gives a list a saved order of its own.
- **Delivers:** [CAT-4](requirements/CAT-categories.md#cat-4).
- **Split from:** [PH-27](#ph-27-categories), whose brainstorm added the saved orders and then gave them a spec and PR of their own, to keep PH-27's size.
- **Depends on:** [PH-27](#ph-27-categories): the category mode holds the "Saved orders" button.
- **Owner steps:** none.
- **Expected path:** full.
- **Open points:** the sub-issues of [#546](https://github.com/luiki-dev/szop/issues/546).

### PH-28 Templates

- **Goal:** a user keeps reusable templates, built from scratch or saved from a list, and starts new lists from them. A guest's templates are imported along with their lists.
- **Delivers:** [TPL-1](requirements/TPL-templates.md#tpl-1), [TPL-2](requirements/TPL-templates.md#tpl-2), [TPL-3](requirements/TPL-templates.md#tpl-3), [LST-6](requirements/LST-shopping-lists.md#lst-6), [ACC-4](requirements/ACC-accounts-and-guest-mode.md#acc-4) (part: templates), [LIM-1](requirements/LIM-limits.md#lim-1) (part: templates), [LIM-2](requirements/LIM-limits.md#lim-2) (part: template names); completes [UC-5](requirements/UC-use-cases.md#uc-5-build-from-a-template).
- **Depends on:** —
- **Owner steps:** none.
- **Expected path:** full.
- **Open points:** the sub-issues of [#57](https://github.com/luiki-dev/szop/issues/57).

### PH-29 Password reset and change

- **Goal:** a user who forgot their password resets it through an emailed link, and a logged-in user changes it; either change logs out every other session.
- **Delivers:** [ACC-3](requirements/ACC-accounts-and-guest-mode.md#acc-3), [LIM-4](requirements/LIM-limits.md#lim-4) (part: password reset).
- **Depends on:** —
- **Owner steps:** none.
- **Expected path:** full.
- **Open points:** the sub-issues of [#58](https://github.com/luiki-dev/szop/issues/58).
- **Also:** mutation testing of the authentication files that [PH-18b](#ph-18b-registration) skipped, left from [OP-152](https://github.com/luiki-dev/szop/issues/463).

### PH-30 Settings and account deletion

- **Goal:** a user sets their display name and currency, and deletes their account with all its data after confirming their password.
- **Delivers:** [ACC-5](requirements/ACC-accounts-and-guest-mode.md#acc-5), [ITM-1](requirements/ITM-list-items.md#itm-1) (the rest: ITM-1.3, the list owner's currency, from [PH-21](#ph-21-shop-in-a-store)), [ACC-6](requirements/ACC-accounts-and-guest-mode.md#acc-6) (part: shared lists in [PH-32](#ph-32-sharing)), [APR-1](requirements/APR-appearance.md#apr-1) and [APR-2](requirements/APR-appearance.md#apr-2) (their place in settings); completes [UC-14](requirements/UC-use-cases.md#uc-14-delete-an-account) for the MVP ([PH-32](#ph-32-sharing) adds what happens to shared lists).
- **Depends on:** —
- **Owner steps:** none.
- **Expected path:** full.
- **Open points:** the sub-issues of [#59](https://github.com/luiki-dev/szop/issues/59).

### PH-52 Keyboard navigation on desktop

- **Goal:** a user works the whole app on a desktop by keyboard alone: moves between items, opens, checks and leaves an item, switches between lists, the catalog and the other sections, and opens a list's menu.
- **Delivers:** [KEY-1](requirements/KEY-keyboard.md#key-1), [KEY-2](requirements/KEY-keyboard.md#key-2), [KEY-3](requirements/KEY-keyboard.md#key-3), [KEY-4](requirements/KEY-keyboard.md#key-4): the keys for each action, set once for the whole app, and scenarios of moving through the app that test the coverage; the arrow keys and Space of [OP-141](https://github.com/luiki-dev/szop/issues/411), dropped in its favour.
- **Depends on:** [PH-30](#ph-30-settings-and-account-deletion), so every screen exists.
- **Owner steps:** none.
- **Expected path:** full.
- **Open points:** the sub-issues of [#538](https://github.com/luiki-dev/szop/issues/538).

### PH-31 Automatic cleanup

- **Goal:** guest workspaces and unverified accounts are deleted on schedule, and a guest who returns after theirs was deleted understands what happened.
- **Delivers:** [ACC-7](requirements/ACC-accounts-and-guest-mode.md#acc-7), [ACC-8](requirements/ACC-accounts-and-guest-mode.md#acc-8); the scheduled cleanup inside the API, tested with a controllable clock ([ADR 0007](decisions/0007-testing-strategy.md)); each run takes a PostgreSQL try-lock, so one task cleans up per round, with a test of two runs at once ([ADR 0036](decisions/0036-scalability-and-isolation.md), decision 9).
- **Depends on:** —
- **Owner steps:** none.
- **Expected path:** full.
- **Open points:** the sub-issues of [#60](https://github.com/luiki-dev/szop/issues/60).

## Stage 5: Later

**Exit:** every 🔜 requirement is delivered, and the demo's service scales with its load.

PH-32 and PH-33 are rough: each is split into smaller phases once the MVP is done ([ADR 0014](decisions/0014-roadmap.md), decision 3).

| Phase | Status | Spec | Plan | PR | Issue |
|---|---|---|---|---|---|
| [PH-45 Internationalization](#ph-45-internationalization) | 🚧 In progress | [spec](specs/2026-12-25-PH-45-languages-and-keyboard.md) | ➖ N/A: in the spec | [#591](https://github.com/luiki-dev/szop/pull/591) | [#394](https://github.com/luiki-dev/szop/issues/394) |
| [PH-32 Sharing](#ph-32-sharing) | ⬜ Not started | — | — | — | [#61](https://github.com/luiki-dev/szop/issues/61) |
| [PH-33 Live updates](#ph-33-live-updates) | ⬜ Not started | — | — | — | [#62](https://github.com/luiki-dev/szop/issues/62) |
| [PH-38 Autoscaling](#ph-38-autoscaling) | ⬜ Not started | — | — | — | [#234](https://github.com/luiki-dev/szop/issues/234) |
| [PH-53 Categories and products icons](#ph-53-categories-and-products-icons) | ⬜ Not started | — | — | — | [#539](https://github.com/luiki-dev/szop/issues/539) |
| [PH-56 Alternative hosting and Szop 24/7](#ph-56-alternative-hosting-and-szop-247) | ⬜ Not started | — | — | — | [#573](https://github.com/luiki-dev/szop/issues/573) |

### PH-45 Internationalization

- **Goal:** the user switches the app between English, Polish and Ukrainian, and without a choice the app speaks the browser's language.
- **Delivers:** [LNG-1](requirements/LNG-language.md#lng-1), [LNG-2](requirements/LNG-language.md#lng-2), [LNG-3](requirements/LNG-language.md#lng-3), [LNG-4](requirements/LNG-language.md#lng-4); one list of texts per language, checked for missing translations; the Polish and the Ukrainian texts; one branch and spec with [PH-52](#ph-52-keyboard-navigation-on-desktop).
- **Depends on:** —
- **Owner steps:** check the Polish texts.
- **Expected path:** full.
- **Open points:** the sub-issues of [#394](https://github.com/luiki-dev/szop/issues/394).

### PH-32 Sharing

- **Goal:** an owner shares a list with a registered user or through a link, as shopper or editor, manages who has access, and can take it back.
- **Delivers:** [SHR-1](requirements/SHR-sharing.md#shr-1), [SHR-2](requirements/SHR-sharing.md#shr-2), [SHR-3](requirements/SHR-sharing.md#shr-3), [SHR-4](requirements/SHR-sharing.md#shr-4), [SHR-5](requirements/SHR-sharing.md#shr-5); completes [UC-12](requirements/UC-use-cases.md#uc-12-revoke-access) and [UC-14](requirements/UC-use-cases.md#uc-14-delete-an-account); [UC-10](requirements/UC-use-cases.md#uc-10-share-with-a-household-member) and [UC-11](requirements/UC-use-cases.md#uc-11-hand-off-shopping-to-someone-without-an-account) (part: without live updates).
- **Depends on:** —
- **Owner steps:** none known yet.
- **Expected path:** split into several phases first.
- **Open points:** the sub-issues of [#61](https://github.com/luiki-dev/szop/issues/61).

### PH-33 Live updates

- **Goal:** everyone viewing a shared list sees the others' changes within a few seconds, without reloading.
- **Delivers:** [SYN-1](requirements/SYN-live-updates.md#syn-1), [SYN-2](requirements/SYN-live-updates.md#syn-2); completes [UC-10](requirements/UC-use-cases.md#uc-10-share-with-a-household-member) and [UC-11](requirements/UC-use-cases.md#uc-11-hand-off-shopping-to-someone-without-an-account); the event bus over Redis publish/subscribe, the client's reconnect and refetch, and a test across two instances ([ADR 0036](decisions/0036-scalability-and-isolation.md), decisions 5 and 7).
- **Depends on:** —
- **Owner steps:** none known yet.
- **Expected path:** split into several phases first.
- **Open points:** the sub-issues of [#62](https://github.com/luiki-dev/szop/issues/62).

### PH-38 Autoscaling

- **Goal:** the demo's service scales between two and four tasks with its load, and a short load test shows it scaling out and back in.
- **Delivers:** ECS Service Auto Scaling with target tracking (on average CPU, or on requests per target, as the brainstorm decides) between two and four tasks; the deploy role's permissions for Application Auto Scaling and the alarms it creates; a load script run from the owner's machine; the runbook's section on watching a scale-out; the connection budget checked again ([ADR 0036](decisions/0036-scalability-and-isolation.md), decisions 11 and 13).
- **Depends on:** PH-37.
- **Owner steps:** apply `infra/base` from the branch, and again from `main` after the merge; press `demo-up` on the branch, run the load test and watch the service scale out and back in, then press `demo-down`.
- **Expected path:** full.
- **Open points:** the sub-issues of [#234](https://github.com/luiki-dev/szop/issues/234).

### PH-53 Categories and products icons

- **Goal:** categories and products have icons, and a user changes the icon of any of them, picking from a catalog of icons or uploading their own.
- **Delivers:** icons for the seed's categories and products; an icon catalog with the seed's icons and more general ones for own categories and products; uploading an own icon, resized and cropped to a set size when needed.
- **Depends on:** [PH-27](#ph-27-categories).
- **Owner steps:** none known yet.
- **Expected path:** full.
- **Open points:** the sub-issues of [#539](https://github.com/luiki-dev/szop/issues/539).

### PH-56 Alternative hosting and Szop 24/7

- **Goal:** Szop runs all the time at a small monthly cost, on a host other than today's AWS setup, from the same image; the AWS demo stays as it is.
- **Delivers:** to be settled in the brainstorm, which starts from the [analysis of 2026-12-23](audits/2026-12-23-alternative-hosting-analysis.md): the hosts, their costs for 15, 1000 and more users, what to unplug from AWS, and the [questions to decide first](audits/2026-12-23-alternative-hosting-analysis.md#where-the-brainstorm-starts). It proposes a virtual private server at about €5 a month, with the image in GitHub's registry, a deployment folder for that host, database backups with a tried restore and an outage alarm.
- **Depends on:** —
- **Owner steps:** none known yet; at least choosing the host and opening the account there.
- **Expected path:** full.
- **Open points:** the sub-issues of [#573](https://github.com/luiki-dev/szop/issues/573).

## Candidates

Optional technical phases that change no behavior, in no particular order. A candidate becomes a phase, with the next free ID, when the owner decides to do it ([ADR 0014](decisions/0014-roadmap.md), decision 13). Feature ideas are not listed here: they live in the [future extensions](requirements/functional-requirements.md#future-extensions-ideas-not-committed) of the functional requirements.

| Candidate | What it would bring | Open point |
|---|---|---|
| Load testing | k6 runs against the demo environment | [OP-029](https://github.com/luiki-dev/szop/issues/114) |
| Supply-chain provenance | Signed attestations, a software bill of materials (SBOM) and an OpenSSF Scorecard | [OP-030](https://github.com/luiki-dev/szop/issues/115) |
| Storybook | A workshop and documentation for the components; to look at again after the first few feature phases | [OP-060](https://github.com/luiki-dev/szop/issues/117) |
| Isolation from other apps | What a second app in the account would need: a stack of its own for the shared pieces (the hosted zone and its domain-wide records, the OIDC provider, the budget), a budget per app, SES identities per app, or an account per app | [OP-100](https://github.com/luiki-dev/szop/issues/236) |
