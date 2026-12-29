// Purpose: the calls to the API about the account: sign up, log in, log out,
// verify the email, reset a forgotten password, change the name, the
// language and the password, delete the account or the guest.
// Logic: turns each answer into a result that a screen can show, and an
// unexpected one into an error. `getSession` keeps the marker of an account's
// session (account-marker.ts). None of these signs in a guest. A call that ends
// a session counts a 401 [Unauthorized] as done only where that is true: a log
// out; an account's deletion after a try with no answer; a guest's deletion,
// but for a converted guest.
// Exports: one function per call (`signUp`, `signIn`, `signOut`, `resendLink`,
// `getSession`, `getWorkspace`, `verifyEmail`, `requestReset`,
// `isResetLinkDead`, `resetPassword`, `updateName`, `updateLanguage`,
// `changePassword`, `deleteAccount`, `deleteGuest`) and the result types. The registration pages,
// the account box, the settings, use-session.ts and the router use them.

import { t } from "@lingui/core/macro";
import { z } from "zod";
import {
  languageSchema,
  listsResponseSchema,
  type Language,
  type Registration,
} from "@szop/shared";
import {
  forgetAccount,
  hasAccount,
  onVisitorPage,
  openEndedLogin,
  rememberAccount,
} from "./account-marker.ts";
import { deadline, errorCode, failure, guestSignIn, send } from "./client.ts";
import { connectedFetch } from "./connection.ts";

// Plain fetch, not better-auth/client, to keep the JavaScript small. Better
// Auth's errors ({ code, message }) become an ApiRequestError with its code.
export async function signUp(body: Registration): Promise<void> {
  const path = "/api/auth/sign-up/email";
  const signal = deadline();
  // A browser with no session gets its guest first: a list added before the
  // link is opened then has a guest to be moved with.
  await guestSignIn(signal);
  const response = await send("POST", path, body, signal);
  if (!response.ok) throw await failure("POST", path, response);
}

export type SignInResult = "signed-in" | "wrong" | "unverified";

// 401 is any wrong credential; 403 comes only after the right password. The
// get-session call first makes Better Auth clear a dead cookie, which would
// otherwise overwrite the new session's cookie (ADR 0081, "Settled while
// building"). A failed get-session throws: no sign-in is posted.
export async function signIn(
  email: string,
  password: string,
): Promise<SignInResult> {
  const path = "/api/auth/sign-in/email";
  await getSession();
  const response = await send("POST", path, { email, password }, deadline());
  if (response.ok) return "signed-in";
  const error = await failure("POST", path, response);
  if (error.status === 401) return "wrong";
  if (error.status === 403 && error.code === "EMAIL_NOT_VERIFIED") {
    return "unverified";
  }
  throw error;
}

// Ends this browser's session. `isDone` says whether a 401 with that code means
// the wanted end. Asked before `failure`, which would open /login?ended.
async function endSession(
  method: "POST" | "DELETE",
  path: string,
  body: unknown,
  isDone: (code: string | undefined) => boolean,
): Promise<void> {
  const response = await send(method, path, body, deadline());
  if (response.ok) return;
  if (response.status === 401 && isDone(await errorCode(response))) return;
  throw await failure(method, path, response);
}

// A 401: the session was already gone.
export function signOut(): Promise<void> {
  return endSession("POST", "/api/auth/sign-out", {}, () => true);
}

// Ends the session of a guest whose address was confirmed in another browser:
// until then every request answers guest_converted and no page but /login opens.
// Asked first, since /login?confirmed stays in the history, and a new guest
// who comes back to it must keep the session.
export async function leaveConvertedGuest(): Promise<void> {
  const response = await connectedFetch("/api/lists", { signal: deadline() });
  if (response.status !== 401) return;
  if ((await errorCode(response)) === "guest_converted") await signOut();
}

// A 401 means deleted only if an earlier try may have done it: one that got no
// answer. Else the session ended elsewhere and nothing was deleted.
export function deleteAccount(
  password: string,
  answerLost: boolean,
): Promise<void> {
  const body = { password };
  return endSession("POST", "/api/account/delete", body, () => answerLost);
}

// A converted guest's lists are in the account now: not deleted.
export function deleteGuest(): Promise<void> {
  return endSession(
    "DELETE",
    "/api/guest",
    undefined,
    (code) => code !== "guest_converted",
  );
}

export async function updateName(displayName: string): Promise<void> {
  const path = "/api/account";
  const response = await send("PATCH", path, { displayName }, deadline());
  if (!response.ok) throw await failure("PATCH", path, response);
}

// A visitor without a session gets the same answer, and nothing is stored.
export async function updateLanguage(language: Language): Promise<void> {
  const path = "/api/language";
  const response = await send("PUT", path, { language }, deadline());
  if (!response.ok) throw await failure("PUT", path, response);
}

export async function changePassword(body: {
  currentPassword: string;
  newPassword: string;
}): Promise<void> {
  const path = "/api/account/password";
  const response = await send("POST", path, body, deadline());
  if (!response.ok) throw await failure("POST", path, response);
}

// 204 whatever the address; 400 and 429 answer in the app's shape.
export async function resendLink(email: string): Promise<void> {
  const path = "/api/registration/resend";
  const response = await send("POST", path, { email }, deadline());
  if (!response.ok) throw await failure("POST", path, response);
}

// 204 whatever the address; 429 and 503 answer in the app's shape.
export async function requestReset(email: string): Promise<void> {
  const path = "/api/password/forgot";
  const response = await send("POST", path, { email }, deadline());
  if (!response.ok) throw await failure("POST", path, response);
}

// Asks without using the link up.
export async function isResetLinkDead(token: string): Promise<boolean> {
  const path = "/api/password/reset/check";
  const response = await send("POST", path, { token }, deadline());
  if (response.ok) return false;
  const error = await failure("POST", path, response);
  if (error.code === "invalid_token") return true;
  throw error;
}

// "invalid": the link is missing, old or used. "breached": the password is
// known from a data leak, and the link still works.
export async function resetPassword(
  token: string,
  password: string,
): Promise<"done" | "invalid" | "breached"> {
  const path = "/api/password/reset";
  const response = await send("POST", path, { token, password }, deadline());
  if (response.ok) return "done";
  const error = await failure("POST", path, response);
  if (error.code === "invalid_token") return "invalid";
  if (error.code === "password_breached") return "breached";
  throw error;
}

const sessionSchema = z
  .object({
    user: z.object({
      name: z.string(),
      email: z.string(),
      isAnonymous: z.boolean().default(false),
      // None: a user from before the app had languages.
      language: languageSchema.nullish(),
    }),
  })
  .nullable();

// The session's user, or null with none (Better Auth answers `null`, and the
// API session_ended for a cookie whose session is gone). No account's session
// where the marker says there was one opens /login?ended, except on the pages
// for people without a session, which remove the marker.
export async function getSession() {
  const session = await readSession();
  if (session && !session.user.isAnonymous) rememberAccount();
  else if (onVisitorPage()) forgetAccount();
  else if (hasAccount()) openEndedLogin();
  return session;
}

async function readSession() {
  const path = "/api/auth/get-session";
  const response = await connectedFetch(path, { signal: deadline() });
  if (!response.ok) {
    const error = await failure("GET", path, response);
    if (error.code === "session_ended") return null;
    throw error;
  }
  const session = sessionSchema.safeParse(await response.json());
  if (!session.success) {
    throw new Error(t`The session came in a shape this page does not know`);
  }
  return session.data;
}

// What the registration form and the guest's panel need to know about this
// browser's guest: a guest with no session yet (401) has no workspace. `lists`
// counts the guest's own lists, `empty` says whether Lists shows none at all.
export async function getWorkspace(): Promise<{
  lists: number;
  hasWorkspace: boolean;
  empty: boolean;
}> {
  const path = "/api/lists";
  const response = await connectedFetch(path, { signal: deadline() });
  // `failure` sends a converted guest to /login; any other 401 is a new guest.
  if (!response.ok) {
    const error = await failure("GET", path, response);
    if (response.status === 401 && error.code !== "guest_converted") {
      return { lists: 0, hasWorkspace: false, empty: true };
    }
    throw error;
  }
  const body = listsResponseSchema.safeParse(await response.json());
  if (!body.success) {
    throw new Error(t`The lists came in a shape this page does not know`);
  }
  return {
    lists: body.data.lists.filter((list) => list.role === "owner").length,
    hasWorkspace: body.data.hasWorkspace,
    empty: body.data.lists.length === 0,
  };
}

export type VerifyResult = "verified" | "refused" | "failed";

// Better Auth's verify, with the token; plain fetch, so an error never signs
// in a guest and retries. Only `{ verified: true }` is a success; a 4xx or
// `{ verified: false }` (a spent link) is the link refused; no answer, the time
// limit, a 5xx or an unreadable answer is "failed": the link may still work
// (OP-149).
export async function verifyEmail(token: string): Promise<VerifyResult> {
  try {
    const response = await connectedFetch(
      `/api/auth/verify-email?token=${encodeURIComponent(token)}`,
      { signal: deadline() },
    );
    if (response.status >= 400 && response.status < 500) return "refused";
    if (!response.ok) return "failed";
    const { verified } = z
      .object({ verified: z.boolean() })
      .parse(await response.json());
    // A spent link answers 200 { verified: false }: refused, not failed.
    return verified ? "verified" : "refused";
  } catch {
    return "failed";
  }
}
