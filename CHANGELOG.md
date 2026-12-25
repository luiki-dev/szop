# Changelog

## 0.4.0 (2026-12-25)

<!-- Release notes generated using configuration in .github/release.yml at main -->

## What's Changed
* build(deps-dev): bump jsdom from 30.1.3 to 31.0.0 by @luiki-dev-claude in https://github.com/luiki-dev/szop/pull/455
* feat: send email through Mailpit locally and Amazon SES on the demo by @luiki-dev-claude in https://github.com/luiki-dev/szop/pull/457
* feat(accounts): register with email and password, and move the guest's lists to the account (PH-18b) by @luiki-dev-claude in https://github.com/luiki-dev/szop/pull/464
* feat(accounts): log in and log out, on any device (PH-18c) by @luiki-dev-claude in https://github.com/luiki-dev/szop/pull/474
* feat(accounts): ask which guest lists to import after a login (PH-19) by @luiki-dev-claude in https://github.com/luiki-dev/szop/pull/490
* feat(web): one visual design standard for every screen (PH-50) by @luiki-dev-claude in https://github.com/luiki-dev/szop/pull/497
* feat: add Redis, rate limits and quotas by @luiki-dev-claude in https://github.com/luiki-dev/szop/pull/518
* feat: add products from the catalog to a list by @luiki-dev-claude in https://github.com/luiki-dev/szop/pull/529
* fix(deps): update semver to 7.8.6 (GHSA-rfgr-cjwv-66j6) by @luiki-dev-claude in https://github.com/luiki-dev/szop/pull/535
* feat: categories, units and the haul's amounts by @luiki-dev-claude in https://github.com/luiki-dev/szop/pull/548
* feat: archive, saved categories orders and templates by @luiki-dev-claude in https://github.com/luiki-dev/szop/pull/565
* fix: stable tests and small bugs by @luiki-dev-claude in https://github.com/luiki-dev/szop/pull/568
* fix(deps): update pnpm to 12.29.0 by @luiki-dev-claude in https://github.com/luiki-dev/szop/pull/570
* feat: password reset, settings and automatic cleanup by @luiki-dev-claude in https://github.com/luiki-dev/szop/pull/583
* feat: offline state by @luiki-dev-claude in https://github.com/luiki-dev/szop/pull/584

## New Contributors
* @luiki-dev-claude made their first contribution in https://github.com/luiki-dev/szop/pull/442

**Full Changelog**: https://github.com/luiki-dev/szop/compare/v0.3.0...v0.4.0

## 0.3.0 (2026-11-08)

<!-- Release notes generated using configuration in .github/release.yml at main -->

## What's Changed
* fix(api): let the landing page receive the health answer by @luiki-dev in https://github.com/luiki-dev/szop/pull/274
* feat(landing): add a copyright line under the Szop link by @luiki-dev in https://github.com/luiki-dev/szop/pull/279
* feat(web): add the design system with its tokens and a /design page by @luiki-dev in https://github.com/luiki-dev/szop/pull/282
* feat(web): add the app shell with its menu, the raccoon logo and the color scheme choice by @luiki-dev in https://github.com/luiki-dev/szop/pull/285
* feat: browse and search a seed catalog of categories and products (PH-15a) by @luiki-dev in https://github.com/luiki-dev/szop/pull/306
* test: add StrykerJS mutation testing by @luiki-dev in https://github.com/luiki-dev/szop/pull/310
* feat: let a guest create, open and rename lists (PH-16a) by @luiki-dev in https://github.com/luiki-dev/szop/pull/322
* feat(api): create a guest's workspace from the default data by @luiki-dev in https://github.com/luiki-dev/szop/pull/330
* fix: urgent security fixes (PH-42) by @luiki-dev in https://github.com/luiki-dev/szop/pull/369
* fix: close the minor findings of the security audit by @luiki-dev in https://github.com/luiki-dev/szop/pull/381
* feat(lists): delete and select lists, and show not-found pages by @luiki-dev in https://github.com/luiki-dev/szop/pull/384
* feat(connectivity): give up hung changes, retry failed ones and send each once by @luiki-dev in https://github.com/luiki-dev/szop/pull/396
* feat(items): add items to a list, check them into the haul and sort by category by @luiki-dev in https://github.com/luiki-dev/szop/pull/403
* fix(items): polish the list screen for the phone's keyboard, toasts and focus by @luiki-dev in https://github.com/luiki-dev/szop/pull/420


**Full Changelog**: https://github.com/luiki-dev/szop/compare/v0.2.0...v0.3.0

## 0.2.0 (2026-10-23)

<!-- Release notes generated using configuration in .github/release.yml at main -->

## What's Changed
* feat(landing): serve a landing page with the demo's status by @luiki-dev in https://github.com/luiki-dev/szop/pull/271


**Full Changelog**: https://github.com/luiki-dev/szop/compare/v0.1.0...v0.2.0

## 0.1.0 (2026-10-23)

<!-- Release notes generated using configuration in .github/release.yml at main -->

## What's Changed
* docs(adr): add ADR 0009 git workflow by @luiki-dev in https://github.com/luiki-dev/szop/pull/1
* docs(adr): add ADR 0010 CI/CD by @luiki-dev in https://github.com/luiki-dev/szop/pull/2
* docs: add phase walkthrough and tables of contents by @luiki-dev in https://github.com/luiki-dev/szop/pull/4
* docs: add the design sanity check and triage its findings by @luiki-dev in https://github.com/luiki-dev/szop/pull/3
* docs: mark statuses and outcomes with icons by @luiki-dev in https://github.com/luiki-dev/szop/pull/5
* docs(adr): add ADR 0012 security baseline by @luiki-dev in https://github.com/luiki-dev/szop/pull/6
* docs: make requirement IDs linkable and link them everywhere by @luiki-dev in https://github.com/luiki-dev/szop/pull/7
* docs(adr): add ADR 0013 visual design by @luiki-dev in https://github.com/luiki-dev/szop/pull/8
* docs(adr): add ADR 0014 and the roadmap by @luiki-dev in https://github.com/luiki-dev/szop/pull/9
* chore: add a Claude Code hook that guards git push by @luiki-dev in https://github.com/luiki-dev/szop/pull/10
* build: set up the monorepo and toolchain by @luiki-dev in https://github.com/luiki-dev/szop/pull/11
* docs: add a roadmap diagram to the README by @luiki-dev in https://github.com/luiki-dev/szop/pull/12
* docs(adr): note later refinements in the decision tables by @luiki-dev in https://github.com/luiki-dev/szop/pull/13
* ci: add the CI checks by @luiki-dev in https://github.com/luiki-dev/szop/pull/14
* docs: add OP-070 and confirm two OP-067 checks by @luiki-dev in https://github.com/luiki-dev/szop/pull/16
* docs: list open points' parts per phase by @luiki-dev in https://github.com/luiki-dev/szop/pull/17
* feat(api): add the API skeleton by @luiki-dev in https://github.com/luiki-dev/szop/pull/18
* docs: add OP-073, the Ring tail redesign idea by @luiki-dev in https://github.com/luiki-dev/szop/pull/19
* feat(api): add the database by @luiki-dev in https://github.com/luiki-dev/szop/pull/20
* feat(web): add the SPA skeleton by @luiki-dev in https://github.com/luiki-dev/szop/pull/22
* docs: adopt the Ring tail redesign by @luiki-dev in https://github.com/luiki-dev/szop/pull/21
* feat(api): serve the production build of the SPA by @luiki-dev in https://github.com/luiki-dev/szop/pull/23
* docs(adr): add ADR 0024 and track work in GitHub Projects by @luiki-dev in https://github.com/luiki-dev/szop/pull/157
* feat(api): add the web security baseline by @luiki-dev in https://github.com/luiki-dev/szop/pull/158
* test(e2e): add the first E2E journey by @luiki-dev in https://github.com/luiki-dev/szop/pull/163
* docs(adr): add ADR 0027 open points on GitHub, plans in the roadmap by @luiki-dev in https://github.com/luiki-dev/szop/pull/192
* docs: add the rules for executing a plan by @luiki-dev in https://github.com/luiki-dev/szop/pull/195
* build: add the container image by @luiki-dev in https://github.com/luiki-dev/szop/pull/196
* build: add scripts to start and stop the database and the container image by @luiki-dev in https://github.com/luiki-dev/szop/pull/198
* docs: spell out the project tracking steps in CLAUDE.md by @luiki-dev in https://github.com/luiki-dev/szop/pull/199
* feat(infra): add the AWS account and the Terraform bootstrap by @luiki-dev in https://github.com/luiki-dev/szop/pull/203
* feat(infra): add the domain and base infrastructure by @luiki-dev in https://github.com/luiki-dev/szop/pull/207
* docs(adr): add ADR 0031, graphify not adopted for now by @luiki-dev in https://github.com/luiki-dev/szop/pull/212
* feat: give CI access to AWS and add the teardown safety net by @luiki-dev in https://github.com/luiki-dev/szop/pull/215
* feat: get the app ready for ECS and RDS by @luiki-dev in https://github.com/luiki-dev/szop/pull/226
* feat: add the demo's network and the demo-up button by @luiki-dev in https://github.com/luiki-dev/szop/pull/227
* docs(roadmap): add PH-36, the scalability and isolation analysis by @luiki-dev in https://github.com/luiki-dev/szop/pull/230
* docs(roadmap): widen the README diagram to eleven phases a row by @luiki-dev in https://github.com/luiki-dev/szop/pull/232
* docs: analyse scalability and isolation (PH-36) by @luiki-dev in https://github.com/luiki-dev/szop/pull/242
* feat: run the app on ECS and RDS by @luiki-dev in https://github.com/luiki-dev/szop/pull/246
* docs(infra): add diagrams of the AWS resources Terraform creates by @luiki-dev in https://github.com/luiki-dev/szop/pull/252
* feat: make redeploys of the demo safe by @luiki-dev in https://github.com/luiki-dev/szop/pull/251
* feat: run the demo on two tasks by @luiki-dev in https://github.com/luiki-dev/szop/pull/254
* feat: scan the infrastructure and the image with Trivy by @luiki-dev in https://github.com/luiki-dev/szop/pull/260
* feat: release versions with release-please by @luiki-dev in https://github.com/luiki-dev/szop/pull/263

## New Contributors
* @luiki-dev made their first contribution in https://github.com/luiki-dev/szop/pull/1
* @dependabot[bot] made their first contribution in https://github.com/luiki-dev/szop/pull/165

**Full Changelog**: https://github.com/luiki-dev/szop/commits/v0.1.0
