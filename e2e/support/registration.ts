// Purpose: test helper: registers and logs in as a user would, through the
// screens.
// Logic: fills in the forms and opens the link from the email.
// Exports: `register`, `registerVerified`, `logIn` and `password`, the password
// they use.

import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { latestEmail } from "./mailpit.ts";
import { expect } from "./test.ts";

// Long and random, so it is never in a breach list.
export const password = () => `${randomUUID()}-${randomUUID()}`;

export async function register(
  page: Page,
  email: string,
  secret = password(),
  name = "Ada",
) {
  await page.goto("/register");
  await page.getByRole("textbox", { name: "Your name" }).fill(name);
  await page.getByRole("textbox", { name: "Email" }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(secret);
  await page.getByLabel("Repeat password", { exact: true }).fill(secret);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/register\/sent$/);
  return (await latestEmail(email)).link;
}

// A confirmed account, logged in in this page's browser.
export async function registerVerified(
  page: Page,
  email: string,
  secret: string,
  name?: string,
) {
  await page.goto(await register(page, email, secret, name));
  await expect(page).toHaveURL("/");
}

export async function logIn(page: Page, email: string, secret: string) {
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Email" }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(secret);
  await page.getByRole("button", { name: "Log in" }).click();
}
