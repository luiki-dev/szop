// What is tested: where the script token-usage.py finds its transcripts by
// default (PH-49, ADR 0076), and how it counts them.
// Run with: pnpm test --project scripts
//
// Cases:
// - the default --projects comes from the repository's root
// - outside a git repository it names --projects
// - a call in two transcripts goes to the same session whatever the order on
//   disk
// - a dangling link in the projects folder is skipped
// - a call costs its model's list price: one line per model, cache lifetime and
//   Haiku's two prompt lengths
// - a model without a price stops the script
// - an empty .meta.json of a subagent counts as no description
// - the weekly limit reads the log's rows with and without the reset time

import { spawnSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

const repo = fileURLToPath(new URL("..", import.meta.url));
const script = join(repo, "scripts/token-usage.py");
const fixture = join(
  repo,
  "scripts/claude-backup/fixtures/projects/-home-x-szop",
);

test("the default --projects comes from the repository's root", () => {
  const root = spawnSync("git", ["rev-parse", "--show-toplevel"], {
    cwd: repo,
    encoding: "utf8",
  }).stdout.trim();
  const home = mkdtempSync(join(tmpdir(), "token-usage-"));
  cpSync(
    fixture,
    join(home, ".claude/projects", root.replace(/[^A-Za-z0-9]/g, "-")),
    { recursive: true },
  );

  const result = spawnSync("python3", [script], {
    cwd: repo,
    env: { ...process.env, HOME: home },
    encoding: "utf8",
  });
  expect(result.stderr).toBe("");
  expect(result.status).toBe(0);
  expect(result.stdout).toContain("Sessions: 1 main, 1 subagent transcripts");
});

test("outside a git repository it names --projects", () => {
  const result = spawnSync("python3", [script], {
    cwd: mkdtempSync(join(tmpdir(), "token-usage-")),
    encoding: "utf8",
  });
  expect(result.status).not.toBe(0);
  expect(result.stderr).toContain("--projects");
});

test("a call in two transcripts goes to the same session whatever the order on disk", () => {
  const call = (branch: string) =>
    JSON.stringify({
      type: "assistant",
      timestamp: "2026-11-01T10:00:00Z",
      requestId: "req_1",
      gitBranch: branch,
      message: {
        id: "msg_1",
        model: "claude-opus-4-5",
        usage: {
          input_tokens: 1,
          cache_creation_input_tokens: 0,
          cache_read_input_tokens: 0,
          output_tokens: 1,
        },
      },
    }) + "\n";
  const sessions = { "a.jsonl": "feat/ph-01-a", "b.jsonl": "feat/ph-02-b" };
  const reports = [false, true].map((reversed) => {
    const dir = mkdtempSync(join(tmpdir(), "token-usage-"));
    const names = Object.keys(sessions) as (keyof typeof sessions)[];
    for (const name of reversed ? names.reverse() : names) {
      writeFileSync(join(dir, name), call(sessions[name]));
    }
    return spawnSync(
      "python3",
      [script, "--by-phase", "--projects", dir, "--usage-log", "/nonexistent"],
      { encoding: "utf8" },
    ).stdout;
  });
  expect(reports[0]).toContain("| PH-01 |");
  expect(reports[1]).toBe(reports[0]);
});

test("a dangling link in the projects folder is skipped", () => {
  const projects = mkdtempSync(join(tmpdir(), "token-usage-"));
  cpSync(fixture, join(projects, "p"), { recursive: true });
  symlinkSync(join(projects, "nowhere.jsonl"), join(projects, "p/gone.jsonl"));
  const result = spawnSync(
    "python3",
    [script, "--projects", projects, "--usage-log", "/nonexistent"],
    { encoding: "utf8" },
  );
  expect(result.stderr).toBe("");
  expect(result.status).toBe(0);
});

const M = 1_000_000;

function callLine(model: string, usage: Record<string, unknown>) {
  return (
    JSON.stringify({
      type: "assistant",
      timestamp: "2026-11-01T10:00:00Z",
      requestId: "req_1",
      gitBranch: "feat/ph-01-a",
      message: {
        id: "msg_1",
        model,
        usage: {
          input_tokens: 0,
          cache_creation_input_tokens: 0,
          cache_read_input_tokens: 0,
          output_tokens: 0,
          ...usage,
        },
      },
    }) + "\n"
  );
}

function reportOf(dir: string, log = "/nonexistent") {
  return spawnSync(
    "python3",
    [script, "--phase", "PH-01", "--projects", dir, "--usage-log", log],
    { encoding: "utf8" },
  );
}

test.each([
  ["claude-opus-5-5", { input_tokens: M }, "1.0M"],
  ["claude-opus-5-5", { output_tokens: M }, "5.0M"],
  ["claude-opus-5-5", { cache_read_input_tokens: 20 * M }, "1.0M"],
  ["claude-opus-5-5", { cache_creation_input_tokens: 4 * M }, "5.0M"],
  [
    "claude-opus-5-5",
    {
      cache_creation_input_tokens: 5 * M,
      cache_creation: {
        ephemeral_5m_input_tokens: 4 * M,
        ephemeral_1h_input_tokens: M,
      },
    },
    "7.0M",
  ],
  ["claude-sonnet-5-5", { output_tokens: 2 * M }, "5.0M"],
  ["claude-sonnet-5-5", { cache_read_input_tokens: 40 * M }, "1.0M"],
  ["claude-haiku-5-5", { output_tokens: 8 * M }, "1.0M"],
  ["claude-haiku-5-5", { input_tokens: 8 * M }, "1.0M"],
  ["claude-haiku-5-5", { cache_read_input_tokens: 80 * M }, "1.0M"],
  ["claude-fable-5-2", { output_tokens: M }, "10.0M"],
  ["claude-fable-5-2", { cache_read_input_tokens: 20 * M }, "1.0M"],
])("%s with %j costs %s units", (model, usage, units) => {
  const dir = mkdtempSync(join(tmpdir(), "token-usage-"));
  writeFileSync(join(dir, "a.jsonl"), callLine(model, usage));
  expect(reportOf(dir).stdout).toContain(`| Phase cost in units | ${units} |`);
});

test("a model without a price stops the script", () => {
  const dir = mkdtempSync(join(tmpdir(), "token-usage-"));
  writeFileSync(join(dir, "a.jsonl"), callLine("claude-new-1", {}));
  const result = reportOf(dir);
  expect(result.status).toBe(2);
  expect(result.stderr).toContain("claude-new-1");
});

test("an empty .meta.json of a subagent counts as no description", () => {
  const dir = mkdtempSync(join(tmpdir(), "token-usage-"));
  writeFileSync(join(dir, "a.jsonl"), callLine("claude-opus-5-5", {}));
  mkdirSync(join(dir, "a/subagents"), { recursive: true });
  writeFileSync(join(dir, "a/subagents/agent-1.meta.json"), "");
  writeFileSync(
    join(dir, "a/subagents/agent-1.jsonl"),
    callLine("claude-opus-5-5", {}).replaceAll("_1", "_2"),
  );
  const result = reportOf(dir);
  expect(result.stderr).toBe("");
  expect(result.stdout).toContain("1 main, 1 subagent transcripts");
});

test("the weekly limit reads the log's rows with and without the reset time", () => {
  const dir = mkdtempSync(join(tmpdir(), "token-usage-"));
  writeFileSync(join(dir, "a.jsonl"), callLine("claude-opus-5-5", {}));
  const log = join(dir, "log.csv");
  writeFileSync(
    log,
    [
      "timestamp,session_id,branch,model,five_hour_pct,seven_day_pct,context_tokens",
      "2026-11-01T10:00:00Z,a,b,m,1,10,1000",
      "2026-11-01T10:01:00Z,a,b,m,1,13,1000,2026-11-01T13:00:00Z",
    ].join("\n") + "\n",
  );
  const { stdout } = reportOf(dir, log);
  expect(stdout).toContain("| Weekly limit used during the phase | 3% |");
  expect(stdout).not.toContain("skipped");
});
