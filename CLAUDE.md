# CLAUDE.md

Szop is a web application for tracking shopping lists (groceries and general shopping). See `README.md` for the high-level description.

## Project purpose

Szop is a **testbed for working with an autonomous agent**, with the app as its carrier ([ADR 0087](docs/decisions/0087-autonomous-phases.md)). The owner wants bigger implementations done in one go, their own time spent at the start and at the end, and less to read; and, still, to learn popular web application technologies.

How to work on it:

- **A phase in three moves.** At the start the owner is present: `/start-phase` runs the brainstorm, writes the spec and gets its part 1 approved. In between Claude builds alone from the spec's part 3, and stops only as [Stops](docs/specs/CLAUDE.md#stops) says. At the end `/finish-phase` handles the findings, writes the ADR and the summary and opens the PR; the owner validates the running result and merges. `/start-phase` replaces superpowers' brainstorming and plan skills; superpowers stays the build engine.
- **One spec per implementation** in `docs/specs/`, for a phase, a bundle or a change outside the roadmap, in four parts: for the owner, design, plan and progress, log (its growing sections in a `.log.md` file beside the spec). The spec holds everything a subagent or a new session needs, and a subagent is told which places to read ([ADR 0090](docs/decisions/0090-spec-log-and-task-reads.md)). The owner reads part 1 only. The rules are in [`docs/specs/CLAUDE.md`](docs/specs/CLAUDE.md).
- **The size is set each time:** at the brainstorm's start Claude proposes a bundle of roadmap phases, open points and bugs, with a reason; the owner approves or changes it.
- **Claude decides and reports** what a pattern, a requirement or the stops' examples settle, writes each call into the spec's part 4, and handles the review findings alone; only what is past the line of the stops reaches the owner, in one message.
- **Show UI on a mockup before building it** ([ADR 0068](docs/decisions/0068-mockups-before-ui.md)). Whenever a UI or UX element is decided, the owner first sees it on a mockup: static, one picture per state, with the dynamic changes described, shown in the brainstorm before the spec describes it. Ask the owner before making each mockup; if they decline, the element is agreed in text with their explicit consent, and the spec notes it ([ADR 0069](docs/decisions/0069-ask-before-a-mockup.md)). Otherwise, a design agreed in text only is not approved.
- **Read the visual standard before writing or changing UI.** Read [section 6](docs/architecture/visual-design.md#6-the-standard-house-elements-and-interaction-patterns) (the house elements and rules) and [section 7](docs/architecture/visual-design.md#7-how-a-phase-designs-its-screens) (how a screen is designed and how the standard is extended) of `docs/architecture/visual-design.md`. A screen uses the house elements and tokens and never writes a value itself; when an element is missing, add it to `components/ui/` or `index.css` first. The lint rule in `eslint.config.js` catches only part of this.
- **Record decisions in the project documentation.** The spec holds a phase's decisions while it runs; one ADR per implementation, written at the end, keeps the decision, the reason and the rejected options.
- **Explain choices.** When proposing a technology or approach, say why and what the trade-offs are, since learning is still a goal.
- **Say why a problem is a problem.** Every reported finding, open point or bug says what is expected and where (`visual-design.md`, the spec, an ADR, a requirement, or a reasonable user's expectation), what the code does instead, and why the difference matters; when no rule is broken and it is a matter of taste, say so. A bare observation ("two green buttons on the screen") is not a finding.
- **The project's shape** is in [ADR 0004](docs/decisions/0004-implementation-process.md), as changed by ADR 0087: the foundation topics settled direction; a living roadmap of phases in vertical slices ([`docs/roadmap.md`](docs/roadmap.md)); each implementation has its spec and meets the shared definition of done. [ADR 0054](docs/decisions/0054-leaner-documentation.md) says which document owns which facts.

## Git workflow

Follow [ADR 0009](docs/decisions/0009-git-workflow.md) and the guide in `docs/development/git-workflow.md`. In short:

- **Never commit to `main`.** Every change is made on a branch named `type/short-description` (`feat/shopping-lists`, `docs/adr-0010-ci-cd`) and reaches `main` through a pull request. One spec is one branch and one PR, holding its code and its spec, for one phase or a bundle.
- **Commit messages follow Conventional Commits** (`type(scope): description`, imperative). Within a phase, commits follow the spec's tasks, one commit and push per task. The PR title follows Conventional Commits too, since it becomes the merge commit's message.
- **Review your own changes before opening a PR, and fill in the PR template** (`.github/pull_request_template.md`).
- **Label a PR `skip-changelog` when readers of the release notes do not need it** (Claude Code's settings, process docs): the notes list one line per merged PR ([ADR 0042](docs/decisions/0042-releases-details.md)).
- **Address review comments with new commits** on the branch; don't rewrite history once a PR is open. Bring `main` in by merging it, not by rebasing.
- **Never merge a PR**, including release-please's release PR. Only the owner merges; the merge is the approval.
- **Never trigger `demo-up` or `demo-down`** unless the owner asks ([ADR 0010](docs/decisions/0010-ci-cd.md), consequences).
- **Don't work around the deny rules in `.claude/settings.json` or the push hook in `.claude/hooks/`** ([ADR 0012](docs/decisions/0012-security-baseline.md), decision 19; [ADR 0015](docs/decisions/0015-git-push-guard-hook.md)). They back the rules above; if one blocks something the owner asked for, say so and let the owner run it.
- **Work on a plain branch in the main checkout by default; a worktree only when the owner asks for one or runs a second session at the same time** (ADR 0009, decision 5; [ADR 0072](docs/decisions/0072-phase-approach-per-phase.md), decision 4). Never take a worktree a superpowers skill offers without the owner's yes, and never take a local merge. Finish a branch with `/finish-phase`, not the superpowers finishing skill ([ADR 0059](docs/decisions/0059-session-skills.md)).

## Project tracking

Follow [ADR 0024](docs/decisions/0024-github-project-tracking.md), [ADR 0027](docs/decisions/0027-open-points-on-github.md) and `docs/development/project-tracking.md`. **GitHub** (the issues and the fields of the [Szop project](https://github.com/users/luiki-dev/projects/3)) holds the status and the open points; **`roadmap.md`** holds each phase's plan and mirrors the status in its stage tables; **`docs/requirements/`** holds each requirement's acceptance criteria and their status ([ADR 0051](docs/decisions/0051-acceptance-criteria.md)). The steps and their `gh` commands are in the `/phase-tracking` skill.

Run `/phase-tracking`:

- when a phase's brainstorm starts, before the first question (the triage of ❔ New items, bugs included), and during the brainstorm (the acceptance criteria review);
- in the phase branch's first commit;
- when the spec is committed;
- when the phase's owner steps change;
- before opening the phase's PR;
- at the end of a phase;
- never to set ✅ Done on GitHub by hand: merging the PR does it.

Run it too when a bug is found, filed or triaged ([ADR 0058](docs/decisions/0058-bug-reports.md)), for any open-point change: something left to a later phase or topic, part of an open point done, an open point moved, gaining or losing a part, or dropped, and for anything else that moves an item (a phase split, a candidate picked up, an item blocked, an ADR made outside a phase).

## Working with Claude

Follow [ADR 0052](docs/decisions/0052-working-with-claude.md) as changed by [ADR 0087](docs/decisions/0087-autonomous-phases.md), and the guide in `docs/development/working-with-claude.md`, which holds the reasons. In short:

- **Limits first:** the Pro plan's limits come before the owner's time. Near 95% of a 5-hour window, finish the task, write the state into the spec's part 4, set a one-shot task to resume after the reset, and notify the owner ([Limits](docs/specs/CLAUDE.md#limits)). Part 1 and the summary carry a weekly-limit note.
- **Models:** Opus 5.5 for the brainstorm, the spec and coordinating the build; subagents on Sonnet 5.5 (Opus 5.5 with a reason), Haiku 5.5 for small, well-defined tasks, Fable 5.2 only for an exceptional, hard case. The spec's part 1 names the method and model of each task and the whole-branch review's model ([Choosing models](docs/development/working-with-claude.md#choosing-models)).
- **Sessions by context, not by stage:** a new session when the context nears 150k or the next step would cross it. When the owner is in the conversation, remind them at 150k to run `/compact` or `/session-handoff`, and at the approval of a spec when the context holds 60k or more, so the build starts fresh; during a build, no stop for the context: auto-compact at 200k is the net and the spec holds the state.
- **Session skills** ([ADR 0059](docs/decisions/0059-session-skills.md)): `/start-phase` starts a phase, `/finish-phase` ends it, `/demo-check` runs the hand checks after the PR opens; the owner runs `/session-handoff` to move to a new session and `/session-handoff resume <branch>` to open it.
- **Before a break longer than an hour with the owner in the conversation,** end the session or hand it off: the prompt cache lives one hour, and the first call after it writes the whole context again ([Breaks and the cache](docs/development/working-with-claude.md#breaks-and-the-cache)).
- **On AWS, only the profile `claude-readonly`, never the administrator's** ([ADR 0074](docs/decisions/0074-read-only-aws-access-phase-details.md)). When it has no valid login, or the denies hide what is needed (log lines, secret values, Terraform states), ask the owner; don't reach for another profile or a token in `~/.aws/sso/cache`.

## Documentation

- `docs/requirements/` — the living source of truth for what Szop does: `functional-requirements.md` is the index (how requirements and their acceptance criteria are written, the status of every requirement, the assumptions, actors and domain concepts, MVP/Later slicing and future extensions); one file per area, `<AREA-CODE>-<full-area-name>.md` (such as `ACC-accounts-and-guest-mode.md`, and `NFR-non-functional-requirements.md` for browsers, accessibility, performance and security), holds each requirement with its acceptance criteria and their status; `UC-use-cases.md` holds the use cases. Keep it updated when behavior changes or a phase finalizes, starts or delivers criteria.
- `docs/architecture/architecture.md` — the living technical architecture (components, layering, data model highlights, frontend state, later features). Keep it updated when the design changes.
- `docs/architecture/stack-overview.md` — a learning-oriented explanation of the stack and its concepts. Extend it when a new technology or concept enters the project.
- `docs/architecture/threat-model.md` — what Szop protects, who can act through which path, and what guards each entry point. Keep it updated when an actor or entry point is added.
- `docs/architecture/aws-resources.md` — diagrams of every AWS resource the Terraform configurations in `infra/` create, grouped by service and marked by stack, with the references between them. Keep it updated when a resource, or a reference between resources, is added, changed or removed in `infra/`.
- `docs/architecture/visual-design.md` — the living design system: the look, design tokens, typography, brand, and the layout and interaction principles every screen follows, with the approved mockups in `docs/architecture/visual-design/`. Keep it updated when the design system changes.
- `docs/glossary.md` — acronyms and terms used in the docs.
- `docs/roadmap.md` — the phases in order, grouped into stages, each with its goal, what it delivers, the owner's steps and its status. Keep a phase's row updated when its work starts, when its PR opens and before it is merged. It is the source of each phase's plan; the phase issue's body links it.
- `docs/development/project-tracking.md` — how the phases, open points and decision work are tracked as GitHub issues on the Szop project: labels, milestones, fields, statuses, how items move. GitHub is the source of status, open points and what comes next, and `roadmap.md` is the source of each phase's plan ([ADR 0027](docs/decisions/0027-open-points-on-github.md)).
- `docs/specs/` — one spec per implementation (a phase, a bundle, or a change outside the roadmap), in four parts. `docs/specs/CLAUDE.md` holds the rules for writing a spec and building from it, the stops and the repo-wide rules for implementers. `docs/superpowers/specs/` and `plans/` are frozen history.
- `docs/development/git-workflow.md` — the day-to-day git workflow: branches, commits, PRs, review, merging and releases.
- `docs/development/ci-cd.md` — how CI checks every PR: the workflows and jobs, `ci-ok` and the required checks, change detection, reading a failed run, Dependabot and the rules for every workflow. Keep it updated when a workflow changes.
- `docs/operations/demo-environment.md` — the runbook for Szop's environment on AWS: the one-time account setup, applying and destroying `infra/bootstrap`, and later applying base and spinning the demo up and down. Keep it updated when an infrastructure step changes.
- `docs/operations/docker-sandbox.md` — the runbook for the Docker Sandbox Claude Code works in: the rebuild, daily use, adding a tool, updating `sbx` with the last version proven, going back to WSL and the lost machine. Keep it updated when a step in `sandbox/` changes.
- `docs/development/testing.md` — how Szop is tested: the layers, running the suites, writing each kind of test, and the rules. Read it before writing or changing tests, and keep it updated when a test layer or tool changes.
- `docs/development/definition-of-done.md` — the one definition of done: every item, what it means, which PRs need it, and when a check must be repeated. The PR template mirrors it.
- `docs/development/phase-walkthrough.md` — one example phase end to end: commits, PRs, CI, demo, release-please and version tags, in order.
- `docs/development/working-with-claude.md` — working with Claude Code within the weekly limit: how usage builds up, a phase in sessions, the status line, choosing models, and measuring a phase with `scripts/token-usage.py`. Keep it updated when a habit, a threshold or the script changes.
- `docs/development/token-usage-evaluations.md` — the token usage evaluations: how to run one, each evaluation's findings, and the data file `docs/audits/token-usage/evaluations.csv` that collects their numbers for comparing and charting. Add a section and rows at each evaluation.
- `docs/development/github-settings.md` — every GitHub setting the workflow relies on, where it lives in GitHub, and why. Keep it updated when a setting changes.
- `docs/development/scripts.md` — every script in the `package.json` files: what it runs, when to run it, and which CI job or git hook runs it. Keep it updated when a script is added, changed or removed.
- `docs/development/setup.md` — the setup guide, from a clean Windows machine to passing checks, and the setup script of a Claude Code session in the cloud. Keep it updated when a tool or a step changes.
- `docs/development/tools/` — one page per development tool: what it is, why it was chosen, its configuration. Update a tool's page only when its configuration changes, without an explaining part.
- `docs/decisions/` — ADR-style decision records, numbered `NNNN-short-title.md`, each with context, options considered, the decision and its consequences. One ADR per implementation, written at its end; a significant decision outside one (architecture, technology, tooling, process) gets its own. For a new ADR, or a note on an earlier one, run `/new-adr`.
- `docs/archive/` — frozen records (the old open points register), never a source. Read its `CLAUDE.md` before using anything in it.

## Writing style for docs and explanations

- Spell out niche acronyms on first use (for example "single-page application (SPA)") and add them to `docs/glossary.md`. Common ones like API, UI, HTTP, JSON and SQL need no expansion.
- When using a HTTP response code, always put its meaning in the brackets next to the code. Example: 
404 [Not found].
- **Say whether a statement is a problem or a solution.** The reader must never have to guess if a sentence describes what is wrong today, what must happen, or what is only an option. In open points, bugs, findings, ADRs, specs and chat, label it: **Problem** (what happens today and why it is bad), **To do** (the decided solution, or the result that must be reached) or **To decide** (the options, the recommended one marked). Don't mix them in one paragraph, and don't write a problem as a neutral fact: "The deploy role may create a database of any class" reads like a permission that is wanted; "**Problem:** nothing stops the deploy role from creating an expensive database" does not.
- **Every written status or outcome gets its icon**, placed before the word, which stays (`✅ Accepted`, `⬜ Open`, `🎯 [MVP]`), so searching and screen readers still work. Legends list each icon with its word. No icons in headings: they change the heading's anchor. Use one vocabulary everywhere, and extend this list when a new status appears:
  - ✅ done or in force: ADR accepted, open point closed, finding fixed, phase done, `✅ Done` on the project
  - ⬜ open or not started: open point open, phase not started, `⬜ Backlog` on the project
  - 📌 to do next: `📌 Todo` on the project, an item picked to be done next
  - 🚧 in progress: open point or phase being worked on, `🚧 In progress` on the project
  - ⏳ deferred or waiting: finding deferred to an open point, `⏳ Blocked` on the project
  - ✖️ rejected or dropped: finding rejected, open point dropped without being done, `✖️ Dropped` on the project
  - ❌ failed or blocking: a failed plan, a blocking finding in the PR comment
  - ❔ pending: not decided or triaged yet, a draft acceptance criterion, a list of criteria not finalized, `❔ New` on the project
  - ➡️ moved: an acceptance criterion moved to another requirement, under a new ID
  - 📝 proposed, 🔁 superseded, ⛔ deprecated: ADR states
  - ✏️ refined, ➕ extended, 🧩 completed, 🔍 revisited (and 🔁 superseded): how a later ADR affected a decision, in the notes at the bottom of its cell
  - ➖ not applicable: `➖ N/A: reason` in the roadmap's stage tables, a bare `➖ N/A` in the definition of done and the PR template
  - 🔴 critical, 🟠 major, ⚪ minor: a bug's severity, the project's Severity field, and a review finding's severity (🟠 for Important)
  - 🎯 MVP, 🔜 Later, 💡 future extension, 🚫 out of scope: release slicing in the requirements
- **Refer to requirements, use cases and requirement areas by link, never by plain ID**: `[ACC-1](../requirements/ACC-accounts-and-guest-mode.md#acc-1)`, `[UC-3](../requirements/UC-use-cases.md#uc-3-shop-in-a-store)`, `[SHR](../requirements/SHR-sharing.md)` (the path relative to the document). Link every mention, not only the first. Headings and code stay plain. Audits are point-in-time records and stay as written.
- Long documents (roughly over 100 lines, with several sections: guides, walkthroughs, living docs) start with a `## Contents` section right after the introduction, linking every `##` and `###` heading. Keep it in sync when headings change. ADRs and the glossary don't need one.

## File summaries in code

Every `*.ts` and `*.tsx` file, tests and configuration included, starts with a summary in `//` comments, so the owner can understand a file before reading its code. Write it with a new file, and correct it in the same commit when a change makes it untrue.

- **A source file** has three parts: `Purpose:` (what the file is for), `Logic:` (what logic it holds, or "none") and `Exports:` (what it exports and for what: each export by name when there are at most five, otherwise in general who uses them and for what).
- **A test file** has two: `What is tested:` (the code or behavior, and how when that is not plain) and `Cases:` (the tests' titles as a list, nested like the `describe`s; a parameterized test is one line that says what its values cover).
- It stands first in the file, with an empty line after it. Other comments, such as `// Stryker disable all` and the reasons behind the code, stay below it.
- Use plain words, lines of at most 80 characters, and no history of changes.

Examples: `apps/api/src/access/workspace.ts` and `apps/api/src/security/cross-site.test.ts`.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- When graphify-out/graph.json exists, run `graphify query "<question>"` before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. Read raw files only for lines the graph or an earlier read already located. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- Before a graph query, if you changed code since the last commit, run `graphify update .` first (AST-only, no API cost).
