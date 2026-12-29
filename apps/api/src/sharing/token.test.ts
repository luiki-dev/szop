// What is tested: the token in a shared list's address (token.ts).
//
// Cases:
// - a token reads back as the link's ID
// - reads null: a changed character anywhere, another link's ID, another
//   secret, no dot, an empty text

import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { linkToken, readToken } from "./token.ts";

const secret = "s".repeat(32);

describe("a link's token", () => {
  const id = randomUUID();
  const token = linkToken(secret, id);

  it("reads back as the link's ID", () => {
    expect(readToken(secret, token)).toBe(id);
  });

  it("reads null with any one character changed", () => {
    for (let at = 0; at < token.length; at++) {
      const other = token[at] === "A" ? "B" : "A";
      const changed = token.slice(0, at) + other + token.slice(at + 1);
      expect(readToken(secret, changed), changed).toBeNull();
    }
  });

  it("reads null for another ID, another secret, no dot and nothing", () => {
    const [, signature = ""] = token.split(".");
    const [otherId = ""] = linkToken(secret, randomUUID()).split(".");

    expect(readToken(secret, `${otherId}.${signature}`)).toBeNull();
    expect(readToken("t".repeat(32), token)).toBeNull();
    expect(readToken(secret, token.replace(".", ""))).toBeNull();
    expect(readToken(secret, `${token}.x`)).toBeNull();
    expect(readToken(secret, "")).toBeNull();
  });
});
