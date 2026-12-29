// What is tested: the keys under which the limits count somebody (subjects.ts).
//
// Cases:
// - ipSubject:
//   - counts an IPv4 address as itself, in any spelling, an IPv6 one by its /64
//     network, and anything else as it is
// - emailSubject:
//   - is the same for other letter case and spaces around
//   - differs by address and by secret
//   - contains no address
//   - is never a signature that a session cookie would accept
// - sessionSubject:
//   - accepts the cookie of a sign-in on http and on https
//   - gives null for the cookie of the other scheme, signed with the same
//     secret
//   - gives null for every cookie Better Auth did not sign
//   - gives null for a JWT, also with its signature in the cookie's base64
//   - gives null without a cookie header
//   - reads the first of a doubled cookie, as Better Auth does

import { createHash, createHmac } from "node:crypto";
import { signJWT } from "better-auth/crypto";
import { describe, expect, it } from "vitest";
import { createAuth } from "../auth/auth.ts";
import { noEmail, noLimiter, sameOrigin } from "../test/auth.ts";
import { testConfig } from "../test/config.ts";
import { useTestDatabase } from "../test/database.ts";
import { silentLog } from "../test/log.ts";
import { emailSubject, ipSubject, sessionSubject } from "./subjects.ts";

const secret = testConfig().betterAuthSecret;
const http = "http://localhost";
const https = "https://localhost:8443";

describe("ipSubject", () => {
  it.each([
    ["192.0.2.1", "192.0.2.1"],
    ["::ffff:192.0.2.1", "192.0.2.1"],
    ["::FFFF:c000:0201", "192.0.2.1"],
    ["2001:db8:1:2::1", "2001:db8:1:2::/64"],
    ["2001:db8:1:2:ffff::9", "2001:db8:1:2::/64"],
    ["2001:0DB8:0001:0002:0000:0000:0000:0001", "2001:db8:1:2::/64"],
    ["2001:db8:1:3::1", "2001:db8:1:3::/64"],
    ["2001:db8::1", "2001:db8:0:0::/64"],
    // The last group before the /64 sits after the "::".
    ["2001::2:3:4:5:6", "2001:0:0:2::/64"],
    ["::1", "0:0:0:0::/64"],
    // Not IPv4-mapped: only "::ffff:" and two groups more are.
    ["2001::2:3:4", "2001:0:0:0::/64"],
    ["::ffff:1:2:3:4", "0:0:0:ffff::/64"],
    ["fe80::1%eth0", "fe80:0:0:0::/64"],
    // A trusted proxy may pass on an entry that is no address.
    ["unknown", "unknown"],
  ])("counts %s as %s", (ip, subject) => {
    expect(ipSubject(ip)).toBe(subject);
  });
});

describe("emailSubject", () => {
  it("is the same for other letter case and spaces around", () => {
    expect(emailSubject(secret, " A@X.pl")).toBe(
      emailSubject(secret, "a@x.pl"),
    );
  });

  it("differs by address and by secret", () => {
    const subject = emailSubject(secret, "a@x.pl");
    expect(emailSubject(secret, "b@x.pl")).not.toBe(subject);
    expect(emailSubject("another secret", "a@x.pl")).not.toBe(subject);
  });

  it("contains no address", () => {
    expect(emailSubject(secret, "a@x.pl")).toMatch(/^[0-9a-f]{64}$/);
  });

  it("is never a signature that a session cookie would accept", () => {
    const signature = createHmac("sha256", secret).update("token").digest();
    expect(emailSubject(secret, "token")).not.toBe(signature.toString("hex"));
  });
});

describe("sessionSubject", () => {
  const database = useTestDatabase();

  // A real sign-in's cookie, as the browser sends it back, and its token.
  async function signIn(origin: string) {
    const auth = createAuth({
      email: noEmail,
      limiter: noLimiter,
      log: silentLog,
      db: database.db,
      secret,
      origin,
    });
    const response = await auth.handler(
      new Request(`${origin}/api/auth/sign-in/anonymous`, {
        method: "POST",
        headers: { ...sameOrigin, origin },
        body: "{}",
      }),
    );
    const [cookie = ""] = (response.headers.get("set-cookie") ?? "").split(";");
    const { token } = (await response.json()) as { token: string };
    const eq = cookie.indexOf("=");
    return {
      cookie,
      name: cookie.slice(0, eq),
      value: decodeURIComponent(cookie.slice(eq + 1)),
      subject: createHash("sha256").update(token).digest("hex"),
    };
  }

  it.each([
    ["http://localhost", "better-auth.session_token"],
    ["https://szop.test", "__Host-better-auth.session_token"],
  ])("accepts the cookie of a sign-in on %s", async (origin, expected) => {
    const { cookie, name, subject } = await signIn(origin);

    expect(name).toBe(expected);
    expect(sessionSubject(secret, origin, cookie)).toBe(subject);
    expect(sessionSubject(secret, origin, `a=1; ${cookie};b=2`)).toBe(subject);
  });

  // A browser sends the cookies of localhost to all its ports.
  it.each([
    [http, https],
    [https, http],
  ])("gives null for the cookie of %s on %s", async (from, to) => {
    const { cookie } = await signIn(from);

    expect(sessionSubject(secret, to, cookie)).toBeNull();
  });

  it("gives null for every cookie Better Auth did not sign", async () => {
    const { cookie, name, value } = await signIn(http);
    const dot = value.lastIndexOf(".");
    const token = value.slice(0, dot);
    const signature = value.slice(dot + 1);
    const changed =
      (signature.startsWith("A") ? "B" : "A") + signature.slice(1);
    const forged = [
      `${token}.${changed}`,
      `${token}x.${signature}`,
      `${token}.${signature.slice(0, -5)}`,
      `${token}.${"é".repeat(44)}`,
      `${token}.`,
      `.${signature}`,
      token,
      "",
      ".",
    ];

    for (const bad of forged) {
      expect(
        sessionSubject(secret, http, `${name}=${encodeURIComponent(bad)}`),
      ).toBeNull();
    }
    expect(sessionSubject(secret, http, `${name}=%E0%A4%A.%zz`)).toBeNull();
    expect(sessionSubject(secret, http, `${name}=${token}.é`)).toBeNull();
    expect(sessionSubject(secret, http, name)).toBeNull();
    expect(sessionSubject(secret, http, `x${cookie}`)).toBeNull();
    expect(sessionSubject("another secret", http, cookie)).toBeNull();
  });

  // A verification link's token is a JWT signed with the same secret.
  it("gives null for a JWT, also with its signature in the cookie's base64", async () => {
    const jwt = await signJWT({ email: "a@x.pl" }, secret);
    const dot = jwt.lastIndexOf(".");
    const signature = Buffer.from(jwt.slice(dot + 1), "base64url");
    const rewritten = `${jwt.slice(0, dot)}.${signature.toString("base64")}`;

    for (const token of [jwt, rewritten]) {
      const cookie = `better-auth.session_token=${encodeURIComponent(token)}`;
      expect.soft(sessionSubject(secret, http, cookie)).toBeNull();
    }
  });

  it("gives null without a cookie header", () => {
    expect(sessionSubject(secret, http, undefined)).toBeNull();
    expect(sessionSubject(secret, http, "")).toBeNull();
    expect(sessionSubject(secret, http, "theme=dark")).toBeNull();
  });

  it("reads the first of a doubled cookie, as Better Auth does", async () => {
    const { cookie, name, subject } = await signIn(http);

    expect(sessionSubject(secret, http, `${cookie}; ${name}=forged`)).toBe(
      subject,
    );
    expect(
      sessionSubject(secret, http, `${name}=forged; ${cookie}`),
    ).toBeNull();
    expect(sessionSubject(secret, http, `${cookie}; ${cookie}`)).toBe(subject);
  });
});
