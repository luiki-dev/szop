## What and why

<!-- What this PR delivers, as bullets, and a link to the phase ADR, or to the ADR this PR adds. Don't explain decisions again: the ADR holds them. The title follows Conventional Commits: it becomes the merge commit's message and the PR's line in the release notes. Label the PR skip-changelog if readers of the release notes do not need it (Claude Code's settings, process docs). -->

## Links

Acceptance criteria:

| ID | Criterion | Status |
|---|---|---|
| | | |

Closes:

<!-- Acceptance criteria: one row per criterion the PR delivers or starts, with the columns of the requirement files: the ID linked to its requirement, the criterion's text, and `✅ Delivered` or `🚧 Started`; "none" in place of the table when there are none. Closes: one `Closes #N` per line. -->

## Definition of done

<!-- Each item: docs/development/definition-of-done.md. An item that does not apply replaces its box with ➖ N/A, as in "- ➖ N/A Mutants". Under Checks, add "Checked by hand:" with the linked IDs of the criteria checked locally or on the demo, from the spec, and "Deferred:" with the link to the deferred-checks issue when the PR deferred a check. -->

- [ ] Tests
- [ ] Mutants
- [ ] CI green
- [ ] Checks
- [ ] infra/base applied
- [ ] Living docs
- [ ] Guides
- [ ] ADRs
- [ ] Open points
- [ ] Conventional Commits
- [ ] Screenshots

## Questions from mutants

<!-- Each surviving mutant no source decides, as docs/development/testing.md#mutation-testing says: the line, the two behaviors, Claude's proposal and the test that follows it; "none" when there are none. A PR whose Mutants item is ➖ N/A leaves this section out. -->

## Token usage

<!-- For phase PRs: the output of `scripts/token-usage.py --branch <the phase branch>`. A PR outside a phase leaves this section out. -->
