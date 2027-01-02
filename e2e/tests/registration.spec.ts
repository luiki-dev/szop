// What is tested: registering and confirming the address in a real browser,
// with the link from the real email.
//
// Cases:
// - ACC-2.1 ACC-2.7: a guest with a list registers, opens the link and sees
//   that list as the account's
// - ACC-2.11: the link opened in a second context signs that one in, and the
//   first shows the confirmed notice
// - ACC-3.9: a used link shows Link not valid
// - NFR-4.8: the address bar holds no token after /verify
// - NFR-2.1: the registration pages pass axe
// - ACC-2.13: what is typed stays over a change of language and goes on leaving

import { randomUUID } from "node:crypto";
import { expectAccessible } from "../support/accessibility.ts";
import { guestList } from "../support/list.ts";
import { password, register } from "../support/registration.ts";
import { expect, inOtherBrowser, test } from "../support/test.ts";

test("ACC-2.1 ACC-2.7: a guest with a list registers, opens the link and sees that list as the account's", async ({
  page,
}) => {
  const email = `${randomUUID()}@example.com`;
  await guestList(page);
  const link = await register(page, email);
  await expect(page.getByText(email)).toBeVisible();
  await expectAccessible(page);

  await page.goto(link);
  await expect(page).toHaveURL("/");
  await expect(
    page.getByText("Welcome! Your lists are in your account now."),
  ).toBeVisible();
  await expect(page.getByText("Weekend groceries")).toBeVisible();
});

test("ACC-2.11: the link opened in a second context signs that one in, and the first shows the confirmed notice", async ({
  page,
  browser,
}, testInfo) => {
  const email = `${randomUUID()}@example.com`;
  await guestList(page);
  const link = await register(page, email);

  await inOtherBrowser(browser, testInfo.project.use, async (other) => {
    await other.goto(link);
    await expect(other).toHaveURL("/");
    await expect(other.getByText("Weekend groceries")).toBeVisible();
  });

  const signedOut = page.waitForResponse("**/api/auth/sign-out");
  await page.goto("/");
  await expect(page).toHaveURL(/\/login\?confirmed$/);
  await expect(
    page.getByText("Your address was confirmed in another browser."),
  ).toBeVisible();
  await expectAccessible(page);

  // The guest's session is over, so the app opens as a new visitor's.
  await signedOut;
  await page.goto("/");
  await expect(page.getByText("Create your first list")).toBeVisible();
  await expect(page).toHaveURL("/");
  await page.goto("/catalog");
  await expect(page.getByRole("heading", { name: "Catalog" })).toBeVisible();
  await expect(page).toHaveURL("/catalog");
});

test("ACC-3.9: a used link shows Link not valid", async ({ page }) => {
  const link = await register(page, `${randomUUID()}@example.com`);
  await page.goto(link);
  await expect(page).toHaveURL("/");
  await page.goto(link);
  await expect(
    page.getByRole("heading", { name: "Link not valid" }),
  ).toBeVisible();
  await expectAccessible(page);
});

test("NFR-4.8: the address bar holds no token after /verify", async ({
  page,
}) => {
  const link = await register(page, `${randomUUID()}@example.com`);
  await page.goto(link);
  await expect(page).toHaveURL("/");
  expect(page.url()).not.toContain("token");
  await page.goBack();
  await expect(page).not.toHaveURL(/token/);
});

test("NFR-2.1: the registration pages pass axe", async ({ page }) => {
  await page.goto("/register");
  await expect(
    page.getByRole("button", { name: "Create account" }),
  ).toBeVisible();
  await expectAccessible(page);

  await register(page, `${randomUUID()}@example.com`);
  await expectAccessible(page);

  await page.goto("/register/resend");
  await expect(page.getByRole("textbox", { name: "Email" })).toBeVisible();
  await expectAccessible(page);

  // The verify request held, so the page stays on the hourglass for the scan.
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/auth/verify-email*", async (route) => {
    await held;
    await route.fulfill({ status: 401, json: { code: "invalid_token" } });
  });
  await page.goto("/verify?token=held");
  await expect(page.getByText("Confirming your address…")).toBeVisible();
  await expectAccessible(page);
  release();

  await page.goto("/verify");
  await expect(
    page.getByRole("heading", { name: "Link not valid" }),
  ).toBeVisible();
  await expectAccessible(page);
});

test("ACC-2.13: what is typed stays over a change of language and goes on leaving", async ({
  page,
}) => {
  await page.goto("/register");
  await page.getByRole("textbox", { name: "Your name" }).fill("Ola");
  await page.getByLabel("Password", { exact: true }).fill(password());
  await page.getByRole("combobox", { name: "Language" }).selectOption("pl");

  const language = page.getByRole("combobox", { name: "Język" });
  await expect(language).toBeFocused();
  await expect(page.getByRole("combobox", { name: "Waluta" })).toHaveValue(
    "PLN",
  );
  await expect(page.getByRole("textbox", { name: "Twoje imię" })).toHaveValue(
    "Ola",
  );
  await expect(page.getByLabel("Hasło", { exact: true })).not.toHaveValue("");
  await expectAccessible(page);

  await page
    .getByRole("main")
    .getByRole("link", { name: "Zaloguj się" })
    .click();
  await expect(page).toHaveURL("/login");
  await page.goBack();
  await expect(page.getByRole("textbox", { name: "Twoje imię" })).toHaveValue(
    "",
  );
});
