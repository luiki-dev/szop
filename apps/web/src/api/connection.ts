// Purpose: finds out when the connection to the server is lost and when it is
// back.
// Logic: a request that got no answer starts a check, a small request to the
// server. An answer to the check, whatever it says, means online; none within
// 5 seconds means offline, and the check is repeated every 5 seconds until one
// is answered. The browser's own word starts a check too: its "offline" counts
// at once, its "online" only when the server answers. The state itself is in
// the query library's `onlineManager`.
// Exports: `connectedFetch`, the `fetch` of every call to the API;
// `checkConnection`, for a failure `connectedFetch` does not see (a page's code
// that did not load); and `followConnection`, which main.tsx calls once.

import { onlineManager } from "@tanstack/react-query";
import { currentLanguage } from "../i18n/language.ts";

const checkLimit = 5_000;
const checkPause = 5_000;

// The check that counts, from its request to the end of the pause after it.
let current: AbortController | undefined;

// Starts a check in place of the one that runs, whose late result is dropped.
async function check(): Promise<void> {
  current?.abort();
  const mine = new AbortController();
  current = mine;
  const limit = setTimeout(() => {
    mine.abort();
  }, checkLimit);
  const answered = await fetch("/api/live", {
    // An offline Firefox would answer from its cache.
    cache: "no-store",
    signal: mine.signal,
  }).then(
    () => true,
    () => false,
  );
  // Stryker disable next-line CallExpression: a late abort of an answered check changes nothing
  clearTimeout(limit);
  if (current !== mine) return;
  onlineManager.setOnline(answered);
  if (answered) {
    current = undefined;
    return;
  }
  setTimeout(() => {
    if (current === mine) void check();
  }, checkPause);
}

// Starts a check, unless one runs already.
export function checkConnection(): void {
  if (!current) void check();
}

// `fetch`, with the same result, that says the app's language; one that gets no
// answer starts a check.
export async function connectedFetch(
  input: string,
  init?: RequestInit,
): Promise<Response> {
  const headers = new Headers(init?.headers);
  headers.set("Accept-Language", currentLanguage());
  try {
    return await fetch(input, { ...init, headers });
  } catch (error) {
    checkConnection();
    throw error;
  }
}

// Follows the browser's events in place of the query library's own listener,
// which believes "online" without asking the server and does not read the
// state the page starts with.
export function followConnection(): void {
  onlineManager.setEventListener((setOnline) => {
    const lost = () => {
      setOnline(false);
      void check();
    };
    const back = () => void check();
    window.addEventListener("offline", lost);
    window.addEventListener("online", back);
    if (!navigator.onLine) lost();
    return () => {
      window.removeEventListener("offline", lost);
      window.removeEventListener("online", back);
    };
  });
}
