// Purpose: test helper: reads the emails that the app has sent to Mailpit, the
// local mail catcher.
// Logic: searches by the recipient and the subject; `latestEmail` waits until
// that kind of email arrives and takes its link out of it.
// Exports: `latestEmail` and `emailCount`, used by support/registration.ts and
// the login, password and settings specs.

// The newest email Mailpit (docker compose, http://localhost:8025) caught for
// an address, polled until it arrives (ADR 0078). Each journey registers its
// own random address, so a search by recipient finds only its own mail.
const mailpit = "http://localhost:8025/api/v1";

// How many emails Mailpit holds for an address.
export async function emailCount(to: string): Promise<number> {
  const search = await fetch(
    `${mailpit}/search?query=${encodeURIComponent(`to:${to}`)}`,
  );
  if (!search.ok)
    throw new Error(`Mailpit search answered ${String(search.status)}`);
  return ((await search.json()) as { messages: unknown[] }).messages.length;
}

// The newest email of one kind: an account's address also holds the
// registration's own email, which may still be the last one when the next is
// on its way. `link` is its link to the page `page`.
export async function latestEmail(
  to: string,
  {
    subject = "Confirm your email for Szop",
    page = "verify",
    timeoutMs = 10_000,
  }: { subject?: string; page?: string; timeoutMs?: number } = {},
): Promise<{ subject: string; text: string; link: string }> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const search = await fetch(
      `${mailpit}/search?query=${encodeURIComponent(`to:${to} subject:"${subject}"`)}`,
    );
    if (!search.ok)
      throw new Error(`Mailpit search answered ${String(search.status)}`);
    const found = (await search.json()) as { messages: { ID: string }[] };
    // The search lists the newest first.
    const id = found.messages[0]?.ID;
    if (id !== undefined) {
      const message = (await (
        await fetch(`${mailpit}/message/${id}`)
      ).json()) as {
        Subject: string;
        Text: string;
      };
      const link = new RegExp(`https?://\\S+/${page}\\?token=\\S+`).exec(
        message.Text,
      )?.[0];
      if (link === undefined)
        throw new Error(
          `The email to ${to} holds no /${page}?token= link:\n${message.Text}`,
        );
      return { subject: message.Subject, text: message.Text, link };
    }
    if (Date.now() > deadline)
      throw new Error(
        `No "${subject}" email for ${to} reached Mailpit in ${String(timeoutMs)} ms`,
      );
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}
