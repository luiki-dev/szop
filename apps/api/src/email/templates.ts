// Purpose: the texts of the emails that Szop sends.
// Logic: fills in the plain text and the HTML version, with the link escaped in
// the HTML.
// Exports, all used by auth.ts (the third by account/routes.ts too):
// - `verificationEmail`: confirm your address
// - `resetPasswordEmail`: set a new password
// - `passwordChangedEmail`: your password was changed
// - `existingAccountEmail`: you already have an account

import type { Email } from "./sender.ts";

// Only the origin and the token are put into an email, never user input, so
// no email holds a name (PH-18b spec, "The emails"). The link is escaped; the fixed lines are ours.
function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function layout(
  intro: string,
  link: string,
  button: string,
  closing: string,
  // Only where the HTML's last line differs: it holds a link, or names the
  // button that the plain text does not have.
  htmlClosing = closing,
): Omit<Email, "to" | "subject"> {
  return {
    text: `Hi,\n\n${intro}\n\n${link}\n\n${closing}\n`,
    html: `<p>Hi,</p><p>${intro}</p><p><a href="${escapeHtml(link)}" style="display:inline-block;padding:10px 20px;background:#1a56db;color:#ffffff;text-decoration:none;border-radius:6px">${button}</a></p><p>${htmlClosing}</p>`,
  };
}

export function verificationEmail(link: string): Omit<Email, "to"> {
  return {
    subject: "Confirm your email for Szop",
    ...layout(
      "Confirm your address to finish creating your Szop account:",
      link,
      "Confirm my address",
      "The link works once, for 24 hours. If you didn't create an account, ignore this email; nothing happens.",
    ),
  };
}

export function resetPasswordEmail(link: string): Omit<Email, "to"> {
  return {
    subject: "Reset your Szop password",
    ...layout(
      "Set a new password for your Szop account:",
      link,
      "Set a new password",
      "The link works once, for 1 hour. If you didn't ask for it, ignore this email; your password stays the same.",
    ),
  };
}

export function passwordChangedEmail(forgotLink: string): Omit<Email, "to"> {
  const closing = (place: string) =>
    `If it was you, there is nothing to do. If it wasn't, set a new password now with the ${place} above.`;
  return {
    subject: "Your Szop password was changed",
    ...layout(
      "The password of your Szop account was just changed. Other devices have to log in again.",
      forgotLink,
      "It wasn't me",
      closing("link"),
      closing("button"),
    ),
  };
}

export function existingAccountEmail(
  loginLink: string,
  forgotLink: string,
): Omit<Email, "to"> {
  const ignore = "If it wasn't you, ignore this email.";
  return {
    subject: "You already have a Szop account",
    ...layout(
      "Someone, maybe you, tried to create a Szop account with this address. It already has one.",
      loginLink,
      "Log in",
      `${ignore}\n\nForgot your password? Set a new one: ${forgotLink}`,
      `Forgot your password? <a href="${escapeHtml(forgotLink)}">Set a new one</a>. ${ignore}`,
    ),
  };
}
