// Purpose: test helper: requests that act as a browser of a guest.
// Logic: gives the headers of the app's own pages, a fresh address for each
// call so that limits do not mix, and a sign-in as a guest.
// Exports: `sameOrigin`, `nextIp` and `signIn` (returns the cookie), used by
// most route tests; `noEmail` and `noLimiter` (a sender and a limiter that do
// nothing), for the tests that call `createAuth` themselves.

import type { FastifyInstance } from "fastify";
import { testConfig } from "./config.ts";

// Headers of a request from the app itself: pass the cross-site and
// JSON-only checks of the web baseline.
export const sameOrigin = {
  "sec-fetch-site": "same-origin",
  origin: testConfig().appOrigin,
  "content-type": "application/json",
};

let ips = 0;

// A client address no other call of this test file got: a counter, not a
// random number, so two calls never share a per-address limit by chance.
export function nextIp(): string {
  ips++;
  return `10.0.${String(ips >> 8)}.${String(ips & 255)}`;
}

// Signs in anonymously and returns the `cookie` header value for later
// `inject` calls.
export async function signIn(app: FastifyInstance): Promise<string> {
  const response = await app.inject({
    method: "POST",
    url: "/api/auth/sign-in/anonymous",
    headers: {
      ...sameOrigin,
      "x-forwarded-for": nextIp(),
    },
    payload: {},
  });
  if (response.statusCode !== 200) {
    throw new Error(
      `Sign-in failed: ${String(response.statusCode)} ${response.body}`,
    );
  }
  return response.cookies.map((c) => `${c.name}=${c.value}`).join("; ");
}

// For a createAuth that sends no email.
export const noEmail = { send: () => Promise.resolve() };

// For a createAuth that resets no password.
export const noLimiter = { clear: () => Promise.resolve() };
