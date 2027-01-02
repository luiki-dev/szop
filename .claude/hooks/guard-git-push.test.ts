// What is tested: the hook guard-git-push.ts: mostly its check alone, and the
// whole script as a process.
// Run with: pnpm test
//
// Cases:
// - allows: plain pushes (upstream, dry run, push options), other git, gh and
//   aws commands, and commands that only look like a refused one
// - blocks: force, mirror, delete, prune and tags, also when quoted, behind a
//   wrapper, a subshell or a keyword, in `env -S` and behind an alias set with
//   `git -c`; the owner's `gh` commands and `gh api` paths; the administrator's
//   AWS profile; a push that skips the pre-push hook, and a changed
//   core.hooksPath; any of them after a comment or a heredoc, next to a
//   redirection, or in $(...) inside double quotes
// - hook exits 2 with the reason on stderr for a blocked push
// - hook exits 0 with no output for an allowed command
// - hook answers Antigravity with a deny decision
// - hook answers Antigravity with {} for an allowed command
// - hook exits 2 for input it cannot read: not JSON, or no command string

import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { findViolation } from "./guard-git-push.ts";

const allowed: string[] = [
  "git push",
  "git push -u origin feat/shopping-lists",
  "git push --set-upstream origin docs/adr-0015",
  "git push origin HEAD",
  "git push origin feat/a:feat/a",
  "git push -n -h",
  "git push -o ci.skip origin feat/x",
  "git push --no-force-with-lease origin feat/x",
  "git status && git log -1",
  "git pull --prune",
  "git fetch -f",
  'echo "git push -f"',
  "ls -d dir",
  'echo "\\\\+x"',
  "time git status",
  "env FOO=1 git log",
  "git -c alias.st=status st",
  "(cd x && git push -u origin feat/x)",
  "echo a \\\n  b\ngit status",
  "env -u X git status",
  "gh pr view 1 --json mergedAt",
  "gh pr view 1 --json mergeStateStatus,reviewDecision",
  "gh pr list --state merged",
  'gh pr create --title "x" --body "Ready to merge after the review"',
  "gh pr list",
  "gh workflow list",
  "gh run view 1",
  "gh api repos/luiki-dev/szop/issues",
  "aws s3 ls --profile claude-readonly",
  'git commit -m "gh pr merge"',
  "git push -u origin feat/x",
  "git commit --no-verify -m x",
  "git -c core.hooksPath=/dev/null commit -m x",
  "HUSKY=0 git commit -m x",
  "export HUSKY=0 && git commit -m x",
  "timeout 60 git status",
  "nice -n 5 git log",
  "git status # then git push -f; gh pr merge 1",
  "echo a#b; git push",
  "git push 2>&1 | tail -2",
  "git push --progress --verbose --dry-run",
  "git commit -F - <<'EOF'\nfix: it's done\nEOF\ngit push",
  "constructor -x",
  "git config core.hooksPath",
  "git config --get core.hooksPath",
  "git config get core.hooksPath",
  "git config user.name x",
  'echo "$(git status) and $((1 + (2)))"; git push',
  'echo "\\$(git push -f)"',
  'git commit -m "$(cat <<\'EOF\'\nfix: say "it\'s done"\n\nThe guard refuses git push --force (and gh pr merge).\nEOF\n)" && git push',
];

const blocked: [command: string, reason: string][] = [
  ["git push -f", "force"],
  ["git push --force origin feat/x", "force"],
  ["git push --force-with-lease origin feat/x", "force"],
  ["git push -uf origin feat/x", "force"],
  ["git push origin +feat/x", "force"],
  ['git push origin "+HEAD:feat/x"', "force"],
  ["git push --mirror origin", "mirror"],
  ["git push -d origin feat/x", "delete"],
  ["git push -ud origin feat/x", "delete"],
  ["git push --delete origin feat/x", "delete"],
  ["git push origin :feat/x", "delete"],
  ["git push --prune origin", "prune"],
  ["git push --tags", "tags"],
  ["git push --follow-tags origin feat/x", "tags"],
  ["git -C . push -f", "force"],
  ["git -c push.default=current push --force", "force"],
  ["GIT_TRACE=1 git push -f", "force"],
  ["git status && git push -f", "force"],
  ["git add . ; git push origin :feat/x", "delete"],
  ["true || git push --tags", "tags"],
  ["git push -- origin :feat/x", "delete"],
  ["git push origin \\+main", "force"],
  ["git push \\-f", "force"],
  ["git push $'-f'", "force"],
  ["env git push -f", "force"],
  ["env -i FOO=1 git push -f", "force"],
  ["env -u NAME git push -f", "force"],
  ["command git push -f", "force"],
  ["time git push -f", "force"],
  ["nohup git push -f", "force"],
  ["xargs git push -f", "force"],
  ["xargs -n1 git push -f", "force"],
  ["xargs -I {} git push -f", "force"],
  ["(git push -f)", "force"],
  ["{ git push -f; }", "force"],
  ["if true; then git push -f; fi", "force"],
  ["while x; do git push -f; done", "force"],
  ["! git push -f", "force"],
  ["git \\\n push -f", "force"],
  ["env FOO=1 \\\n git push -f", "force"],
  ["env -S 'git push -f'", "env -S"],
  ["env --split-string='git push -f'", "env -S"],
  ["env --chdir d git push -f", "force"],
  ["xargs -a f git push -f", "force"],
  ["git -c alias.p=push p -f", "alias"],
  ["git -c 'alias.p=!git push -f' p", "alias"],
  // gh commands that are the owner's, with flags between the words
  ["gh pr merge 1", "gh pr merge"],
  ["gh pr -R luiki-dev/szop merge 1", "gh pr merge"],
  ["gh --repo luiki-dev/szop pr review 1 --approve", "gh pr review"],
  ["gh workflow --repo=o/r run aws-demo-up.yml", "gh workflow run"],
  ["gh run --hostname github.com rerun 1", "gh run rerun"],
  ["/usr/bin/gh pr merge 1", "gh pr merge"],
  ["env gh pr merge 1", "gh pr merge"],
  ["command gh workflow run x", "gh workflow run"],
  ["timeout 60 gh run rerun 1", "gh run rerun"],
  ["nice -n 5 gh pr review 1", "gh pr review"],
  ["gh api -X POST repos/o/r/actions/runs/1/pending_deployments", "gh api"],
  ["gh api --method POST repos/o/r/dispatches", "gh api"],
  ["gh api -X POST repos/o/r/actions/runs/1/rerun", "gh api"],
  ["gh api repos/o/r/rulesets", "gh api"],
  ["gh api repos/o/r/environments/demo", "gh api"],
  ["gh --hostname github.com api -X PUT repos/o/r/pulls/1/merge", "gh api"],
  ["gh api repos/o/r/pulls/1/reviews", "gh api"],
  ["gh api -f query=x graphql", "gh api"],
  ["gh api /graphql", "gh api"],
  // the administrator's AWS profile, anywhere in the text
  ["aws s3 ls --profile szop", "profile"],
  ["aws s3 ls --profile=szop-admin", "profile"],
  ['aws --profile "szop" s3 ls', "profile"],
  ["AWS_PROFILE='szop' terraform plan", "profile"],
  ["export AWS_PROFILE=szop", "profile"],
  ["env timeout 60 aws s3 ls --profile szop", "profile"],
  // skipping the pre-push hook
  ["git push --no-verify", "pre-push"],
  ["git push --no-verif origin feat/x", "pre-push"],
  ["git -C . push --no-verify", "pre-push"],
  ["git -c core.hooksPath=/dev/null push", "pre-push"],
  ["git -c core.hookspath=x -C . push", "pre-push"],
  ["git --config-env=core.hooksPath=X push", "pre-push"],
  ["git --config-env core.HOOKSPATH=X push", "pre-push"],
  ["HUSKY=0 git push", "pre-push"],
  ["env HUSKY=0 git push", "pre-push"],
  ['export HUSKY="0"; git status && git push', "pre-push"],
  ["command git push --no-verify", "pre-push"],
  ["timeout 60 git push --no-verify", "pre-push"],
  ["nice -n 5 env HUSKY=0 git push", "pre-push"],
  // the new wrappers
  ["timeout 60 git push --force", "force"],
  ["timeout -k 5 --signal KILL 60 git push -f", "force"],
  ["timeout --kill-after=5 60 git push -f", "force"],
  ["nice -n 5 git push --force", "force"],
  ["nice --adjustment 5 git push -f", "force"],
  ["stdbuf -o L -eL git push -f", "force"],
  ["builtin command git push -f", "force"],
  ["env git push --force", "force"],
  ["command git push --force", "force"],
  // the shortened forms git takes
  ["git push --no-veri origin feat/x", "pre-push"],
  ["git push --del origin feat/x", "delete"],
  ["git push --mir origin", "mirror"],
  ["git push --pru origin", "prune"],
  ["git push --tag", "tags"],
  ["git push --follow origin feat/x", "tags"],
  // after an apostrophe in a comment or a heredoc, and inside a heredoc
  ["ls # it's\ngh pr merge 1", "gh pr merge"],
  ["cat <<EOF\ndon't\nEOF\ngh pr merge 1", "gh pr merge"],
  ["cat <<-'E F' > out\ndon't\n\tE F\ngit push -f", "force"],
  ["cat <<A <<B\ndon't\nA\nwon't\nB\ngit push -f", "force"],
  ["bash <<EOF\ngit push '-f'\nEOF", "force"],
  // next to a redirection
  ["gh run rerun>log", "gh run rerun"],
  ["git push --no-verify>log", "pre-push"],
  [">/dev/null gh pr merge 1", "gh pr merge"],
  ["2>&1 git push -f", "force"],
  ["git push 2>/dev/null -f", "force"],
  ["cat <<< x; git push -f", "force"],
  ["diff <(git push -f) x", "force"],
  // in $(...) inside double quotes, and after it
  ['out="$(git push --force 2>&1)"; echo $out', "force"],
  ['echo "$(gh pr merge 1)"', "gh pr merge"],
  ['echo "a $(echo "$(git push -f)") b"', "force"],
  ['echo "$( (true); git push -f)"', "force"],
  ['echo "$(echo ")")"; git push -f', "force"],
  [
    'git commit -m "$(cat <<\'EOF\'\nfix: say "it\'s done"\nEOF\n)" && gh pr merge 1',
    "gh pr merge",
  ],
  // turning the git hooks off for good
  ["git config core.hooksPath /dev/null && git push", "hooks"],
  ["git config --local core.hookspath x", "hooks"],
  ["git config set core.hooksPath x", "hooks"],
  ["git config --unset core.hooksPath", "hooks"],
  ["git -C . config unset core.hooksPath", "hooks"],
  // names that every JavaScript object has
  ["constructor -x; gh pr merge 1", "gh pr merge"],
  ["/usr/bin/env -S 'git push -f'", "env -S"],
];

test.each(allowed)("allows: %s", (command) => {
  expect(findViolation(command)).toBeNull();
});

test.each(blocked)("blocks: %s", (command, reason) => {
  expect(findViolation(command)).toMatch(reason);
});

const script = fileURLToPath(new URL("./guard-git-push.ts", import.meta.url));
const runScript = (input: string) =>
  spawnSync("node", [script], { input, encoding: "utf8" });
const claude = (command: string) =>
  runScript(JSON.stringify({ tool_name: "Bash", tool_input: { command } }));
const antigravity = (CommandLine: string) =>
  runScript(
    JSON.stringify({
      toolCall: { name: "run_command", args: { CommandLine } },
    }),
  );

test("hook exits 2 with the reason on stderr for a blocked push", () => {
  const result = claude("git push -uf origin feat/x");
  expect(result.status).toBe(2);
  expect(result.stderr).toMatch(/force/);
  expect(result.stdout).toBe("");
});

test("hook exits 0 with no output for an allowed command", () => {
  const result = claude("git push -u origin feat/x");
  expect(result.status).toBe(0);
  expect(result.stdout).toBe("");
  expect(result.stderr).toBe("");
});

test("hook answers Antigravity with a deny decision", () => {
  const result = antigravity("git push -uf origin feat/x");
  expect(result.status).toBe(0);
  expect(JSON.parse(result.stdout)).toEqual({
    decision: "deny",
    reason: expect.stringMatching(/force/) as string,
  });
});

test("hook answers Antigravity with {} for an allowed command", () => {
  const result = antigravity("git push -u origin feat/x");
  expect(result.status).toBe(0);
  expect(JSON.parse(result.stdout)).toEqual({});
});

test.each([
  "not json",
  "",
  "null",
  "{}",
  '{"tool_input":{}}',
  '{"tool_input":{"command":1}}',
  '{"toolCall":{"args":{}}}',
])("hook exits 2 for input it cannot read: %s", (input) => {
  const result = runScript(input);
  expect(result.status).toBe(2);
  expect(result.stderr).toMatch(/input/);
});
