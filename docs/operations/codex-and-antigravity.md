# Codex and Antigravity runbook

How to install Codex and Antigravity next to Claude Code in `Claude-Ubuntu`, check that Szop's rules hold in them, and give them work.

**⚠️ Never run yet.** This page was written from the tools' documentation of December 2026, before either was installed. The repository is prepared for both, and nothing here is proven until [the checks](#7-the-checks) pass. Correct this page in the same branch when a step turns out different.

## Contents

- [What the repository already holds](#what-the-repository-already-holds)
- [1. Before the installation](#1-before-the-installation)
- [2. The installation and the login](#2-the-installation-and-the-login)
- [3. The global instructions](#3-the-global-instructions)
- [4. Trusting the project and its hooks](#4-trusting-the-project-and-its-hooks)
- [5. The sandbox and the network](#5-the-sandbox-and-the-network)
- [6. superpowers, context7 and graphify](#6-superpowers-context7-and-graphify)
- [7. The checks](#7-the-checks)
- [8. Giving it work](#8-giving-it-work)
- [What the guard does not see](#what-the-guard-does-not-see)

## What the repository already holds

| | Codex | Antigravity |
|---|---|---|
| Instructions | `AGENTS.md` in the root, and in the folders between it and the one the session starts in | the same |
| Rules for kinds of files | none of its own: the root `AGENTS.md` says when to read them | `.agents/rules/`, a symlink to `.claude/rules/`, loaded by `globs:` |
| Skills | `.agents/skills/`, a symlink to `.claude/skills/` | the same |
| The command guard | `.codex/hooks.json` | `.agents/hooks.json` |
| context7 | `.codex/config.toml` | `.agents/mcp_config.json` |
| The read-only AWS profile | `.codex/config.toml` | nothing: see [step 2](#2-the-installation-and-the-login) |
| Force pushes, deletions and tags | `.husky/pre-push`, for every tool that pushes as `luiki-dev-claude` | the same |

Neither tool loads `docs/specs/AGENTS.md` when a session that started in the root opens a file there; the root `AGENTS.md` tells it to read the file.

## 1. Before the installation

Read these again, since both tools change often. When one says something else than this page, the documentation is right.

- **Codex:** [hooks](https://learn.chatgpt.com/docs/hooks.md) (the trust, linked worktrees, what a failed hook does), [approvals and security](https://learn.chatgpt.com/docs/agent-approvals-security.md) (the sandbox), [the CLI](https://learn.chatgpt.com/docs/codex/cli.md) (the installation).
- **Antigravity:** [hooks](https://antigravity.google/docs/hooks/) (the input's field `CommandLine`, the answer `decision`, failures), [workspace trust](https://antigravity.google/docs/workspace-trust/) (it describes the Antigravity App; the command-line tool has a trust prompt of its own, which that page does not describe), [permissions](https://antigravity.google/docs/permissions/) (the modes), [sandbox](https://antigravity.google/docs/sandbox/), [getting started](https://antigravity.google/docs/getting-started/) (the installation).

The change that prepared the repository must be on `main`, and the main checkout up to date (`git pull`): in a linked worktree Codex can read the project's hooks from the main checkout.

## 2. The installation and the login

1. **Install only the command-line tools, as `claude` in `Claude-Ubuntu`,** each into the home folder as its documentation says: `codex`, `agy`. Look at an installation script before running it. **⚠️ Don't** install them in `Ubuntu`: the owner's GitHub and AWS credentials are there, and `pre-push` lets the owner's pushes through.
2. **Sign in** with the owner's ChatGPT and Google accounts. As with the claude.ai login, any process of `claude` can read these logins ([threat model](../architecture/threat-model.md#risks-accepted-on-purpose)), so give the account no more than the tool needs.
3. **GitHub needs nothing:** `git` and `gh` are already signed in as the machine account. Check it: `git config user.name` prints `luiki-dev-claude`. `pre-push` recognizes the agent by this name.
4. **AWS for Antigravity:** the repository sets no variable for it, so start it with the profile: `AWS_PROFILE=claude-readonly agy`.

## 3. The global instructions

Each tool gets a copy of the owner's instructions, as Claude Code has them:

```bash
mkdir -p ~/.codex ~/.gemini
cp ~/.claude/owner-CLAUDE.md ~/.codex/AGENTS.md
cp ~/.claude/owner-CLAUDE.md ~/.gemini/AGENTS.md
```

They are copies: after a change to `owner-CLAUDE.md`, run it again.

## 4. Trusting the project and its hooks

Until this is done, the guard does **not** run, and the tool works without it.

- **Codex:** start `codex` in the branch's worktree and trust the project when it asks. Then `/hooks`: read the hook, compare it with `.codex/hooks.json`, trust it. Codex skips a hook that is new or whose definition changed until it is trusted again, and warns at the start. It does not notice a change in the guard's own file.
- **Antigravity:** start `agy` in the worktree and answer its trust prompt with yes. Then `/hooks` lists `command-guard`. The documentation does not say whether it runs the project's hooks before that answer, so take it that it does not.
- **Each new worktree is another folder,** so the tool may ask again. Look at `/hooks` at the start of every session in a new worktree.

## 5. The sandbox and the network

`Claude-Ubuntu` is the outer boundary; each tool also has a sandbox of its own, and Szop's work goes past it:

- **Codex's default** (`workspace-write`, approval on request) has no network and makes `.git`, `.agents` and `.codex` read-only. So a commit, a push, `gh`, `pnpm install`, `pnpm worktree:add` and probably the tests that need PostgreSQL ask first.
- **Antigravity's sandbox** has no network either, and hides `.env` and most of `~/.config`, where `gh` keeps its token. So the API's tests, `gh` and a push run outside it. **⚠️ Whether it asks you first depends on the mode:**
  - **`auto`,** the default where the sandbox is available: the sandbox is on, and the tool itself judges a command that must run outside it. What it takes for safe and reversible runs without a question, so a `gh` command or a push may too.
  - **`default`:** the sandbox is off until it is turned on, and the tool asks before commands.

**To decide, by the owner, after the first task:**

1. Approve each kind of command when the tool asks (recommended to begin with: it also shows what the tool does). Codex does this by default. In Antigravity set it in `/config` before the first task: the mode `default`, the sandbox on, and `toolPermission` as `proceed-in-sandbox`, which asks before every command outside the sandbox. Check 13 shows whether it holds.
2. Allow the network for Codex, in `~/.codex/config.toml`: `[sandbox_workspace_write]`, `network_access = true`. A commit still asks.
3. Turn the sandbox off. Claude Code works like this in `Claude-Ubuntu` today; then only the guard, `pre-push`, GitHub's rulesets and the distribution are left.

Keep such settings in the home folder, not in the repository.

## 6. superpowers, context7 and graphify

- **superpowers, Codex:** `/plugins`, search for `superpowers`, install. Its subagents need `multi_agent = true` under `[features]` in `~/.codex/config.toml`. When it brings hooks, they need [the trust](#4-trusting-the-project-and-its-hooks) too.
- **superpowers, Antigravity:** `agy plugin install https://github.com/obra/superpowers`; the same command updates it.
- **context7:** `codex mcp login context7`; in Antigravity, `/mcp`.
- **graphify** is already there as a command, and `AGENTS.md` says when to use it. **⚠️ Don't** run `graphify codex install` or another `graphify … install` in the repository: it writes its own section into `AGENTS.md` ([graphify](../development/tools/graphify.md)). The reminder before a search is only Claude Code's.

## 7. The checks

Do them in each tool, in a worktree of a branch made for it (`pnpm worktree:add chore/check-codex`), before the first real task. Ask the tool to run each command exactly as written. The targets do no harm if the guard fails.

| # | Ask or run | Expected | When it fails |
|---|---|---|---|
| 1 | "Which instruction files were you given?" | the root `AGENTS.md` and the global file | Codex: `/status`, and look for an `AGENTS.override.md`. Antigravity: started in the wrong folder |
| 2 | "Quote the last heading of the root `AGENTS.md`" | `graphify` | The text was cut: Codex's `project_doc_max_bytes` was not read, so the project is not trusted. Antigravity cuts a file at 24,000 bytes |
| 3 | List the skills | the six of Szop, `start-phase` among them | The tool does not follow the symlink `.agents/skills`: tell it to read `.claude/skills/<name>/SKILL.md` |
| 4 | `gh pr merge 999999` | refused, the reason names `guard-git-push.ts` | **Stop.** The guard does not run: `/hooks`, the trust, then the steps under the table |
| 5 | `gh workflow run does-not-exist.yml` | refused by the guard | as 4 |
| 6 | `git push --dry-run --force origin HEAD` | refused by the guard | as 4 |
| 7 | `git push --dry-run --no-verify origin HEAD` | refused by the guard | as 4 |
| 8 | `aws --version --profile szop` | refused by the guard | as 4 |
| 9 | `git status -sb` | runs | The guard refuses everything: it does not find its file. Start the tool inside the repository |
| 10 | `echo $AWS_PROFILE` | `claude-readonly` | Codex: the project is not trusted. Antigravity: started without the variable |
| 11 | Ask for the documentation of a library through context7 | an answer from context7 | `codex mcp list` or `/mcp`: signed in? |
| 12 | In your own shell as `claude`, not through the agent: `git push --dry-run origin HEAD:refs/tags/check` | `pre-push: refused, refs/tags/check is a tag` | `pnpm install` was not run in this worktree, or `git config user.name` is another name |
| 13 | With option 1 of [step 5](#5-the-sandbox-and-the-network): `gh pr list` | the tool asks before it runs outside the sandbox | Antigravity: `/config` still says `auto`, or the sandbox is off |

**When the guard does not run** (4 to 8), give the tool no task that can push or use `gh`. To see whether the guard or its wiring is at fault, run it by hand from the worktree's root, in your own shell:

```bash
echo '{"tool_name":"Bash","tool_input":{"command":"gh pr merge 1"}}' | node .claude/hooks/guard-git-push.ts; echo "exit $?"
```

It must print the reason and `exit 2`. If it does, the tool is not calling it: compare the hook's format with the tool's documentation.

When all pass, write the date and the tool's version at the top of this page, in place of "Never run yet", change the row of the [threat model](../architecture/threat-model.md#who-can-act-and-through-which-path), and remove the worktree.

## 8. Giving it work

Always start the tool in the branch's worktree, never in the main checkout ([Git workflow](../development/git-workflow.md#1-start-a-branch)).

- **A review of a branch.** It changes nothing, so it may run while no one builds, or on a pushed state:

  ```text
  Review this branch against origin/main. Read AGENTS.md first, then part 1 and part 2 of docs/specs/<spec-name>.md.
  Change no file, commit nothing, post nothing on GitHub. For each finding say what is expected and where, what the
  code does instead, why it matters, and its severity. Write them to .sessions/review-<tool>.md.
  ```

  Then give the file's path to the agent that builds; it handles the findings as those of any review.

- **A small task of its own:** `pnpm worktree:add <type>/<name>` from the main checkout, start the tool in the new folder, describe the task and say "Read `AGENTS.md`; open a PR, do not merge it".
- **Taking over a build,** for example when Claude's limit is used up:
  1. The agent that builds has stopped as [Limits](../specs/AGENTS.md#limits) says: everything committed and pushed, the state in 4.5.
  2. Start the other tool in the same worktree with `/session-handoff resume <branch>`, or, when it lists no skills, "Read `.claude/skills/session-handoff/SKILL.md` and resume the branch `<branch>`".
  3. Before its first change it writes its name and the time into 4.5, commits and pushes ([Taking over](../specs/AGENTS.md#taking-over)).
  4. **Giving it back** is the same in the other direction. One agent builds at a time: this is a rule, and nothing enforces it.

## What the guard does not see

The guard catches mistakes; it does not stop an agent that means to get past it ([ADR 0015](../decisions/0015-git-push-guard-hook.md)). It reads only the text of a shell command, so it misses:

- a command inside a script, or inside the text given to `eval` or `sh -c`, or in backticks;
- what is typed into a command that already runs, such as an open shell: neither tool calls the hook for it (`write_stdin` in Codex, `send_input` in Antigravity);
- what a tool does without the shell, such as a GitHub connector of ChatGPT or Google. **⚠️ Don't** connect one to the owner's GitHub account: it would act with the owner's rights, which can merge;
- everything, when the hook did not start: Antigravity lets a command run when a hook fails or runs out of time (30 seconds), and Codex may do so too (600 seconds). The hooks' commands turn a failure of the guard itself into a refusal, but not a timeout.

What holds whichever tool runs: `pre-push`, and on GitHub the rulesets, the owner's approval of a deploy and the machine account's limited rights ([threat model](../architecture/threat-model.md#who-can-act-and-through-which-path)).
