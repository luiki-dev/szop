// What is tested: the script claude-start.sh, run on a temporary home folder
// with a `claude` that does nothing.
// Run with: pnpm test --project scripts
//
// Cases:
// - moves the kit's guidance to its own file and keeps the rest
// - a second start changes nothing
// - without both markers nothing is moved

import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeEach, expect, test } from "vitest";

const script = fileURLToPath(new URL("claude-start.sh", import.meta.url));
const guidance =
  "<!-- sbx:guidance start -->\n## Network access\n\ntext\n<!-- sbx:guidance end -->\n";
const imports =
  "\n@~/.claude/owner-CLAUDE.md\n\n@/usr/local/share/claude-base/sandbox-notes.md\n";

let home: string;
let claudeMd: string;
let moved: string;

function start() {
  // A function wins over the PATH, which the script itself changes; `exec`
  // skips functions, so it is replaced too.
  const result = spawnSync("bash", ["-c", 'exec() { :; }; . "$0"', script], {
    env: { ...process.env, HOME: home, SANDBOX_PROJECT_DIR: home },
  });
  expect(result.status, String(result.stderr)).toBe(0);
}

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "claude-start-"));
  mkdirSync(join(home, "claude-config/.git"), { recursive: true });
  mkdirSync(join(home, ".claude"));
  claudeMd = join(home, ".claude/CLAUDE.md");
  moved = join(home, ".claude/sbx-guidance.md");
});

test("moves the kit's guidance to its own file and keeps the rest", () => {
  writeFileSync(claudeMd, `# Mine\n${guidance}`);
  start();
  expect(readFileSync(claudeMd, "utf8")).toBe(`# Mine\n${imports}`);
  expect(readFileSync(moved, "utf8")).toBe(guidance);
});

test("a second start changes nothing", () => {
  writeFileSync(claudeMd, guidance);
  start();
  start();
  expect(readFileSync(claudeMd, "utf8")).toBe(imports);
  expect(readFileSync(moved, "utf8")).toBe(guidance);
});

test("without both markers nothing is moved", () => {
  const cut = guidance.replace("<!-- sbx:guidance end -->\n", "");
  writeFileSync(claudeMd, cut);
  start();
  expect(readFileSync(claudeMd, "utf8")).toBe(cut + imports);
  expect(existsSync(moved)).toBe(false);
});
