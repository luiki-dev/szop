// What is tested: the cap on all emails (capped.ts).
//
// Cases:
// - cappedSender:
//   - sends while the cap has room
//   - sends nothing over the cap and rejects as EmailCapReached
//   - sends nothing when Redis fails, and passes its error on

import { describe, expect, it, vi } from "vitest";
import type { RateLimiter } from "../limits/limiter.ts";
import { cappedSender } from "./capped.ts";

const email = { to: "a@example.com", subject: "s", text: "t", html: "h" };

function limiter(takeEmail: () => Promise<boolean>): RateLimiter {
  return {
    consume: vi.fn(),
    refund: vi.fn(),
    clear: vi.fn(),
    holdIfFull: vi.fn(),
    takeEmail,
  };
}

describe("cappedSender", () => {
  it("sends while the cap has room", async () => {
    const send = vi.fn(() => Promise.resolve());
    await cappedSender(
      { send },
      limiter(() => Promise.resolve(true)),
    ).send(email);
    expect(send).toHaveBeenCalledWith(email);
  });

  it("sends nothing over the cap and rejects as EmailCapReached", async () => {
    const send = vi.fn(() => Promise.resolve());
    const capped = cappedSender(
      { send },
      limiter(() => Promise.resolve(false)),
    );
    await expect(capped.send(email)).rejects.toMatchObject({
      name: "EmailCapReached",
    });
    expect(send).not.toHaveBeenCalled();
  });

  it("sends nothing when Redis fails, and passes its error on", async () => {
    const send = vi.fn(() => Promise.resolve());
    const capped = cappedSender(
      { send },
      limiter(() => Promise.reject(new Error("down"))),
    );
    await expect(capped.send(email)).rejects.toThrow("down");
    expect(send).not.toHaveBeenCalled();
  });
});
