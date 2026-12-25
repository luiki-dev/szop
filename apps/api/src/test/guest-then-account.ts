// Purpose: test helper: the starting point of the import: a guest with lists
// who then logs in to an account.
// Logic: creates the guest and a verified account through the real routes, and
// signs in with the guest's cookie.
// Exports: `guestThenAccount` and its result type `GuestContext`, used by the
// account and import tests.

import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import type { Database } from "../db/database.ts";
import type { Email } from "../email/sender.ts";
import { sameOrigin, signIn } from "./auth.ts";
import { signInRequest, verifiedAccount } from "./registration.ts";

export interface GuestContext {
  // The guest's own cookie, still valid after the account signs in.
  cookie: string;
  userId: string;
  // The lists made, newest last, each with its item count.
  listIds: string[];
}

// A guest with lists (one with `itemCounts[i]` items each), a verified account
// and a sign-in of the account with the guest's cookie. Returns the account's
// cookie and the guest.
export async function guestThenAccount(
  app: FastifyInstance,
  db: Database,
  fake: { sent: Email[] },
  {
    itemCounts = [2, 0],
    account,
  }: {
    itemCounts?: number[];
    account?: { email: string; password: string };
  } = {},
): Promise<{
  cookie: string;
  guest: GuestContext;
  account: { email: string; password: string };
}> {
  const guestCookie = await signIn(app);
  const send = (method: "POST", url: string, payload: object) =>
    app.inject({
      method,
      url,
      headers: { ...sameOrigin, cookie: guestCookie },
      payload,
    });
  const listIds: string[] = [];
  for (const [index, items] of itemCounts.entries()) {
    const id = randomUUID();
    await send("POST", "/api/lists", {
      id,
      name: `Guest list ${String(index)}`,
    });
    listIds.push(id);
    for (let i = 0; i < items; i++) {
      await send("POST", `/api/lists/${id}/items`, {
        id: randomUUID(),
        name: `Item ${String(i)}`,
      });
    }
  }
  const { rows } = await db.execute<{ id: string }>(
    sql`SELECT user_id AS id FROM sessions WHERE token = ${tokenOf(guestCookie)}`,
  );
  const userId = rows[0]?.id;
  if (userId === undefined) throw new Error("The guest has no session");

  const who = account ?? (await verifiedAccount(app, fake));
  const response = await signInRequest(app, who, { cookie: guestCookie });
  const cookie = response.cookies.map((c) => `${c.name}=${c.value}`).join("; ");
  return {
    cookie,
    guest: { cookie: guestCookie, userId, listIds },
    account: who,
  };
}

// The session token in a cookie header, whichever cookie comes first.
function tokenOf(cookieHeader: string): string {
  const pair = cookieHeader
    .split("; ")
    .find((p) => p.includes("session_token="));
  const value = pair?.slice(pair.indexOf("=") + 1) ?? "";
  return decodeURIComponent(value).split(".")[0] ?? "";
}
