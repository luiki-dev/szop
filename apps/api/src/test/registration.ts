// Purpose: test helper: the steps of a registration.
// Logic: records emails instead of sending them, signs up, takes the link out
// of the email, verifies and signs in, all through the real routes.
// Exports: `fakeEmail`, `registerAndGetLink`, `verifiedAccount`,
// `signInRequest` and `settle` (waits for emails sent in the background), used
// by the account, auth, registration, import and lists tests.

import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { vi } from "vitest";
import type { Email, EmailSender } from "../email/sender.ts";
import { nextIp, sameOrigin } from "./auth.ts";

// An email sender that records what it is asked to send.
export function fakeEmail(): { sender: EmailSender; sent: Email[] } {
  const sent: Email[] = [];
  return {
    sent,
    sender: {
      send(message) {
        sent.push(message);
        return Promise.resolve();
      },
    },
  };
}

// Signs up and returns the token of the verification link the fake received.
export async function registerAndGetLink(
  app: FastifyInstance,
  fake: { sent: Email[] },
  body: object,
  options: { cookie?: string; ip?: string; language?: string } = {},
): Promise<{ token: string }> {
  const before = fake.sent.length;
  const response = await app.inject({
    method: "POST",
    url: "/api/auth/sign-up/email",
    headers: {
      ...sameOrigin,
      "x-forwarded-for": options.ip ?? nextIp(),
      ...(options.cookie ? { cookie: options.cookie } : {}),
      ...(options.language ? { "accept-language": options.language } : {}),
    },
    payload: body,
  });
  if (response.statusCode !== 200) {
    throw new Error(`Sign-up failed: ${String(response.statusCode)}`);
  }
  // The sender runs in the background, after the email cap's Redis call.
  await vi.waitFor(() => {
    if (fake.sent.length === before) throw new Error("no email yet");
  });
  const text = fake.sent[before]?.text ?? "";
  const token = /verify\?token=([^\s&]+)/.exec(text)?.[1];
  if (!token) throw new Error("No verification link was sent");
  return { token: decodeURIComponent(token) };
}

// Registers an account and follows its verification link.
export async function verifiedAccount(
  app: FastifyInstance,
  fake: { sent: Email[] },
  options: { cookie?: string; ip?: string } = {},
): Promise<{ email: string; password: string }> {
  const account = {
    email: `${randomUUID()}@example.com`,
    password: "correct horse battery",
  };
  const { token } = await registerAndGetLink(
    app,
    fake,
    { name: "Ania", ...account },
    options,
  );
  const response = await app.inject({
    method: "GET",
    url: `/api/auth/verify-email?token=${encodeURIComponent(token)}`,
  });
  if (response.statusCode !== 200) {
    throw new Error(`Verification failed: ${String(response.statusCode)}`);
  }
  return account;
}

// POST /api/auth/sign-in/email, on its own IP unless one is given.
export function signInRequest(
  app: FastifyInstance,
  body: { email: string; password: string },
  options: { cookie?: string; ip?: string } = {},
) {
  return app.inject({
    method: "POST",
    url: "/api/auth/sign-in/email",
    headers: {
      ...sameOrigin,
      "x-forwarded-for": options.ip ?? nextIp(),
      ...(options.cookie ? { cookie: options.cookie } : {}),
    },
    payload: body,
  });
}

// Resolves once every background send started before it has been handed to
// the sender: a throwaway registration whose own email must arrive, behind
// the others on the same Redis connection. A test that expects "nothing was
// sent" calls it first, so a late email cannot slip past the assertion.
export async function settle(
  app: FastifyInstance,
  fake: { sent: Email[] },
): Promise<void> {
  await registerAndGetLink(app, fake, {
    name: "Probe",
    email: `${randomUUID()}@example.com`,
    password: "correct horse battery",
  });
}
