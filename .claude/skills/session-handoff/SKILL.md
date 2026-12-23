---
name: session-handoff
description: Session Handoff: hands a stage over to a new session. The owner runs `/session-handoff` to end a stage (writing), and starts the next session with `/session-handoff resume <branch>` as its first message (resuming). The agent may suggest it when the context grows large (Claude Code: near 150k) and the owner is in the conversation, but never starts it (ADR 0059, decision 2; ADR 0087).
---

# Session Handoff

Two modes, after [ADR 0059](../../../docs/decisions/0059-session-skills.md), decisions 2 to 5, renamed by [ADR 0067](../../../docs/decisions/0067-session-handoff-and-pr-criteria-table.md), decision 1, and changed by [ADR 0087](../../../docs/decisions/0087-autonomous-phases.md): no arguments writes a handoff; `resume <branch>` picks one up. It works at any moment of the work. Before a spec exists (in the brainstorm), the handoff file holds the whole state. Once it exists, the spec's part 4 holds the state of the build and the file holds only what the spec does not: the next step, what was decided in the conversation and not yet written in, what waits on the owner.

**A handoff approves nothing.** Writing or resuming one is not the owner's approval of a spec, a plan, a task or anything else; it only moves the session. Whatever is still waiting for the owner goes under **Waiting on the owner** and stays waiting in the next session. Never ask the owner to run `/session-handoff` as a way of approving something.

## Writing

1. **Put the work away.** If an edit is half done, finish the step or commit it as work in progress on the branch; never leave anything uncommitted. During a build, bring the spec's part 4 (decisions, deviations, findings, the state) and the tasks' **Record** lines up to date in that commit. Push the branch.
2. **Write `.sessions/session-handoff/<branch>.md`** at the repository's root (ignored by git), the branch name with `/` replaced by `-` (`feat/ph-16a-guests-first-list` → `feat-ph-16a-guests-first-list.md`), overwriting an earlier one. The file never names a head that is not pushed. Use this template:

   ```markdown
   # Session handoff: <branch>

   ## Stage and next step

   - Stage: <such as "Brainstorm of PH-16a" or "Build of PH-16a">
   - Next step: <such as "Task 6, not started">

   ## Branch and head

   <branch>; <hash> <subject>; pushed.

   ## Read first

   1. <path> (the spec, once it exists; its Records and 4.5 hold the state of the build; not its `.log.md` file)
   2. <path> (the brainstorm's decisions file, during the brainstorm)
   3. <path> (the ledger, if a subagent-driven build is running and the file exists; the spec is enough without it)

   ## Decided in the conversation

   <what the owner decided that no committed document holds yet, one line each; empty is fine>

   ## Waiting on the owner

   <owner steps, reviews or answers the next session must not start without>

   ## Rules for this stage

   <only what goes beyond `docs/specs/AGENTS.md`, such as a stop the owner named>
   ```

3. **Give the prompt** in a code block of two lines:

   ````text
   /session-handoff resume <branch>
   <stage>; next: <next step>
   ````

   **In the cloud:** when the owner says the next session runs in the cloud, or this one does (Claude Code: `CLAUDE_CODE_REMOTE` is set), a local file does not survive. Then do not write the file: the prompt carries the file's whole content after the first line, plus, before a spec exists, what the brainstorm's decisions file holds that the next session needs.
4. **Say where the file is** (its full path), that the session can be closed, and the folder to start the next one in: the branch's worktree.

## Resuming

The first message of a new session is `/session-handoff resume <branch>`, with the stage and next step on the second line. The branch is given with `/`; find the file under the name with `/` replaced by `-`.

1. **`git status -sb`:** the checkout is clean and on the named branch. If not, stop and tell the owner; when `git worktree list` shows the branch in another folder, name that folder as the one to start the session in. Never switch branches in a checkout that holds someone else's changes.
2. **Read `.sessions/session-handoff/<branch>.md`**, or the content in the prompt. If neither is there, work from the prompt's second line and the stage's documents. Compare the file's head commit with `git log -1`: on a mismatch, stop, say what the file says and what git says, and wait for the owner to say which to trust.
3. **Read the documents** under **Read first**, in order.
4. **Taking over a build from another agent:** write your name and the time into the spec's 4.5, commit and push that before the first change ([Taking over](../../../docs/specs/AGENTS.md#taking-over)). When 4.5 says that another agent took over from you, stop and tell the owner.
5. **Confirm in two or three lines:** the stage, what is done, the next step, and what waits on the owner. Then wait for the owner's go, unless **Rules for this stage** say to go on. During a build, go on from part 3's next task without waiting: the owner's approval of part 1 covers the build.

**After a limit stop:** the one-shot task Claude Code sets at the stop ([Limits](../../rules/claude-code.md#limits)) resumes from the spec's part 4 in the same session, without this skill. When that session did not survive, the owner runs `/session-handoff resume <branch>` and the spec's part 4 gives the state.
