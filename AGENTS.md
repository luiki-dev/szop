# AGENTS.md

Instructions for every coding agent that works on Szop.

Szop is a web application for tracking shopping lists (groceries and general shopping). See `README.md` for the high-level description.

## How to read these instructions

- **"The agent" is you,** whichever tool you run in. In documents that say "Claude" as the one who does the work, the same holds.
- **`/name` is a skill:** `.agents/skills/name/SKILL.md`. When your tool does not list it, read that file and follow it.
- **Some folders have their own `AGENTS.md`:** `docs/specs/`, `docs/archive/`, `docs/superpowers/plans/` and `docs/superpowers/specs/`. Read it before working in that folder, unless your tool already loaded it.
- **Two rules cover kinds of files:** read [`docs-style.md`](.claude/rules/docs-style.md) before writing or changing a Markdown file, and [`file-summaries.md`](.claude/rules/file-summaries.md) before creating or changing a `*.ts` or `*.tsx` file, unless your tool already loaded them.
- **One tool's own rules stay apart:** [`.claude/rules/claude-code.md`](.claude/rules/claude-code.md) is for Claude Code only, which loads it by itself.
- **The real files are in `.claude/`,** and `.agents/skills` and `.agents/rules` are symlinks to them: edit them there. `CLAUDE.md` is a symlink to the `AGENTS.md` beside it; a folder that gets its own `AGENTS.md` gets that symlink too.

## Project purpose

Szop is a **testbed for working with an autonomous agent**, with the app as its carrier ([ADR 0087](docs/decisions/0087-autonomous-phases.md)). The owner wants bigger implementations done in one go, their own time spent at the start and at the end, and less to read; and, still, to learn popular web application technologies.

How to work on it:

- **A phase in three moves.** `/start-phase` runs the brainstorm with the owner, writes the spec and gets its part 1 approved. The agent then builds alone from the spec's part 3, and stops only as [Stops](docs/specs/AGENTS.md#stops) says. `/finish-phase` handles the findings, writes the ADR and the summary and opens the PR; the owner validates the running result and merges. `/start-phase` replaces superpowers' brainstorming and plan skills; superpowers stays the build engine.
- **One spec per implementation** in `docs/specs/`, for a phase, a bundle or a change outside the roadmap. The owner reads its part 1 only. Read [`docs/specs/AGENTS.md`](docs/specs/AGENTS.md) before writing a spec or building from one.
- **The size is set each time:** at the brainstorm's start the agent proposes a bundle of roadmap phases, open points and bugs, with a reason; the owner approves or changes it.
- **The agent decides and reports** what a pattern, a requirement or the stops' examples settle, writes each call into the spec's log, and handles the review findings alone; only what is past the line of the stops reaches the owner, in one message.
- **Show UI on a mockup before building it** ([ADR 0068](docs/decisions/0068-mockups-before-ui.md), [ADR 0069](docs/decisions/0069-ask-before-a-mockup.md)). Whenever a UI or UX element is decided, the owner first sees it on a mockup in the brainstorm: static, one picture per state, with the dynamic changes described. Ask the owner before making each mockup; if they decline, the element is agreed in text with their explicit consent, and the spec notes it. Otherwise, a design agreed in text only is not approved.
- **Read the visual standard before writing or changing UI:** [section 6](docs/architecture/visual-design.md#6-the-standard-house-elements-and-interaction-patterns) and [section 7](docs/architecture/visual-design.md#7-how-a-phase-designs-its-screens) of `docs/architecture/visual-design.md`. A screen uses the house elements and tokens and never writes a value itself; when an element is missing, add it to `components/ui/` or `index.css` first. The lint rule catches only part of this.
- **Record decisions in the project documentation:** in the spec while a phase runs, then in one ADR per implementation, written at the end, with the decision, the reason and the rejected options.
- **Explain choices.** When proposing a technology or approach, say why and what the trade-offs are, since learning is still a goal.
- **Say why a problem is a problem.** Every reported finding, open point or bug says what is expected and where (`visual-design.md`, the spec, an ADR, a requirement, or a reasonable user's expectation), what the code does instead, and why the difference matters; when no rule is broken and it is a matter of taste, say so. A bare observation ("two green buttons on the screen") is not a finding.

## Every UI change: three languages and the keyboard

Both rules hold for every change that touches what a user sees or uses, a bug fix included. They are part of the work, never a later phase or an open point.

- **No text only in English.** English stands in the code through Lingui ([how](docs/development/tools/lingui.md#everyday-use)), and the agent writes the Polish and the Ukrainian translation in the same commit, by [the rules for a translation](docs/development/tools/lingui.md#everyday-use). That covers messages of the server, emails, names for screen readers and new products of the starting catalog. `/design` and the landing page stay English.
- **The spec's summary lists the new Polish texts,** so the owner can read them; nobody checks the Ukrainian ones yet ([OP-186](https://github.com/luiki-dev/szop/issues/590)).
- **Nothing that needs a mouse or Tab.** Every control is reached with the arrows and used with Enter, Space, Esc or a shortcut, by [the rules of the keyboard](docs/architecture/visual-design.md#the-keyboard). A new action that people use often gets a shortcut, or the spec says why not; a new screen or window gets its row in `apps/web/src/test/screens.ts`.
- **The brainstorm of a UI phase asks about both:** the Polish wording of the main texts, and what the keys do on the new screen.
- **What fails without them:** `pnpm lint` (a text outside Lingui), `pnpm check:translations` (a missing translation) and the keyboard sweep in `pnpm test` (a control only Tab reaches). Never silence one to get past it.

## Git workflow

Follow [ADR 0009](docs/decisions/0009-git-workflow.md) and the guide in `docs/development/git-workflow.md`. In short:

- **Never commit to `main`.** Every change is made on a branch named `type/short-description` (`feat/shopping-lists`, `docs/adr-0010-ci-cd`) and reaches `main` through a pull request. One spec is one branch and one PR.
- **Commit messages follow Conventional Commits** (`type(scope): description`, imperative). Within a phase, commits follow the spec's tasks, one commit and push per task. The PR title follows Conventional Commits too, since it becomes the merge commit's message.
- **Review your own changes before opening a PR, and fill in the PR template** (`.github/pull_request_template.md`).
- **Label a PR `skip-changelog` when readers of the release notes do not need it** (the agents' settings, process docs): the notes list one line per merged PR ([ADR 0042](docs/decisions/0042-releases-details.md)).
- **Address review comments with new commits** on the branch; don't rewrite history once a PR is open. Bring `main` in by merging it, not by rebasing.
- **Check the PR's state before a push** to a branch that has one (`gh pr list --head <branch> --state all`): it may already be merged, and then a follow-up needs a new branch.
- **Never merge a PR**, including release-please's release PR. Only the owner merges; the merge is the approval.
- **Never trigger `demo-up` or `demo-down`** unless the owner asks ([ADR 0010](docs/decisions/0010-ci-cd.md), consequences).
- **Don't work around the deny rules in `.claude/settings.json`, the command guard in `.claude/hooks/` or the git hooks in `.husky/`** ([ADR 0012](docs/decisions/0012-security-baseline.md), decision 19; [ADR 0015](docs/decisions/0015-git-push-guard-hook.md)). They back the rules above; if one blocks something the owner asked for, say so and let the owner run it.
- **Work only in the branch's own worktree,** made with `pnpm worktree:add <type>/<name>` and removed after the merge with `pnpm worktree:remove ../szop-<name>` ([the rules](docs/development/git-workflow.md#1-start-a-branch)). The main checkout is the owner's: don't switch branches, edit files or run the app there. A cloud session has its own clone and needs no worktree. Never take a worktree a superpowers skill offers, and never a local merge.
- **The worktrees share one set of containers:** never run `docker compose down`, `pnpm db:down` or `pnpm image:down`, and stop only a process you started yourself.
- **Finish a branch with `/finish-phase`**, not the superpowers finishing skill ([ADR 0059](docs/decisions/0059-session-skills.md)).

## Project tracking

**GitHub** (the issues and the fields of the [Szop project](https://github.com/users/luiki-dev/projects/3)) holds the status and the open points; **`roadmap.md`** holds each phase's plan and mirrors the status; **`docs/requirements/`** holds the acceptance criteria and their status. The rules are in `docs/development/project-tracking.md`, the steps and `gh` commands in the `/phase-tracking` skill.

Run `/phase-tracking`:

- when a phase's brainstorm starts, before the first question, and during it (the acceptance criteria review);
- in the phase branch's first commit;
- when the spec is committed;
- when the phase's owner steps change;
- before opening the phase's PR;
- at the end of a phase;
- when a bug is found, filed or triaged;
- for any open-point change (added, part done, moved, gains or loses a part, dropped), and for anything else that moves an item (a phase split, a candidate picked up, an item blocked, an ADR made outside a phase).

Never set ✅ Done on GitHub by hand: merging the PR does it.

## Working with an agent

The reasons and details are in `docs/development/working-with-claude.md` ([ADR 0052](docs/decisions/0052-working-with-claude.md), [ADR 0087](docs/decisions/0087-autonomous-phases.md)).

- **Limits first:** the limits of the tool's plan come before the owner's time. Before one runs out, stop as [Limits](docs/specs/AGENTS.md#limits) says: finish the task, commit and push, write the state into the spec, tell the owner.
- **One agent builds at a time.** The one that takes over writes it into the spec first ([Taking over](docs/specs/AGENTS.md#taking-over)).
- **Models by role:** the main model for the brainstorm, the spec and coordinating the build; subagents on the standard model (the main one with a reason), the small model for small, well-defined tasks, the exceptional model only for an exceptional, hard case. Claude's are in `claude-code.md`; in another tool, take its nearest ones.
- **Sessions by context, not by stage:** a new session when the context nears the size where your tool works worse, or the next step would cross it. During a build, no stop for the context: the spec holds the state.
- **Session skills:** `/start-phase` starts a phase, `/finish-phase` ends it, `/demo-check` runs the hand checks after the PR opens; the owner runs `/session-handoff` to move to a new session and `/session-handoff resume <branch>` to open it.
- **On AWS, only the profile `claude-readonly`, never the administrator's** ([ADR 0074](docs/decisions/0074-read-only-aws-access-phase-details.md)). When it has no valid login, or the denies hide what is needed (log lines, secret values, Terraform states), ask the owner; don't reach for another profile or a token in `~/.aws/sso/cache`.

## Documentation

**Before a commit, go through this table:** a change that meets a row's condition updates that document in the same branch. The table is also the map of where to look.

| Document | Update it when |
|---|---|
| `docs/requirements/`: `functional-requirements.md` (the index and the rules), one file per area, `UC-use-cases.md`. The source of truth for what Szop does | behavior changes, or a phase finalizes, starts or delivers criteria |
| `docs/roadmap.md`: each phase's plan | a phase's work starts, its PR opens, before its merge |
| `docs/architecture/architecture.md` | the design changes |
| `docs/architecture/stack-overview.md` | a new technology or concept enters the project |
| `docs/architecture/threat-model.md` | an actor or entry point is added |
| `docs/architecture/aws-resources.md` | a resource, or a reference between resources, changes in `infra/` |
| `docs/architecture/visual-design.md` | the design system changes |
| `docs/glossary.md` | a niche acronym or term is first used |
| `docs/operations/demo-environment.md` | an infrastructure step changes |
| `docs/operations/claude-wsl.md` | a step of `Claude-Ubuntu`'s setup or a script in `scripts/claude-backup/` changes |
| `docs/operations/codex-and-antigravity.md` | a file in `.codex/` or `.agents/`, the command guard or `.husky/pre-push` changes, or one of the two tools is installed |
| `docs/development/testing.md`: read it before writing or changing tests | a test layer or tool changes |
| `docs/development/ci-cd.md` | a workflow changes |
| `docs/development/github-settings.md` | a GitHub setting changes |
| `docs/development/scripts.md` | a `package.json` script is added, changed or removed |
| `docs/development/setup.md` | a tool or a setup step changes |
| `docs/development/tools/`: one page per tool; `lingui.md` before writing a text a user sees | the tool's configuration changes (no explaining part) |
| `docs/development/working-with-claude.md` | a habit, a threshold or `scripts/token-usage.py` changes |
| `docs/development/token-usage-evaluations.md` and `docs/audits/token-usage/evaluations.csv` | a token usage evaluation is run |
| `docs/development/git-workflow.md`, `project-tracking.md`, `definition-of-done.md` (the PR template mirrors it), `phase-walkthrough.md` | the process they describe changes |
| `docs/decisions/`: ADRs, `NNNN-short-title.md` | a significant decision is made (architecture, technology, tooling, process): run `/new-adr`, also for a note on an earlier ADR |

`docs/superpowers/specs/` and `plans/` are frozen history, and so is `docs/archive/`, never a source: read its `CLAUDE.md` before using anything in it. [ADR 0054](docs/decisions/0054-leaner-documentation.md) says which document owns which facts.

## Writing style

For every text: documents, chat, issues, PRs. `.claude/rules/docs-style.md` adds the rules for Markdown files (the glossary, links to requirements, contents); read it before writing Markdown.

- Put the meaning of an HTTP response code in brackets next to it: 404 [Not found].
- Spell out niche acronyms on first use.
- **Say whether a statement is a problem or a solution.** In open points, bugs, findings, ADRs, specs and chat, label it: **Problem** (what happens today and why it is bad), **To do** (the decided solution, or the result that must be reached) or **To decide** (the options, the recommended one marked). Don't mix them in one paragraph, and don't write a problem as a neutral fact: not "The deploy role may create a database of any class" but "**Problem:** nothing stops the deploy role from creating an expensive database".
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
- **Refer to requirements, use cases and requirement areas by link, never by plain ID,** every time.

## File summaries in code

Every `*.ts` and `*.tsx` file, tests and configuration included, starts with a summary in `//` comments: write it with a new file, and correct it in the same commit when a change makes it untrue. The format is in `.claude/rules/file-summaries.md`; read it before creating one.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- When graphify-out/graph.json exists, run `graphify query "<question>"` before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. Read raw files only for lines the graph or an earlier read already located. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- Before a graph query, if you changed code since the last commit, run `graphify update .` first (AST-only, no API cost).
