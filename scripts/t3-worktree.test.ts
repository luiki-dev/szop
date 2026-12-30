// What is tested: t3-worktree.sh, which T3 Code runs to make and clean up the
// worktrees of a thread, in repositories made for each test, with docker and
// pnpm replaced by stubs that write down their arguments.
// Run with: pnpm test --project scripts
//
// Cases:
// - create:
//   - makes both worktrees, the settings and the database for a new branch
//   - makes only its own worktree when szop-priv was not chosen
//   - brings back what is missing after the branch was renamed
//   - takes main where the base branch does not exist
//   - makes nothing when szop-priv's hooks would not run
// - remove:
//   - drops the folder's own databases and roles, and leaves the worktrees
// - refuses a folder that T3 did not make

import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, it } from "vitest";

const script = fileURLToPath(new URL("t3-worktree.sh", import.meta.url));
const database = "szop_t3_0123456789abcdef";

let root: string;
let main: string;
let priv: string;
let folder: string;
let log: string;

function git(cwd: string, ...args: string[]): string {
  const result = spawnSync(
    "git",
    ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args],
    { cwd, encoding: "utf8" },
  );
  if (result.status !== 0) throw new Error(result.stderr);
  return result.stdout.trim();
}

// Runs the script as T3 does, with the variables it sets.
function run(command: string, env: Record<string, string> = {}) {
  writeFileSync(log, "");
  const result = spawnSync("sh", ["-c", `${script} ${command}`], {
    cwd: main,
    encoding: "utf8",
    env: {
      HOME: root,
      PATH: `${join(root, "bin")}:/usr/bin:/bin`,
      LOG: log,
      T3_PROJECT_ROOT: main,
      T3_WORKTREE_ROOT: folder,
      T3_WORKTREE_PROJECT_PATH: join(folder, "szop"),
      T3_WORKTREE_BRANCH: "one",
      T3_WORKTREE_BASE: "main",
      T3_WORKTREE_REPOSITORIES: `${main}\n${priv}`,
      ...env,
    },
  });
  return { ...result, calls: readFileSync(log, "utf8") };
}

function repository(name: string): string {
  const dir = join(root, name);
  git(root, "init", "--bare", "-b", "main", `${name}.git`);
  git(root, "clone", `${name}.git`, name);
  git(dir, "checkout", "-B", "main");
  mkdirSync(join(dir, "apps/api"), { recursive: true });
  writeFileSync(
    join(dir, "apps/api/.env.example"),
    "PORT=3000\nDATABASE_NAME=szop\n",
  );
  writeFileSync(join(dir, ".gitignore"), ".env\n");
  git(dir, "add", ".");
  git(dir, "commit", "-m", "first");
  git(dir, "push", "-u", "origin", "main");
  return dir;
}

const branchOf = (name: string): string =>
  git(join(folder, name), "branch", "--show-current");

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), "t3-worktree-")));
  log = join(root, "calls.log");
  mkdirSync(join(root, "bin"));
  writeFileSync(
    join(root, "bin/docker"),
    `#!/bin/bash
echo "docker $*" >> "$LOG"
case "$*" in
  *"SELECT datname"*) echo "$DATABASES" ;;
  *"SELECT string_agg"*) echo "$ROLES" ;;
esac
`,
  );
  writeFileSync(
    join(root, "bin/pnpm"),
    `#!/bin/bash\necho "pnpm $*" >> "$LOG"\n`,
  );
  chmodSync(join(root, "bin/docker"), 0o755);
  chmodSync(join(root, "bin/pnpm"), 0o755);

  main = repository("szop");
  priv = repository("szop-priv");
  git(priv, "config", "core.hooksPath", ".husky");
  folder = join(root, "worktrees/one-0123456789abcdef");
  mkdirSync(folder, { recursive: true });
});

describe("create", () => {
  it("makes both worktrees, the settings and the database for a new branch", () => {
    const { status, stderr, calls } = run("create");
    expect(status, stderr).toBe(0);
    expect(branchOf("szop")).toBe("one");
    expect(branchOf("szop-priv")).toBe("one");
    expect(readFileSync(join(folder, "szop/apps/api/.env"), "utf8")).toBe(
      `PORT=3000\nDATABASE_NAME=${database}\n`,
    );
    expect(calls).toContain("pnpm install");
    expect(calls).toContain(`CREATE DATABASE ${database}`);
  });

  it("makes only its own worktree when szop-priv was not chosen", () => {
    const { status, stderr } = run("create", {
      T3_WORKTREE_REPOSITORIES: main,
    });
    expect(status, stderr).toBe(0);
    expect(branchOf("szop")).toBe("one");
    expect(existsSync(join(folder, "szop-priv"))).toBe(false);
  });

  it("brings back what is missing after the branch was renamed", () => {
    expect(run("create").status).toBe(0);
    for (const name of ["szop", "szop-priv"]) {
      git(join(folder, name), "branch", "-m", "feat/ph-16a-guests");
    }
    rmSync(join(folder, "szop-priv"), { recursive: true });

    const { status, stderr } = run("create", {
      T3_WORKTREE_BRANCH: "feat/ph-16a-guests",
    });
    expect(status, stderr).toBe(0);
    expect(branchOf("szop")).toBe("feat/ph-16a-guests");
    expect(branchOf("szop-priv")).toBe("feat/ph-16a-guests");
  });

  it("takes main where the base branch does not exist", () => {
    git(main, "push", "origin", "main:base");
    const { status, stderr } = run("create", {
      T3_WORKTREE_BASE: "origin/base",
    });
    expect(status, stderr).toBe(0);
    expect(branchOf("szop-priv")).toBe("one");
  });

  it("makes nothing when szop-priv's hooks would not run", () => {
    git(priv, "config", "core.hooksPath", ".husky/_");
    const { status, stderr, calls } = run("create");
    expect(status).toBe(1);
    expect(stderr).toContain("hooks would not run");
    expect(calls).toBe("");
    expect(existsSync(join(folder, "szop"))).toBe(false);
  });
});

describe("remove", () => {
  it("drops the folder's own databases and roles, and leaves the worktrees", () => {
    expect(run("create").status).toBe(0);
    const { status, stderr, calls } = run("remove", {
      T3_WORKTREE_BRANCH: "",
      DATABASES: `${database}\n${database}_test_1`,
      ROLES: `${database}_test_app_1`,
    });
    expect(status, stderr).toBe(0);
    expect(calls).toContain(`DROP DATABASE ${database} WITH (FORCE)`);
    expect(calls).toContain(`DROP DATABASE ${database}_test_1 WITH (FORCE)`);
    expect(calls).toContain(`DROP ROLE ${database}_test_app_1`);
    expect(branchOf("szop")).toBe("one");
  });
});

it("refuses a folder that T3 did not make", () => {
  for (const command of ["create", "remove"]) {
    const { status, stderr, calls } = run(command, {
      T3_WORKTREE_ROOT: join(root, "szop-one"),
    });
    expect(status).toBe(1);
    expect(stderr).toContain("Not a folder made by T3");
    expect(calls).toBe("");
  }
});
