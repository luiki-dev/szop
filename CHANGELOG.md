# Changelog

## 0.6.0 (2027-01-02)

<!-- Release notes generated using configuration in .github/release.yml at main -->

## What's Changed
* fix(deps): raise the minimatch override to 11.0.25 by @luiki-dev-claude in https://github.com/luiki-dev/szop/pull/11
* build(deps): bump @base-ui/react from 1.9.0 to 1.10.0 by @luiki-dev-claude in https://github.com/luiki-dev/szop/pull/13
* feat: bring the AWS demo back at its own address by @luiki-dev-claude in https://github.com/luiki-dev/szop/pull/16
* fix(web): show the first load's placeholder once, without a flicker by @luiki-dev-claude in https://github.com/luiki-dev/szop/pull/19
* fix(deps): raise the glob override to 15.0.14 by @luiki-dev-claude in https://github.com/luiki-dev/szop/pull/20

## New Contributors
* @dependabot[bot] made their first contribution in https://github.com/luiki-dev/szop/pull/6

**Full Changelog**: https://github.com/luiki-dev/szop/compare/v0.5.0...v0.6.0

## 0.5.0 (2026-12-29)

<!-- Release notes generated using configuration in .github/release.yml at main -->

## What's Changed
* chore: pay off the server and tooling debt
* feat: sharing, live updates, notes, contacts and a currency per list

## 0.4.0 (2026-12-27)

<!-- Release notes generated using configuration in .github/release.yml at main -->

## What's Changed
* build(deps-dev): bump jsdom from 30.1.3 to 31.0.0
* feat: send email through Mailpit locally and Amazon SES on the demo
* feat(accounts): register with email and password, and move the guest's lists to the account (PH-18b)
* feat(accounts): log in and log out, on any device (PH-18c)
* feat(accounts): ask which guest lists to import after a login (PH-19)
* feat(web): one visual design standard for every screen (PH-50)
* feat: add Redis, rate limits and quotas
* feat: add products from the catalog to a list
* fix(deps): update semver to 7.8.6 (GHSA-rfgr-cjwv-66j6)
* feat: categories, units and the haul's amounts
* feat: archive, saved categories orders and templates
* fix: stable tests and small bugs
* fix(deps): update pnpm to 12.29.0
* feat: password reset, settings and automatic cleanup
* feat: offline state
* feat: add Polish, Ukrainian and control of the whole app by keyboard
* fix(web): start no screen fade while the phone's menu is on the screen

## 0.3.0 (2026-11-08)

<!-- Release notes generated using configuration in .github/release.yml at main -->

## What's Changed
* fix(api): let the landing page receive the health answer
* feat(landing): add a copyright line under the Szop link
* feat(web): add the design system with its tokens and a /design page
* feat(web): add the app shell with its menu, the raccoon logo and the color scheme choice
* feat: browse and search a seed catalog of categories and products (PH-15a)
* test: add StrykerJS mutation testing
* feat: let a guest create, open and rename lists (PH-16a)
* feat(api): create a guest's workspace from the default data
* fix: urgent security fixes (PH-42)
* fix: close the minor findings of the security audit
* feat(lists): delete and select lists, and show not-found pages
* feat(connectivity): give up hung changes, retry failed ones and send each once
* feat(items): add items to a list, check them into the haul and sort by category
* fix(items): polish the list screen for the phone's keyboard, toasts and focus

## 0.2.0 (2026-10-23)

<!-- Release notes generated using configuration in .github/release.yml at main -->

## What's Changed
* feat(landing): serve a landing page with the demo's status

## 0.1.0 (2026-10-23)

<!-- Release notes generated using configuration in .github/release.yml at main -->

## What's Changed
* docs(adr): add ADR 0009 git workflow
* docs(adr): add ADR 0010 CI/CD
* docs: add phase walkthrough and tables of contents
* docs: add the design sanity check and triage its findings
* docs: mark statuses and outcomes with icons
* docs(adr): add ADR 0012 security baseline
* docs: make requirement IDs linkable and link them everywhere
* docs(adr): add ADR 0013 visual design
* docs(adr): add ADR 0014 and the roadmap
* chore: add a Claude Code hook that guards git push
* build: set up the monorepo and toolchain
* docs: add a roadmap diagram to the README
* docs(adr): note later refinements in the decision tables
* ci: add the CI checks
* docs: add OP-070 and confirm two OP-067 checks
* docs: list open points' parts per phase
* feat(api): add the API skeleton
* docs: add OP-073, the Ring tail redesign idea
* feat(api): add the database
* feat(web): add the SPA skeleton
* docs: adopt the Ring tail redesign
* feat(api): serve the production build of the SPA
* docs(adr): add ADR 0024 and track work in GitHub Projects
* feat(api): add the web security baseline
* test(e2e): add the first E2E journey
* docs(adr): add ADR 0027 open points on GitHub, plans in the roadmap
* docs: add the rules for executing a plan
* build: add the container image
* build: add scripts to start and stop the database and the container image
* docs: spell out the project tracking steps in CLAUDE.md
* feat(infra): add the AWS account and the Terraform bootstrap
* feat(infra): add the domain and base infrastructure
* docs(adr): add ADR 0031, graphify not adopted for now
* feat: give CI access to AWS and add the teardown safety net
* feat: get the app ready for ECS and RDS
* feat: add the demo's network and the demo-up button
* docs(roadmap): add PH-36, the scalability and isolation analysis
* docs(roadmap): widen the README diagram to eleven phases a row
* docs: analyse scalability and isolation (PH-36)
* feat: run the app on ECS and RDS
* docs(infra): add diagrams of the AWS resources Terraform creates
* feat: make redeploys of the demo safe
* feat: run the demo on two tasks
* feat: scan the infrastructure and the image with Trivy
* feat: release versions with release-please
