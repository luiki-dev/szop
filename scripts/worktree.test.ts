// What is tested: worktree.sh, which makes and removes a branch's worktree, in
// a repository made for each test, with docker and pnpm replaced by stubs that
// write down their arguments.
// Run with: pnpm test --project scripts
//
// Cases:
// - add:
//   - makes the worktree, its settings and its database for a new branch
//   - takes a branch that exists only on origin
//   - keeps the database's name within 40 characters
//   - refuses a name whose database another checkout or a suite uses
//   - says how to go on when a step fails half-way
//   - makes the worktree of szop-priv too, when szop-priv is there
//   - makes neither when szop-priv's folder exists or its hooks would not run
// - remove:
//   - refuses the main checkout, uncommitted changes and an unmerged branch
//   - refuses a worktree that T3 Code made
//   - removes a merged, clean worktree, its branch, databases and roles
//   - leaves a database that another checkout uses alone
//   - removes neither when the one of szop-priv is not clean or not merged
//   - removes both
//   - removes a worktree that has none in szop-priv

import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, it } from "vitest";

const script = fileURLToPath(new URL("worktree.sh", import.meta.url));

let root: string;
let main: string;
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

// What docker answers to a query: the databases and roles named here.
function run(args: string[], server = { databases: "", roles: "" }) {
  writeFileSync(log, "");
  const result = spawnSync("bash", [script, ...args], {
    cwd: main,
    encoding: "utf8",
    env: {
      HOME: root,
      PATH: `${join(root, "bin")}:/usr/bin:/bin`,
      LOG: log,
      DATABASES: server.databases,
      ROLES: server.roles,
    },
  });
  return { ...result, calls: readFileSync(log, "utf8") };
}

function commit(cwd: string, file: string): void {
  writeFileSync(join(cwd, file), "x");
  git(cwd, "add", ".");
  git(cwd, "commit", "-m", file);
}

// A main checkout, with origin/main pushed.
function repository(name: string): string {
  const dir = join(root, name);
  git(root, "init", "--bare", "-b", "main", `${name}.git`);
  git(root, "clone", `${name}.git`, name);
  git(dir, "checkout", "-B", "main");
  return dir;
}

function withPrivate(): string {
  const dir = repository("szop-priv");
  commit(dir, "first");
  git(dir, "push", "-u", "origin", "main");
  git(dir, "config", "core.hooksPath", ".husky");
  return dir;
}

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), "worktree-")));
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
  mkdirSync(join(main, "apps/api"), { recursive: true });
  writeFileSync(
    join(main, "apps/api/.env.example"),
    "PORT=3000\nDATABASE_NAME=szop\n",
  );
  writeFileSync(join(main, ".gitignore"), ".env\n");
  commit(main, "first");
  git(main, "push", "-u", "origin", "main");
  writeFileSync(join(main, "apps/api/.env"), "DATABASE_NAME=szop\n");
});

describe("add", () => {
  it("makes the worktree, its settings and its database for a new branch", () => {
    const { status, stderr, calls } = run(["add", "feat/ph-21-List.sharing"]);
    expect(status, stderr).toBe(0);
    const dir = join(root, "szop-ph-21-List.sharing");
    expect(git(dir, "branch", "--show-current")).toBe(
      "feat/ph-21-List.sharing",
    );
    expect(readFileSync(join(dir, "apps/api/.env"), "utf8")).toBe(
      "PORT=3000\nDATABASE_NAME=szop_ph_21__ist_sharing\n",
    );
    expect(calls).toContain("pnpm install");
    expect(calls).toContain("docker compose up -d --wait");
    expect(calls).toContain("CREATE DATABASE szop_ph_21__ist_sharing");
  });

  it("takes a branch that exists only on origin", () => {
    git(main, "checkout", "-b", "fix/there");
    commit(main, "there");
    git(main, "push", "origin", "fix/there");
    git(main, "checkout", "main");
    git(main, "branch", "-D", "fix/there");
    git(main, "update-ref", "-d", "refs/remotes/origin/fix/there");

    const { status, stderr } = run(["add", "fix/there"]);
    expect(status, stderr).toBe(0);
    expect(existsSync(join(root, "szop-there/there"))).toBe(true);
  });

  it("keeps the database's name within 40 characters", () => {
    const { status, stderr } = run(["add", `feat/${"a".repeat(50)}`]);
    expect(status, stderr).toBe(0);
    expect(
      readFileSync(
        join(root, `szop-${"a".repeat(50)}`, "apps/api/.env"),
        "utf8",
      ),
    ).toContain(`DATABASE_NAME=szop_${"a".repeat(35)}\n`);
  });

  it("refuses a name whose database another checkout or a suite uses", () => {
    expect(run(["add", "feat/one.two"]).status).toBe(0);
    for (const branch of [
      "fix/one-two",
      "feat/e2e",
      "feat/test-1",
      "feat/x-test-1",
      "feat/x-test",
    ]) {
      const { status, stderr, calls } = run(["add", branch]);
      expect(status, branch).toBe(1);
      expect(stderr).toContain("is taken");
      expect(calls).toBe("");
    }
  });

  it("says how to go on when a step fails half-way", () => {
    writeFileSync(join(root, "bin/pnpm"), "#!/bin/bash\nexit 1\n");
    const failed = run(["add", "feat/one"]);
    expect(failed.status).toBe(1);
    const dir = join(root, "szop-one");
    expect(failed.stderr).toContain(`git worktree remove ${dir}`);

    writeFileSync(join(root, "bin/pnpm"), "#!/bin/bash\n");
    git(main, "worktree", "remove", dir);
    const again = run(["add", "feat/one"]);
    expect(again.status, again.stderr).toBe(0);
    expect(again.stderr).not.toContain("git worktree remove");
  });

  it("makes the worktree of szop-priv too, when szop-priv is there", () => {
    const priv = withPrivate();
    git(priv, "checkout", "-b", "feat/one");
    commit(priv, "spec");
    git(priv, "push", "origin", "feat/one");
    git(priv, "checkout", "main");
    git(priv, "branch", "-D", "feat/one");

    const { status, stderr } = run(["add", "feat/one"]);
    expect(status, stderr).toBe(0);
    for (const dir of ["szop-one", "szop-priv-one"]) {
      expect(git(join(root, dir), "branch", "--show-current")).toBe("feat/one");
    }
    expect(existsSync(join(root, "szop-priv-one/spec"))).toBe(true);
    expect(git(main, "worktree", "list")).not.toContain("szop-priv-one");
  });

  it("makes neither when szop-priv's folder exists or its hooks would not run", () => {
    const priv = withPrivate();
    const refused = (reason: string): void => {
      const { status, stderr, calls } = run(["add", "feat/one"]);
      expect(status, reason).toBe(1);
      expect(stderr).toContain(reason);
      expect(calls).toBe("");
      expect(existsSync(join(root, "szop-one"))).toBe(false);
    };
    git(priv, "config", "core.hooksPath", ".husky/_");
    refused("hooks would not run");
    git(priv, "config", "core.hooksPath", ".husky");
    mkdirSync(join(root, "szop-priv-one"));
    refused("szop-priv-one already exists");
  });
});

describe("remove", () => {
  const add = (branch: string): string => {
    const { status, stderr } = run(["add", branch]);
    expect(status, stderr).toBe(0);
    return join(root, `szop-${branch.split("/")[1] ?? ""}`);
  };

  it("refuses the main checkout, uncommitted changes and an unmerged branch", () => {
    const refused = (dir: string, reason: string): void => {
      const { status, stderr, calls } = run(["remove", dir]);
      expect(status, reason).toBe(1);
      expect(stderr).toContain(reason);
      expect(calls).toBe("");
      expect(existsSync(dir)).toBe(true);
    };
    refused(main, "main checkout");

    const dir = add("feat/one");
    writeFileSync(join(dir, "new"), "x");
    refused(dir, "uncommitted changes");

    commit(dir, "new");
    refused(dir, "not in origin/main");
  });

  it("refuses a worktree that T3 Code made", () => {
    const dir = join(root, "worktrees/one-0123456789abcdef/szop");
    git(main, "worktree", "add", "-b", "feat/one", dir);
    const { status, stderr, calls } = run(["remove", dir]);
    expect(status).toBe(1);
    expect(stderr).toContain("made by T3 Code");
    expect(calls).toBe("");
    expect(existsSync(dir)).toBe(true);
  });

  it("removes a merged, clean worktree, its branch, databases and roles", () => {
    const dir = add("feat/one");
    commit(dir, "new");
    // Merged on GitHub: this checkout learns of it only through a fetch.
    git(dir, "push", "origin", "feat/one:main");
    git(main, "update-ref", "refs/remotes/origin/main", "main");

    const { status, stderr, calls } = run(["remove", dir], {
      databases: "szop_one\nszop_one_test_1",
      roles: "szop_one_test_admin_1, szop_one_test_app_1",
    });
    expect(status, stderr).toBe(0);
    expect(existsSync(dir)).toBe(false);
    expect(git(main, "branch", "--list", "feat/one")).toBe("");
    expect(calls).toContain("DROP DATABASE szop_one WITH (FORCE)");
    expect(calls).toContain("DROP DATABASE szop_one_test_1 WITH (FORCE)");
    expect(calls).toContain(
      "DROP ROLE szop_one_test_admin_1, szop_one_test_app_1",
    );
  });

  it("leaves a database that another checkout uses alone", () => {
    const dir = add("feat/one");
    writeFileSync(join(dir, "apps/api/.env"), "DATABASE_NAME=szop\n");

    const { status, stderr, calls } = run(["remove", dir]);
    expect(status, stderr).toBe(0);
    expect(existsSync(dir)).toBe(false);
    expect(calls).not.toContain("DROP");
  });

  it("removes neither when the one of szop-priv is not clean or not merged", () => {
    withPrivate();
    const dir = add("feat/one");
    const privateDir = join(root, "szop-priv-one");
    const refused = (reason: string): void => {
      const { status, stderr, calls } = run(["remove", dir]);
      expect(status, reason).toBe(1);
      expect(stderr).toContain(reason);
      expect(calls).toBe("");
      expect(existsSync(dir)).toBe(true);
      expect(existsSync(privateDir)).toBe(true);
    };
    writeFileSync(join(privateDir, "new"), "x");
    refused(`${privateDir} has uncommitted changes`);
    commit(privateDir, "new");
    refused(`${privateDir} is not in origin/main`);
  });

  it("removes both", () => {
    const priv = withPrivate();
    const dir = add("feat/one");
    const privateDir = join(root, "szop-priv-one");
    commit(privateDir, "new");
    git(privateDir, "push", "origin", "feat/one:main");
    git(priv, "update-ref", "refs/remotes/origin/main", "main");

    const { status, stderr } = run(["remove", dir]);
    expect(status, stderr).toBe(0);
    expect(existsSync(dir)).toBe(false);
    expect(existsSync(privateDir)).toBe(false);
    expect(git(main, "branch", "--list", "feat/one")).toBe("");
    expect(git(priv, "branch", "--list", "feat/one")).toBe("");
  });

  it("removes a worktree that has none in szop-priv", () => {
    const dir = add("feat/one");
    withPrivate();
    const { status, stderr } = run(["remove", dir]);
    expect(status, stderr).toBe(0);
    expect(existsSync(dir)).toBe(false);
  });
});
