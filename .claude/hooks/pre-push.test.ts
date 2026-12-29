// What is tested: the git hook .husky/pre-push, run by real pushes from a clone
// to a temporary bare repository. Git runs without the machine's configuration.
// Run with: pnpm test
//
// Cases:
// - lets the agent push a new branch and a fast-forward
// - refuses the agent's force push after an amended commit
// - refuses the agent's deletion of a branch
// - refuses the agent's push of a tag
// - refuses two refs of which the second is a deletion
// - refuses a force push over a commit the clone does not know
// - lets another user force-push

import { spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, expect, test } from "vitest";

const hook = fileURLToPath(new URL("../../.husky/pre-push", import.meta.url));
const env = {
  ...Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")),
  ),
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_NOSYSTEM: "1",
};

let root: string;
let remote: string;
let clone: string;

const run = (cwd: string, ...args: string[]) =>
  spawnSync("git", args, { cwd, env, encoding: "utf8" });

// Runs git and fails the test when it fails.
function git(cwd: string, ...args: string[]): string {
  const result = run(cwd, ...args);
  if (result.status !== 0) throw new Error(result.stderr);
  return result.stdout.trim();
}

const commit = (cwd: string, message: string, ...args: string[]) =>
  git(cwd, "commit", "-q", "--allow-empty", "-m", message, ...args);

function cloneAs(name: string): string {
  const dir = join(root, name);
  git(root, "clone", "-q", remote, dir);
  git(dir, "config", "user.name", name);
  git(dir, "config", "user.email", "test@example.com");
  return dir;
}

const heads = () => git(remote, "for-each-ref");

// The push must be refused by the hook, not by git, and change nothing.
function expectRefused(...args: string[]) {
  const before = heads();
  const result = run(clone, "push", ...args);
  expect(result.status).not.toBe(0);
  expect(result.stderr).toMatch(/pre-push: refused/);
  expect(heads()).toBe(before);
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "pre-push-"));
  remote = join(root, "remote.git");
  git(root, "init", "-q", "--bare", "-b", "main", remote);
  clone = cloneAs("luiki-dev-claude");
  // .husky itself holds hooks that run pnpm and graphify: only this one here.
  const hooks = mkdtempSync(join(root, "hooks-"));
  copyFileSync(hook, join(hooks, "pre-push"));
  chmodSync(join(hooks, "pre-push"), 0o755);
  git(clone, "config", "core.hooksPath", hooks);
  commit(clone, "one");
  git(clone, "push", "-q", "origin", "HEAD:main", "HEAD:feat/x");
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

test("lets the agent push a new branch and a fast-forward", () => {
  git(clone, "push", "-q", "origin", "HEAD:feat/new");
  commit(clone, "two");
  git(clone, "push", "-q", "origin", "HEAD:feat/x");
  expect(git(remote, "rev-parse", "feat/x")).toBe(
    git(clone, "rev-parse", "HEAD"),
  );
});

test("refuses the agent's force push after an amended commit", () => {
  commit(clone, "amended", "--amend");
  expectRefused("--force", "origin", "HEAD:feat/x");
});

test("refuses the agent's deletion of a branch", () => {
  expectRefused("origin", ":feat/x");
});

test("refuses the agent's push of a tag", () => {
  git(clone, "tag", "v1");
  expectRefused("origin", "v1");
});

test("refuses two refs of which the second is a deletion", () => {
  commit(clone, "two");
  expectRefused("origin", "HEAD:main", ":feat/x");
});

test("refuses a force push over a commit the clone does not know", () => {
  const other = cloneAs("someone-else");
  git(other, "switch", "-q", "feat/x");
  commit(other, "theirs");
  git(other, "push", "-q", "origin", "feat/x");
  commit(clone, "mine");
  expectRefused("--force", "origin", "HEAD:feat/x");
});

test("lets another user force-push", () => {
  git(clone, "config", "user.name", "someone-else");
  commit(clone, "amended", "--amend");
  git(clone, "push", "-q", "--force", "origin", "HEAD:feat/x");
  expect(git(remote, "rev-parse", "feat/x")).toBe(
    git(clone, "rev-parse", "HEAD"),
  );
});
