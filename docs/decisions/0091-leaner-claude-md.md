# ADR 0091 — A leaner CLAUDE.md with path-scoped rules

- **Status:** ✅ Accepted
- **Date:** 2026-12-17

## Context

**Problem:** the root `CLAUDE.md` had grown to 22 KB, about 8,500 tokens (an estimate, 2.6 characters per token). It loads into every session and stays in the context on every turn, also when the session needs little of it. More than a quarter was a list of documents that mostly described their contents, which the documents say themselves; other parts repeated `docs/specs/CLAUDE.md`, the skills and the guides. A long file also makes each single rule easier to miss: Claude Code's documentation advises keeping it short.

## Decisions

| # | Decision | Options considered | Outcome |
|---|---|---|---|
| 1 | What stays in the root `CLAUDE.md` | Everything (today); only prohibitions and links; what every session needs, shortened | **What every session needs:** the prohibitions, mockups before UI, the visual standard, the context thresholds, when to run `/phase-tracking`, and the writing rules that also hold in chat and on GitHub (status icons, problem or solution). A rule that another file holds is shortened to a pointer _(proposed by Claude, the owner's choice)_. |
| 2 | Rules that concern one kind of file | In the root file (today); in skills; in `.claude/rules/` with `paths` | **In `.claude/rules/`:** `docs-style.md` for `**/*.md` and `file-summaries.md` for `**/*.ts` and `**/*.tsx`. Claude Code loads them by the file's path, while a skill must be chosen by the model each time _(proposed by Claude, the owner's choice)_. |
| 3 | The list of documents | Full descriptions (today); drop it; a table of when to update each | **A table: the document and the condition for updating it.** The condition is the rule that gets missed when it is not in view; the description is not _(proposed by Claude, the owner's choice)_. |

## Consequences

- The root file is about 15 KB, a third smaller: about 2,700 tokens fewer in every session.
- **Problem:** a path-scoped rule does not load when a file is read or written through Bash, and with a new file it loads only after the first write. Checked on Claude Code 2.1.352 with the `InstructionsLoaded` hook: Read and Write load the rule, `cat` does not. So the root file keeps each rule in one sentence, names the file with the details and says to read it in those cases.
- After a compact, the root file is loaded again at once, a path-scoped rule only with the next matching file.
- A new rule goes to the root file only when every session needs it; otherwise to `.claude/rules/`, a skill or the folder's own `CLAUDE.md`.
