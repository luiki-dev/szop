// What is tested: a forgotten password, set anew with the link from the real
// email, and what a session that ended does in the other tabs and browsers.
//
// Cases:
// - ACC-3.3 ACC-3.8: a reset with the emailed link logs out a second browser,
//   in both its tabs
// - ACC-3.8: a guest whose session is gone goes on as a new visitor

import { randomUUID } from "node:crypto";
import { guestList } from "../support/list.ts";
import { latestEmail } from "../support/mailpit.ts";
import { openMenu } from "../support/menu.ts";
import { logIn, password, registerVerified } from "../support/registration.ts";
import { expect, inOtherBrowser, test } from "../support/test.ts";

test("ACC-3.3 ACC-3.8: a reset with the emailed link logs out a second browser, in both its tabs", async ({
  page,
  browser,
  isMobile,
}, testInfo) => {
  const email = `${randomUUID()}@example.com`;
  const secret = password();
  const next = password();
  await registerVerified(page, email, secret);

  await inOtherBrowser(browser, testInfo.project.use, async (other) => {
    await logIn(other, email, secret);
    await expect(other).toHaveURL("/");
    const tab = await other.context().newPage();
    await tab.goto("/settings");
    await expect(tab.getByRole("main").getByText(email)).toBeVisible();

    const menu = await openMenu(page, isMobile);
    await menu.getByRole("button", { name: "Log out" }).click();
    await expect(page.getByText("Create your first list")).toBeVisible();
    await page.goto("/login");
    await page.getByRole("textbox", { name: "Email" }).fill(email);
    await page.getByRole("link", { name: "Forgot password?" }).click();
    await expect(page.getByRole("textbox", { name: "Email" })).toHaveValue(
      email,
    );
    await page.getByRole("button", { name: "Send the link" }).click();
    await expect(page).toHaveURL(/\/forgot-password\/sent$/);

    const { link } = await latestEmail(email, {
      subject: "Reset your Szop password",
      page: "reset-password",
    });
    await page.goto(link);
    await expect(page).toHaveURL(/\/reset-password$/);
    await page.getByLabel("New password", { exact: true }).fill(next);
    await page.getByLabel("Repeat new password", { exact: true }).fill(next);
    await page.getByRole("button", { name: "Set the password" }).click();
    await expect(page).toHaveURL(/\/login\?reset$/);
    await expect(
      page.getByText("Your password was changed. Log in with the new one."),
    ).toBeVisible();

    // The first tab's next step; the second hears of it without one.
    await other.reload();
    for (const ended of [other, tab]) {
      await expect(ended).toHaveURL(/\/login\?ended$/);
      await expect(
        ended.getByText("You were logged out. Log in again."),
      ).toBeVisible();
    }

    await logIn(page, email, next);
    await expect(page).toHaveURL("/");
    await page.goto(link);
    await page.getByLabel("New password", { exact: true }).fill(next);
    await page.getByLabel("Repeat new password", { exact: true }).fill(next);
    await page.getByRole("button", { name: "Set the password" }).click();
    await expect(
      page.getByRole("heading", { name: "Link not valid" }),
    ).toBeVisible();
  });
});

test("ACC-3.8: a guest whose session is gone goes on as a new visitor", async ({
  page,
  context,
}) => {
  await guestList(page);
  const cookies = await context.cookies();
  // Ends the session on the server, then puts its signed cookie back.
  const status = await page.evaluate(
    async () =>
      (
        await fetch("/api/auth/sign-out", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: "{}",
        })
      ).status,
  );
  expect(status).toBe(200);
  await context.addCookies(cookies);

  await page.goto("/");
  await expect(page.getByText("Create your first list")).toBeVisible();
  await expect(page).toHaveURL("/");
  await guestList(page);
});
