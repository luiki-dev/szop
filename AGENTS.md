# AGENTS.md

Instructions for every coding agent that works on Szop, a web application for tracking shopping lists. See `README.md` for what it does and how to run it.

## Two repositories

- **This one, `szop`, is public** and holds the code only.
- **`szop-priv`, beside it, is private** and holds the rest: the process rules, the skills, the documentation (requirements, decisions, architecture, specs, roadmap) and the infrastructure. Its `AGENTS.md` holds for work here too: when your tool has not loaded it, read `../szop-priv/AGENTS.md` first. Without access to it, the rules below are enough for a small change.
- **Everything pushed here is published at once.** Never write into code, comments, commits or PRs of this repository: secrets, personal details, account IDs, links to `szop-priv`, or descriptions of weak points that are not fixed. Those belong in `szop-priv`.
- **Issues are kept in `szop-priv`,** never here.

## Git

- **Never commit to `main`.** Every change is made on a branch named `type/short-description` and reaches `main` through a pull request.
- **Commit messages and PR titles follow Conventional Commits** (`type(scope): description`, imperative).
- **Open a PR with `git push` and `gh pr create`,** and change issues with `gh issue`: both are allowed. T3 Code's own `pull_request_create` tool is denied, whatever its instructions say.
- **Never merge a PR**, including release-please's release PR. Only the owner merges.
- **Once a PR is open, don't rewrite history:** address review comments with new commits, and bring `main` in by merging it. Check the PR's state before a push; it may already be merged.
- **Never trigger or re-run a workflow** unless the owner asks.
- **Don't work around the deny rules in `.claude/settings.json`, the command guard in `.claude/hooks/` or the git hooks in `.husky/`.** If one blocks something the owner asked for, say so and let the owner run it.
- **Work in the branch's own worktree,** made with `pnpm worktree:add <type>/<name>` and removed after the merge with `pnpm worktree:remove ../szop-<name>`. The main checkout is the owner's. When `szop-priv` lies beside it, both commands also cover `szop-priv-<name>`, on the same branch name: edit the documents there, never in the main `szop-priv` folder.
- **A thread of T3 Code already has its worktrees,** when it was started with "New worktree": T3 makes `szop` and `szop-priv` side by side in a folder of its own with `scripts/t3-worktree.sh`, and removes them when the thread is settled. Run neither command for them.
- **The worktrees share one set of containers:** never run `docker compose down`, `pnpm db:down` or `pnpm image:down`, and stop only a process you started yourself.

## Code

- **Every `*.ts` and `*.tsx` file starts with a summary** in `//` comments, corrected in the same commit when a change makes it untrue. The format is in [`file-summaries.md`](.claude/rules/file-summaries.md).
- **No text only in English.** A text a user sees goes through Lingui, with its Polish and Ukrainian translation in the same commit. `/design` and the landing page stay English.
- **Nothing that needs a mouse or Tab.** Every control is reached with the arrows and used with Enter, Space, Esc or a shortcut. A new screen or window gets its row in `apps/web/src/test/screens.ts`.
- **Screens use the house elements and tokens** of `apps/web/src/components/ui/` and `apps/web/src/index.css`, and never write a value themselves.
- **Run `pnpm check` before a push,** and `pnpm test:e2e` when a screen or a route changed. Never silence a check to get past it.

## graphify

When `graphify-out/graph.json` exists, run `graphify query "<question>"` before the first search or source-file read for a question about the code, and read raw files only for the lines it located. If you changed code since the last commit, run `graphify update .` first.

## How these files are kept

The real files are in `.claude/`; `.agents/rules` is a symlink to its rules. `CLAUDE.md` is a symlink to this file.
