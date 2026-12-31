// What is tested: the public logs of the AWS demo's workflows. Every script
// of the jobs that hold AWS credentials first sends its output to a private
// file, so only what it writes to file descriptor 3 is public.
// Run with: pnpm test --project scripts
//
// Cases, for each workflow and its job with AWS credentials:
// - sends the output of every script but the log's copying to the file
// - does not use actions/checkout, which prints branches and commit subjects

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const redirect = 'exec 3>&1 >> "$RUNNER_TEMP/aws-demo.log" 2>&1';
const copying = "Keep the full log";

// The steps of a job, as text, without a YAML parser: a job starts at two
// spaces and a step at six.
const stepsOf = (file: string, job: string) => {
  const text = readFileSync(
    new URL(`../.github/workflows/${file}`, import.meta.url),
    "utf8",
  );
  const body = text.split(/^ {2}(?=\S)/m).find((b) => b.startsWith(`${job}:`));
  return (body ?? "").split(/^ {6}- /m).slice(1);
};

// A script's first line; for a script on the line of run: itself, that one.
const firstLine = (step: string) =>
  /^(?: {8})?run: (?:\|\n)?(.*)/m.exec(step)?.[1]?.trim();

describe.each([
  ["aws-demo-up.yml", "deploy"],
  ["aws-demo-down.yml", "destroy"],
])("%s, job %s", (file, job) => {
  const steps = stepsOf(file, job);

  it("sends the output of every script but the log's copying to the file", () => {
    const scripts = steps.filter(
      (step) => firstLine(step) !== undefined && !step.includes(copying),
    );
    expect(scripts.length).toBeGreaterThan(3);
    expect(scripts.filter((step) => firstLine(step) !== redirect)).toEqual([]);
  });

  it("does not use actions/checkout", () => {
    expect(steps.filter((s) => s.includes("uses: actions/checkout"))).toEqual(
      [],
    );
  });
});
