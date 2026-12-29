// What is tested: the texts of the emails (templates.ts).
//
// Cases:
// - verificationEmail:
//   - has the subject, the greeting, the link and the closing line
//   - holds no name: the text is the same for any link but the link
//   - escapes the link in the HTML and has the button
//   - says what the link is for, and escapes &, > and "
// - resetPasswordEmail (ACC-3.3):
//   - has the subject, the text and the link, plain and in the HTML's button
// - passwordChangedEmail (ACC-3.13):
//   - has the subject, the text and the link to "Forgot password", plain and in
//     the HTML's button
//   - points at the link in the plain text, which has no button
// - existingAccountEmail (ACC-3.10):
//   - has the subject and the text
//   - links to the login and to "Forgot password", in the plain text and in the
//     HTML
//   - escapes both links in the HTML
// - SHR-1.4: invitationEmail names the sender's address, links to the list and
//   escapes both in the HTML
// - LNG-2.3: every email is written in the language it is asked for in, and its
//   HTML says which

import { describe, expect, it } from "vitest";
import { inLanguage } from "../i18n/i18n.ts";
import {
  existingAccountEmail,
  invitationEmail,
  passwordChangedEmail,
  resetPasswordEmail,
  verificationEmail,
} from "./templates.ts";

describe("verificationEmail", () => {
  const email = verificationEmail("https://szop.test/verify?token=a<b");

  it("has the subject, the greeting, the link and the closing line", () => {
    expect(email.subject).toBe("Confirm your email for Szop");
    expect(email.text.startsWith("Hi,")).toBe(true);
    expect(email.text).toContain("https://szop.test/verify?token=a<b");
    for (const part of [email.text, email.html]) {
      expect(part).toContain(
        "The link works once, for 24 hours. If you didn't create an account, ignore this email; nothing happens.",
      );
    }
  });

  it("holds no name: the text is the same for any link but the link", () => {
    const other = verificationEmail("https://other.test/x");
    expect(other.text.replace("https://other.test/x", "L")).toBe(
      email.text.replace("https://szop.test/verify?token=a<b", "L"),
    );
  });

  it("escapes the link in the HTML and has the button", () => {
    expect(email.html).toContain("verify?token=a&lt;b");
    expect(email.html).not.toContain("token=a<b");
    expect(email.html).toContain("Confirm my address");
  });

  it('says what the link is for, and escapes &, > and "', () => {
    const { text, html } = verificationEmail('https://szop.test/?a&b>"');

    expect(text).toContain(
      "Confirm your address to finish creating your Szop account:",
    );
    expect(html).toContain('href="https://szop.test/?a&amp;b&gt;&quot;"');
  });
});

describe("ACC-3.3: resetPasswordEmail", () => {
  it("has the subject, the text and the link, plain and in the HTML's button", () => {
    const email = resetPasswordEmail("https://szop.test/reset?token=a<b");

    expect(email.subject).toBe("Reset your Szop password");
    expect(email.text).toBe(
      "Hi,\n\nSet a new password for your Szop account:\n\nhttps://szop.test/reset?token=a<b\n\nThe link works once, for 1 hour. If you didn't ask for it, ignore this email; your password stays the same.\n",
    );
    expect(email.html).toContain("Set a new password for your Szop account:");
    expect(email.html).toMatch(
      /<a href="https:\/\/szop\.test\/reset\?token=a&lt;b"[^>]*>Set a new password<\/a>/,
    );
    expect(email.html).toContain(
      "The link works once, for 1 hour. If you didn't ask for it, ignore this email; your password stays the same.",
    );
  });
});

describe("ACC-3.13: passwordChangedEmail", () => {
  const email = passwordChangedEmail("https://szop.test/forgot?a<b");

  it('has the subject, the text and the link to "Forgot password", plain and in the HTML\'s button', () => {
    expect(email.subject).toBe("Your Szop password was changed");
    for (const part of [email.text, email.html]) {
      expect(part).toContain(
        "The password of your Szop account was just changed. Other devices have to log in again.",
      );
    }
    expect(email.text).toContain("\n\nhttps://szop.test/forgot?a<b\n\n");
    expect(email.html).toMatch(
      /<a href="https:\/\/szop\.test\/forgot\?a&lt;b"[^>]*>It wasn't me<\/a>/,
    );
    expect(email.html).toContain(
      "If it was you, there is nothing to do. If it wasn't, set a new password now with the button above.",
    );
  });

  it("points at the link in the plain text, which has no button", () => {
    expect(email.text).toContain(
      "If it was you, there is nothing to do. If it wasn't, set a new password now with the link above.",
    );
    expect(email.text).not.toContain("button");
  });
});

describe("ACC-3.10: existingAccountEmail", () => {
  const email = existingAccountEmail(
    "https://szop.test/login",
    "https://szop.test/forgot-password",
  );

  it("has the subject and the text", () => {
    expect(email.subject).toBe("You already have a Szop account");
    expect(email.text.startsWith("Hi,")).toBe(true);
    for (const part of [email.text, email.html]) {
      expect(part).toContain(
        "Someone, maybe you, tried to create a Szop account with this address. It already has one.",
      );
      expect(part).toContain("If it wasn't you, ignore this email.");
    }
  });

  it('links to the login and to "Forgot password", in the plain text and in the HTML', () => {
    expect(email.text).toContain("\n\nhttps://szop.test/login\n\n");
    expect(email.text).toContain(
      "Forgot your password? Set a new one: https://szop.test/forgot-password\n",
    );
    expect(email.html).toMatch(
      /<a href="https:\/\/szop\.test\/login"[^>]*>Log in<\/a>/,
    );
    expect(email.html).toContain(
      'Forgot your password? <a href="https://szop.test/forgot-password">Set a new one</a>. If it wasn\'t you, ignore this email.',
    );
  });

  it("escapes both links in the HTML", () => {
    const { html } = existingAccountEmail(
      "https://a.test/<",
      "https://b.test/<",
    );

    expect(html).toContain('href="https://a.test/&lt;"');
    expect(html).toContain('href="https://b.test/&lt;"');
  });
});

describe("SHR-1.4: invitationEmail", () => {
  const { subject, text, html } = invitationEmail({
    sender: "a&<b>@example.com",
    url: "https://szop.test/join?token=a<b",
  });

  it("names the sender and links to the list, escaped in the HTML", () => {
    expect(subject).toBe("An invitation to a list on Szop");
    expect(text).toBe(
      "Hi,\n\na&<b>@example.com is sharing a shopping list with you on Szop:\n\nhttps://szop.test/join?token=a<b\n\nThe link works for 7 days, for one person. If you don't know this address, ignore this email.\n",
    );
    expect(html).toContain("a&amp;&lt;b&gt;@example.com is sharing");
    expect(html).toMatch(
      /<a href="https:\/\/szop\.test\/join\?token=a&lt;b"[^>]*>Open the list<\/a>/,
    );
  });
});

describe("LNG-2.3: the emails' language", () => {
  it.each([
    ["the verification", () => verificationEmail("L"), "Potwierdź swój adres"],
    ["the reset", () => resetPasswordEmail("L"), "Ustaw nowe hasło"],
    ["the change", () => passwordChangedEmail("L"), "Hasło do Szopa"],
    ["the account", () => existingAccountEmail("L", "F"), "Masz już konto"],
    [
      "the invitation",
      () => invitationEmail({ sender: "a@example.com", url: "L" }),
      "Zaproszenie do listy",
    ],
  ])("%s email is Polish, and its HTML says so", (_, email, subject) => {
    const polish = inLanguage("pl", email);

    expect(polish.subject).toContain(subject);
    expect(polish.text.startsWith("Cześć,")).toBe(true);
    expect(polish.html).toMatch(/^<div lang="pl"><p>Cześć,/);
    expect(polish.html).not.toMatch(/<\/?0>/);
    expect(email().html).toMatch(/^<div lang="en"><p>Hi,/);
  });
});
