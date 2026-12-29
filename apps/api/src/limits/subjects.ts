// Purpose: decides under which key a limit counts somebody.
// Logic: an address (an IPv6 one by its /64 network), an email as a keyed hash,
// or a session as a hash of its token, only when the cookie has this origin's
// name and our signature. No email or token reaches Redis in the clear.
// Exports: `ipSubject`, `emailSubject` and `sessionSubject`, used by the
// request limit, auth.ts, and the account, auth, registration and password
// routes, and `sessionCookieName` (for auth.ts).

import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { isIPv6 } from "node:net";

// Who a limit counts: part of a Redis key.

// An IPv6 client usually holds a whole /64, so that is what counts; an
// IPv4-mapped address counts as its IPv4.
export function ipSubject(ip: string): string {
  if (!isIPv6(ip)) return ip;
  // The URL parser gives the one canonical spelling; it knows no zone ("%eth0").
  const address = ip.replace(/%.*/, "");
  const canonical = new URL(`http://[${address}]`).hostname.slice(1, -1);
  const [left = [], right = []] = canonical
    .split("::")
    .map((half) => half.split(":").filter(Boolean));
  if (canonical.startsWith("::ffff:") && right.length === 3) {
    return right
      .slice(1)
      .map((group) => parseInt(group, 16))
      .flatMap((value) => [value >> 8, value & 255])
      .join(".");
  }
  const zeros = Array<string>(8 - left.length - right.length).fill("0");
  const groups = [...left, ...zeros, ...right];
  return `${groups.slice(0, 4).join(":")}::/64`;
}

// Redis holds no addresses. The "email:" in front keeps these apart from the
// cookie signatures Better Auth makes with the same secret, so a key read in
// Redis is never one.
export function emailSubject(secret: string, email: string): string {
  return createHmac("sha256", secret)
    .update(`email:${email.trim().toLowerCase()}`)
    .digest("hex");
}

export function sessionCookieName(origin: string): string {
  return origin.startsWith("https:")
    ? "__Host-better-auth.session_token"
    : "better-auth.session_token";
}

// The session of a cookie Better Auth signed, or null. It reads no database,
// so a signed-out or expired session still counts as itself. Only the cookie
// this origin uses: another one, from another port of localhost, would count
// as an ended session that no answer clears.
export function sessionSubject(
  secret: string,
  origin: string,
  cookieHeader: string | undefined,
): string | null {
  const name = sessionCookieName(origin);
  const token = signedToken(secret, firstCookie(cookieHeader ?? "", name));
  return token ? createHash("sha256").update(token).digest("hex") : null;
}

// The first of a doubled cookie, the one Better Auth reads. Its exported
// parseCookies keeps the last.
function firstCookie(header: string, name: string): string {
  const pair = header
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));
  return pair?.slice(name.length + 1) ?? "";
}

// The token of a `token.signature` value, URL-encoded, when the signature is
// Better Auth's: HMAC-SHA-256 in base64.
function signedToken(secret: string, cookie: string): string | null {
  let value: string;
  try {
    value = decodeURIComponent(cookie);
  } catch {
    return null;
  }
  const dot = value.lastIndexOf(".");
  if (dot < 1) return null;
  const token = value.slice(0, dot);
  const signature = value.slice(dot + 1);
  // better-call's own check of the signature's form.
  if (signature.length !== 44 || !signature.endsWith("=")) return null;
  // A verification link's JWT is signed the same way, and its signature can be
  // rewritten to that form. It has a dot; a session token is letters and digits.
  if (token.includes(".")) return null;
  const expected = createHmac("sha256", secret).update(token).digest();
  const given = Buffer.from(signature, "base64");
  return given.length === expected.length && timingSafeEqual(given, expected)
    ? token
    : null;
}
