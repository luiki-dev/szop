// Purpose: the texts of the emails that Szop sends.
// Logic: fills in the plain text and the HTML version, with the link and the
// line before it escaped in the HTML.
// Exports, the first four used by auth.ts (the third by account/routes.ts
// too), the last by sharing/routes.ts:
// - `verificationEmail`: confirm your address
// - `resetPasswordEmail`: set a new password
// - `passwordChangedEmail`: your password was changed
// - `existingAccountEmail`: you already have an account
// - `invitationEmail`: somebody shares a list with you

import { i18n, requestLanguage } from "../i18n/i18n.ts";
import type { Email } from "./sender.ts";

// No email holds a name or other free text (PH-18b spec, "The emails"): an
// invitation's only input is the sender's confirmed address. It and the link
// are escaped; the other lines are ours.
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
  const hi = i18n._({ id: "Hi," });
  return {
    text: `${hi}\n\n${intro}\n\n${link}\n\n${closing}\n`,
    html: `<div lang="${requestLanguage()}"><p>${hi}</p><p>${escapeHtml(intro)}</p><p><a href="${escapeHtml(link)}" style="display:inline-block;padding:10px 20px;background:#1a56db;color:#ffffff;text-decoration:none;border-radius:6px">${button}</a></p><p>${htmlClosing}</p></div>`,
  };
}

export function verificationEmail(link: string): Omit<Email, "to"> {
  return {
    subject: i18n._({ id: "Confirm your email for Szop" }),
    ...layout(
      i18n._({
        id: "Confirm your address to finish creating your Szop account:",
      }),
      link,
      i18n._({ id: "Confirm my address" }),
      i18n._({
        id: "The link works once, for 24 hours. If you didn't create an account, ignore this email; nothing happens.",
      }),
    ),
  };
}

export function resetPasswordEmail(link: string): Omit<Email, "to"> {
  return {
    subject: i18n._({ id: "Reset your Szop password" }),
    ...layout(
      i18n._({ id: "Set a new password for your Szop account:" }),
      link,
      i18n._({ id: "Set a new password" }),
      i18n._({
        id: "The link works once, for 1 hour. If you didn't ask for it, ignore this email; your password stays the same.",
      }),
    ),
  };
}

export function passwordChangedEmail(forgotLink: string): Omit<Email, "to"> {
  return {
    subject: i18n._({ id: "Your Szop password was changed" }),
    ...layout(
      i18n._({
        id: "The password of your Szop account was just changed. Other devices have to log in again.",
      }),
      forgotLink,
      i18n._({ id: "It wasn't me" }),
      i18n._({
        id: "If it was you, there is nothing to do. If it wasn't, set a new password now with the link above.",
      }),
      i18n._({
        id: "If it was you, there is nothing to do. If it wasn't, set a new password now with the button above.",
      }),
    ),
  };
}

export function existingAccountEmail(
  loginLink: string,
  forgotLink: string,
): Omit<Email, "to"> {
  const ignore = i18n._({ id: "If it wasn't you, ignore this email." });
  return {
    subject: i18n._({ id: "You already have a Szop account" }),
    ...layout(
      i18n._({
        id: "Someone, maybe you, tried to create a Szop account with this address. It already has one.",
      }),
      loginLink,
      i18n._({ id: "Log in" }),
      `${ignore}\n\n${i18n._({ id: "Forgot your password? Set a new one: {link}", values: { link: forgotLink } })}`,
      `${i18n
        ._({
          id: "Forgot your password? <0>Set a new one</0>.",
        })
        .replace("<0>", `<a href="${escapeHtml(forgotLink)}">`)
        .replace("</0>", "</a>")} ${ignore}`,
    ),
  };
}

export function invitationEmail({
  sender,
  url,
}: {
  sender: string;
  url: string;
}): Omit<Email, "to"> {
  return {
    subject: i18n._({ id: "An invitation to a list on Szop" }),
    ...layout(
      i18n._({
        id: "{sender} is sharing a shopping list with you on Szop:",
        values: { sender },
      }),
      url,
      i18n._({ id: "Open the list" }),
      i18n._({
        id: "The link works for 7 days, for one person. If you don't know this address, ignore this email.",
      }),
    ),
  };
}
