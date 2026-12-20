---
name: start-phase
description: Starts a phase, a bundle of phases, open points and bugs, or a change outside the roadmap - the bundle agreed, the brainstorm, mockups, the spec written and reviewed, part 1 approved by the owner - and then hands over to the build. Run by the owner, or offered by Claude when the owner asks to start the next piece of work (ADR 0087).
---

# Start a phase

After [ADR 0087](../../../docs/decisions/0087-autonomous-phases.md). The owner is present for this skill and away for the build that follows, so everything the build will need is settled here. The spec's shape and the build's rules are in [`docs/specs/CLAUDE.md`](../../../docs/specs/CLAUDE.md); the tracking steps in `/phase-tracking`. This skill replaces `superpowers:brainstorming` and `superpowers:writing-plans`: never start them, even when the session-start hook points to them.

**Talking with the owner, at every step:**

- **Numbered hierarchically** (1., 1.1, 1.2), so the owner can refer to any point; bullets only where nothing needs a reference.
- **Several questions in a round,** each with Claude's recommendation and a one-sentence reason, after the open questions of step 4.
- **Critique first:** before accepting a proposal of the owner's, give the strongest counter-argument. No praise, no echo of the owner's framing.
- **Decisions written down at once:** each one the owner takes is appended to `.sessions/brainstorm/<date>-<topic>/<topic>-decisions.md`, numbered, marked `(owner)` or with what Claude proposed and the owner approved.

## Steps

1. **Tracking.** `/phase-tracking`, "When a phase's brainstorm starts": the triage of ❔ New items, bugs included, with the owner.
2. **Limits.** Read the last row of `~/.claude/usage-log.csv`: the weekly note for part 1 ("🟢 on track" or "at this pace it runs out on <day>").
3. **The bundle.** Propose which roadmap phases, open points and bugs go together, with the reason, and about how big it is (tasks, 5-hour windows). The size is set each time; past what one spec can hold, recommend a split. The owner approves or changes it.
4. **Open questions about the intent,** without options: what the work is for, who it serves, what "done" looks like to the owner. Only when the why is known, go on.
5. **Rounds of questions** about the design, with recommendations, until nothing the build would stop at is open. Check each question against [Stops](../../../docs/specs/CLAUDE.md#stops): what Claude may decide alone during the build is not asked now.
6. **The acceptance criteria review:** `/phase-tracking`, "During the brainstorm".
7. **Mockups** for every UI element the work adds or changes ([ADR 0068](../../../docs/decisions/0068-mockups-before-ui.md)). Ask before each one ([ADR 0069](../../../docs/decisions/0069-ask-before-a-mockup.md)); a declined one is agreed in text with the owner's explicit consent, noted in part 1. Write it as an HTML file in `docs/specs/<spec-name>/mockups/`, publish it from the file as a private artifact titled `Szop - <spec-name> - <element>`, give the owner its address and ask them to move it to the library folder `projects/szop/<spec-name>/`. The owner looks and comments there; read the comments with the artifact tools. Static, one picture per state, the dynamic changes described.
8. **Lenses,** alone, before writing: does it need building at all, or does a library cover it; cost (AWS and tokens); data migration; future debt. One sentence in part 1 for each lens where something came out.
9. **The branch and the spec.** A branch from an up-to-date `main` (`git status -sb` first: another session may own the checkout), named `type/ph-NN-short-description` for a phase, `type/short-description` otherwise. Write the spec as `docs/specs/CLAUDE.md` says, all four parts and the log file (in the spec's folder) with its three headings, with the method and model of each task, the review level and the mutation run proposed in 1.7. Then `/phase-tracking`, "In the phase branch's first commit" and "When the spec is committed". Commit with the scope `spec` and push.
10. **Before the approval:** the plan's self-review, then the spec's review at the level proposed ([Before the approval](../../../docs/specs/CLAUDE.md#before-the-approval)). Correct the spec alone; what changes part 1 goes into the approval message.
11. **The approval.** One message: the spec's path (the owner opens it as a file; never paste part 1 into the chat), the sections worth a look (refinements, how it is built, risks), what the review changed in part 1, and the question whether part 1 is approved. Corrections are applied, appended to the decisions file, committed and pushed, and asked again in one short message.
12. **Approved.** Write the approval and its date into part 3's opening line, commit and push. Then start the build at once, without asking again, unless the owner says otherwise, and only on a small context: when the session holds 60k tokens or more, Claude reminds the owner to run `/session-handoff` and start the build in a fresh session (`/session-handoff resume <branch>`), and does not begin the build here. Below 60k it goes on in the same session.

A handoff approves nothing. A part 1 waiting for the owner stays waiting in the next session.
