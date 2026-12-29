// Purpose: the token in the address of a shared list's link.
// Logic: the link's ID and a keyed hash of it, keyed with the auth secret, so
// only the app can make one and nothing secret is stored: the owner can copy
// the same link again. The hash is compared in constant time.
// Exports: `linkToken`, used by the sharing routes, and `readToken`, used by
// joining.

import { createHmac, timingSafeEqual } from "node:crypto";

// The prefix keeps these apart from the other hashes made with the secret.
const sign = (secret: string, id: string): string =>
  createHmac("sha256", secret).update(`szop-join:${id}`).digest("base64url");

export function linkToken(secret: string, linkId: string): string {
  const id = Buffer.from(linkId.replaceAll("-", ""), "hex").toString(
    "base64url",
  );
  return `${id}.${sign(secret, id)}`;
}

// The link's ID, or null for anything this app did not make.
export function readToken(secret: string, token: string): string | null {
  // Stryker disable next-line StringLiteral: `split` always returns one element, and no other text is a signature either
  const [id = "", signature = "", ...rest] = token.split(".");
  // As text: decoding would accept more than one spelling of a signature.
  const expected = Buffer.from(sign(secret, id));
  const given = Buffer.from(signature);
  if (
    rest.length > 0 ||
    given.length !== expected.length ||
    !timingSafeEqual(given, expected)
  ) {
    return null;
  }
  return Buffer.from(id, "base64url")
    .toString("hex")
    .replace(/(.{8})(.{4})(.{4})(.{4})/, "$1-$2-$3-$4-");
}
