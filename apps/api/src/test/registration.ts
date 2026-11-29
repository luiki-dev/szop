import { randomInt, randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import type { Email, EmailSender } from "../email/sender.ts";
import { sameOrigin } from "./auth.ts";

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
  options: { cookie?: string; ip?: string } = {},
): Promise<{ token: string }> {
  const before = fake.sent.length;
  const response = await app.inject({
    method: "POST",
    url: "/api/auth/sign-up/email",
    headers: {
      ...sameOrigin,
      "x-forwarded-for": options.ip ?? `203.0.113.${String(randomInt(1, 255))}`,
      ...(options.cookie ? { cookie: options.cookie } : {}),
    },
    payload: body,
  });
  if (response.statusCode !== 200) {
    throw new Error(`Sign-up failed: ${String(response.statusCode)}`);
  }
  // The sender is called in the background; let it run.
  await new Promise((resolve) => setImmediate(resolve));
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

// A counter, not a random number, so two calls in one test never share an IP
// (Better Auth allows 3 sign-ins in 10 seconds per IP). Its own range, apart
// from the sign-up helpers' random addresses.
let signInIp = 0;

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
      "x-forwarded-for":
        options.ip ?? `192.0.2.${String((signInIp++ % 254) + 1)}`,
      ...(options.cookie ? { cookie: options.cookie } : {}),
    },
    payload: body,
  });
}
