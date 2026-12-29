// What is tested: refuse-foreign.sh, which stops an image check that would
// replace an environment another worktree left up, with docker replaced by a
// stub that answers with the folder the container was started from.
// Run with: pnpm test --project scripts
//
// Cases:
// - passes when nothing runs, or when this folder started it
// - refuses when another folder started it, and names the folder and the way out
// - refuses when docker does not answer

import { spawnSync } from "node:child_process";
import { mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeEach, expect, it } from "vitest";

const script = fileURLToPath(new URL("refuse-foreign.sh", import.meta.url));

let folder: string;

beforeEach(() => {
  folder = realpathSync(mkdtempSync(join(tmpdir(), "foreign-")));
});

function run(docker: string) {
  writeFileSync(join(folder, "docker"), `#!/bin/bash\n${docker}\n`, {
    mode: 0o755,
  });
  return spawnSync("bash", [script, "app", "pnpm some:down"], {
    cwd: folder,
    encoding: "utf8",
    env: { PATH: `${folder}:/usr/bin:/bin` },
  });
}

it("passes when nothing runs, or when this folder started it", () => {
  for (const docker of ["true", 'echo "$PWD"']) {
    const { status, stderr } = run(docker);
    expect(status, stderr).toBe(0);
    expect(stderr).toBe("");
  }
});

it("refuses when another folder started it, and names the folder and the way out", () => {
  const { status, stderr } = run("echo /work/szop-other");
  expect(status).toBe(1);
  expect(stderr).toContain("/work/szop-other");
  expect(stderr).toContain("pnpm some:down");
});

it("refuses when docker does not answer", () => {
  expect(run("exit 1").status).not.toBe(0);
});
