// What is tested: one-at-a-time.sh, which makes a command wait while another
// worktree runs one under the same lock.
// Run with: pnpm test --project scripts
//
// Cases:
// - passes on the arguments and the exit code, and says nothing when free
// - says that it waits, and starts when the first command ends
// - starts when the first one was killed and left its child behind

import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, expect, it } from "vitest";

const script = fileURLToPath(new URL("one-at-a-time.sh", import.meta.url));

let name: string;

beforeEach(() => {
  name = `test-${randomUUID()}`;
});

afterEach(() => {
  rmSync(`/tmp/szop-${name}.lock`, { force: true });
});

// The first holder of the lock, once its command runs. The command prints its
// own process ID, then sleeps.
async function hold(seconds: number) {
  const holder = spawn(script, [
    name,
    "bash",
    "-c",
    `echo $$; exec sleep ${String(seconds)}`,
  ]);
  const [output] = (await once(holder.stdout, "data")) as [Buffer];
  return { holder, child: Number(output.toString()) };
}

it("passes on the arguments and the exit code, and says nothing when free", () => {
  const { status, stdout, stderr } = spawnSync(
    script,
    [name, "bash", "-c", 'printf "%s|" "$@"; exit 7', "_", "a b", "--c=*"],
    { encoding: "utf8" },
  );
  expect(stdout).toBe("a b|--c=*|");
  expect(stderr).toBe("");
  expect(status).toBe(7);
});

it("says that it waits, and starts when the first command ends", async () => {
  const { holder } = await hold(1);
  let ended = false;
  holder.on("exit", () => (ended = true));

  const second = spawn(script, [name, "echo", "started"]);
  const [message] = (await once(second.stderr, "data")) as [Buffer];
  expect(message.toString()).toContain("Another worktree is running");
  expect(ended).toBe(false);

  const [output] = (await once(second.stdout, "data")) as [Buffer];
  expect(output.toString()).toBe("started\n");
});

it("starts when the first one was killed and left its child behind", async () => {
  const { holder, child } = await hold(60);
  try {
    holder.kill("SIGKILL");
    await once(holder, "exit");
    // Signal 0 only asks whether the process is there; it throws if not.
    expect(process.kill(child, 0)).toBe(true);

    const second = spawnSync(script, [name, "echo", "started"], {
      encoding: "utf8",
      timeout: 5000,
    });
    expect(second.stdout).toBe("started\n");
  } finally {
    process.kill(child);
  }
});
