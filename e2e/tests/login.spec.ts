import { randomUUID } from "node:crypto";
import { expectAccessible } from "../support/accessibility.ts";
import { openMenu } from "../support/menu.ts";
import { password, register } from "../support/registration.ts";
import { expect, test } from "../support/test.ts";
type Page = import("@playwright/test").Page;

async function createList(page: Page) {
  await page.goto("/lists/new");
  const name = page.getByRole("textbox", { name: "List name" });
  await name.fill("Weekend groceries");
  await name.press("Enter");
  await expect(page).toHaveURL(/\/lists\/[0-9a-f-]{36}$/);
}

async function logIn(page: Page, email: string, secret: string) {
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Email" }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(secret);
  await page.getByRole("button", { name: "Log in" }).click();
}

// A verified account with a list, signed in in this page's context.
async function verifiedWithList(page: Page, email: string, secret: string) {
  await createList(page);
  await page.goto(await register(page, email, secret));
  await expect(page).toHaveURL("/");
  await expect(page.getByText("Weekend groceries")).toBeVisible();
}

test("ACC-3.1: register, verify, log out to an empty guest, log in again and see the lists", async ({
  page,
  isMobile,
}) => {
  const email = `${randomUUID()}@example.com`;
  const secret = password();
  await verifiedWithList(page, email, secret);

  const menu = await openMenu(page, isMobile);
  await menu.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByText("Create your first list")).toBeVisible();
  await expect(page.getByText("Weekend groceries")).toHaveCount(0);
  const guestMenu = await openMenu(page, isMobile);
  await expect(guestMenu.getByRole("link", { name: "Log in" })).toBeVisible();

  await logIn(page, email, secret);
  await expect(page).toHaveURL("/");
  await expect(page.getByText("Weekend groceries")).toBeVisible();
});

test("ACC-2.8: a second browser context logs in and sees the same lists", async ({
  page,
  browser,
}, testInfo) => {
  const email = `${randomUUID()}@example.com`;
  const secret = password();
  await verifiedWithList(page, email, secret);

  const second = await browser.newContext(testInfo.project.use);
  try {
    // Its own client address for the sign-in rate limit, as support/test.ts does.
    const octets = Array.from({ length: 3 }, () =>
      Math.floor(Math.random() * 256),
    );
    await second.setExtraHTTPHeaders({
      "X-Forwarded-For": `10.${octets.join(".")}`,
    });
    const other = await second.newPage();
    await logIn(other, email, secret);
    await expect(other).toHaveURL("/");
    await expect(other.getByText("Weekend groceries")).toBeVisible();
  } finally {
    await second.close();
  }
});

test("ACC-3.2: a wrong password shows the one message", async ({ page }) => {
  await logIn(page, `${randomUUID()}@example.com`, password());
  await expect(page.getByText("Wrong email or password.")).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
});

test("ACC-3.11: an unverified account's right password shows Confirm your address first, and the link is sent again", async ({
  page,
}) => {
  const email = `${randomUUID()}@example.com`;
  const secret = password();
  await register(page, email, secret);

  await logIn(page, email, secret);
  await expect(page.getByText("Confirm your address first.")).toBeVisible();
  await page.getByRole("button", { name: "Send the link again" }).click();
  await expect(page).toHaveURL(/\/register\/sent$/);
  await expect
    .poll(async () => {
      const response = await fetch(
        `http://localhost:8025/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`,
      );
      return ((await response.json()) as { messages: unknown[] }).messages
        .length;
    })
    .toBe(2);
});

test("NFR-2.1: /login's states and /verify's failed state pass axe", async ({
  page,
}) => {
  const hoverMain = (name: string) =>
    page.getByRole("button", { name, exact: true }).hover();

  await page.goto("/login");
  await hoverMain("Log in");
  await expectAccessible(page);

  await page.getByRole("textbox", { name: "Email" }).fill("nobody@example.com");
  await page.getByLabel("Password", { exact: true }).fill(password());
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByText("Wrong email or password.")).toBeVisible();
  await hoverMain("Log in");
  await expectAccessible(page);

  const email = `${randomUUID()}@example.com`;
  const secret = password();
  await register(page, email, secret);
  await logIn(page, email, secret);
  await expect(page.getByText("Confirm your address first.")).toBeVisible();
  await hoverMain("Send the link again");
  await expectAccessible(page);

  await page.route("**/api/auth/verify-email*", (route) =>
    route.fulfill({ status: 500, json: {} }),
  );
  await page.goto("/verify?token=broken");
  await expect(
    page.getByText("Your address isn't confirmed yet."),
  ).toBeVisible();
  await hoverMain("Try again");
  await expectAccessible(page);
});
