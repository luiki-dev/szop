---
name: start-phase
description: Starts a phase, a bundle of phases, open points and bugs, or a change outside the roadmap - the bundle agreed, the brainstorm, mockups, the spec written and reviewed, part 1 approved by the owner - and then hands over to the build. Run by the owner, or offered by the agent when the owner asks to start the next piece of work (ADR 0087).
---

# Start a phase

After [ADR 0087](../../../docs/decisions/0087-autonomous-phases.md). The owner is present for this skill and away for the build that follows, so everything the build will need is settled here. The spec's shape and the build's rules are in [`docs/specs/AGENTS.md`](../../../docs/specs/AGENTS.md); the tracking steps in `/phase-tracking`. This skill replaces `superpowers:brainstorming` and `superpowers:writing-plans`: never start them, even when the session-start hook points to them.

**Talking with the owner, at every step:**

- **Numbered hierarchically** (1., 1.1, 1.2), so the owner can refer to any point; bullets only where nothing needs a reference.
- **Several questions in a round,** each with the agent's recommendation and a one-sentence reason, after the open questions of step 4.
- **Critique first:** before accepting a proposal of the owner's, give the strongest counter-argument. No praise, no echo of the owner's framing.
- **Decisions written down at once:** each one the owner takes is appended to `.sessions/brainstorm/<date>-<topic>/<topic>-decisions.md`, numbered, marked `(owner)` or with what the agent proposed and the owner approved.

## Steps

1. **Tracking.** `/phase-tracking`, "When a phase's brainstorm starts": the triage of ❔ New items, bugs included, with the owner. Then list the worktrees whose branch is already in `origin/main` (`git fetch`, `git worktree list`, `git branch --merged origin/main`), and remove them with `pnpm worktree:remove ../szop-<name>` after the owner's yes. A new branch without commits is in that list too: leave it when its session is still at work.
2. **Limits.** The weekly note for part 1 ("🟢 on track" or "at this pace it runs out on <day>"), from what the tool shows ([Limits](../../../docs/specs/AGENTS.md#limits)).
3. **The bundle.** Propose which roadmap phases, open points and bugs go together, with the reason, and about how big it is (tasks, 5-hour windows). The size is set each time; past what one spec can hold, recommend a split. The owner approves or changes it. Then make the branch's worktree from the main checkout, `pnpm worktree:add <branch>`, the branch named `type/ph-NN-short-description` for a phase, `type/short-description` otherwise, and move the session into it (Claude Code: [Sessions and context](../../rules/claude-code.md#sessions-and-context)); everything from here on happens there.
4. **Open questions about the intent,** without options: what the work is for, who it serves, what "done" looks like to the owner. Only when the why is known, go on.
5. **Rounds of questions** about the design, with recommendations, until nothing the build would stop at is open. Check each question against [Stops](../../../docs/specs/AGENTS.md#stops): what the agent may decide alone during the build is not asked now.
6. **The acceptance criteria review:** `/phase-tracking`, "During the brainstorm".
7. **Mockups** for every UI element the work adds or changes ([ADR 0068](../../../docs/decisions/0068-mockups-before-ui.md)). Ask before each one ([ADR 0069](../../../docs/decisions/0069-ask-before-a-mockup.md)); a declined one is agreed in text with the owner's explicit consent, noted in part 1. Write it as an HTML file in `docs/specs/<spec-name>/mockups/`, and show it to the owner: published as a private page when the tool can do it (Claude Code: [Tools](../../rules/claude-code.md#tools)), otherwise by the file's path. The owner looks and comments. Static, one picture per state, the dynamic changes described.
8. **Lenses,** alone, before writing: does it need building at all, or does a library cover it; cost (AWS and tokens); data migration; future debt. One sentence in part 1 for each lens where something came out.
9. **The spec,** in the branch's worktree (`git status -sb` first). Write it as `docs/specs/AGENTS.md` says, all four parts and the log file (in the spec's folder) with its three headings, with the method and model of each task, the review level and the mutation run proposed in 1.7. Then `/phase-tracking`, "In the phase branch's first commit" and "When the spec is committed". Commit with the scope `spec` and push.
10. **Before the approval:** the plan's self-review, then the spec's review at the level proposed ([Before the approval](../../../docs/specs/AGENTS.md#before-the-approval)). Correct the spec alone; what changes part 1 goes into the approval message.
11. **The approval.** One message: the spec's path (the owner opens it as a file; never paste part 1 into the chat), the sections worth a look (refinements, how it is built, risks), what the review changed in part 1, and the question whether part 1 is approved. Corrections are applied, appended to the decisions file, committed and pushed, and asked again in one short message.
12. **Approved.** Write the approval and its date into part 3's opening line, commit and push. Then start the build at once, without asking again, unless the owner says otherwise, and only in a session that was started in the branch's worktree and holds a small context. When it was started in the main checkout, or already holds much (Claude Code: 60k tokens or more), the agent reminds the owner to run `/session-handoff` and start the build in a fresh session in the worktree's folder (`/session-handoff resume <branch>`), and does not begin the build here.

A handoff approves nothing. A part 1 waiting for the owner stays waiting in the next session.
