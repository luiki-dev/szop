// What is tested: the command guard as Codex and Antigravity start it: the
// command string of each tool's hooks.json, run by `sh` in the repository.
// Run with: pnpm test
//
// Cases:
// - Codex: exits 2 with the reason for a forced push, and 0 for `git status`
// - Antigravity: prints a refusal for a forced push, and `{}` for `git status`
// - without node on the PATH both refuse: Codex's exits 2, Antigravity's prints
//   the refusal, since that tool lets a command run when its hook fails

import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, expect, test } from "vitest";

const root = fileURLToPath(new URL("../..", import.meta.url));
const readJson = (path: string): unknown =>
  JSON.parse(readFileSync(join(root, path), "utf8"));

interface PreToolUse {
  PreToolUse: [{ hooks: [{ command: string }] }];
}
const codex = (readJson(".codex/hooks.json") as { hooks: PreToolUse }).hooks
  .PreToolUse[0].hooks[0].command;
const antigravity = (
  readJson(".agents/hooks.json") as { "command-guard": PreToolUse }
)["command-guard"].PreToolUse[0].hooks[0].command;

const codexInput = (command: string) => ({
  hook_event_name: "PreToolUse",
  tool_name: "Bash",
  tool_input: { command },
});
const antigravityInput = (command: string) => ({
  hookEventName: "PreToolUse",
  toolCall: { name: "run_command", args: { CommandLine: command } },
});

const run = (hook: string, input: unknown, path = process.env["PATH"]) =>
  spawnSync("/bin/sh", ["-c", hook], {
    cwd: root,
    input: JSON.stringify(input),
    encoding: "utf8",
    env: { ...process.env, PATH: path },
  });

// A PATH with git but without node.
let withoutNode: string;
beforeAll(() => {
  withoutNode = mkdtempSync(join(tmpdir(), "szop-agent-configs-"));
  const git = execFileSync("/bin/sh", ["-c", "command -v git"], {
    encoding: "utf8",
  }).trim();
  symlinkSync(git, join(withoutNode, "git"));
});
afterAll(() => {
  rmSync(withoutNode, { recursive: true });
});

test("Codex's hook exits 2 with the reason for a forced push", () => {
  const result = run(codex, codexInput("git push --force"));
  expect(result.status).toBe(2);
  expect(result.stderr).toMatch(/force/);
});

test("Codex's hook exits 0 for git status", () => {
  expect(run(codex, codexInput("git status")).status).toBe(0);
});

test("Antigravity's hook prints a refusal for a forced push", () => {
  const result = run(antigravity, antigravityInput("git push --force"));
  expect(result.status).toBe(0);
  expect(JSON.parse(result.stdout)).toEqual({
    decision: "deny",
    reason: expect.stringMatching(/force/) as string,
  });
});

test("Antigravity's hook prints {} for git status", () => {
  const result = run(antigravity, antigravityInput("git status"));
  expect(result.status).toBe(0);
  expect(JSON.parse(result.stdout)).toEqual({});
});

test("without node Codex's hook exits 2", () => {
  const result = run(codex, codexInput("git status"), withoutNode);
  expect(result.status).toBe(2);
});

test("without node Antigravity's hook prints a refusal", () => {
  const result = run(antigravity, antigravityInput("git status"), withoutNode);
  expect(result.status).toBe(0);
  expect(JSON.parse(result.stdout)).toMatchObject({ decision: "deny" });
});
