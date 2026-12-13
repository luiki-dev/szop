// Purpose: puts a ceiling on how many emails the whole app sends.
// Logic: wraps a sender; before each email it asks the limiter whether there is
// room, and rejects when there is none.
// Exports: `cappedSender`, used by app.ts.

import type { RateLimiter } from "../limits/limiter.ts";
import type { Email, EmailSender } from "./sender.ts";

class EmailCapReached extends Error {
  override name = "EmailCapReached";
}

// Every email the app sends counts against one cap (PH-39 spec, 2.4, point
// 6). Over it, and when Redis fails, nothing is sent and `send` rejects; the
// callers log that with the email's kind, never the address.
export function cappedSender(
  sender: EmailSender,
  limiter: RateLimiter,
): EmailSender {
  return {
    async send(email: Email) {
      if (!(await limiter.takeEmail())) throw new EmailCapReached("Email cap");
      await sender.send(email);
    },
  };
}
