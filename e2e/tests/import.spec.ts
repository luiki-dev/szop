// What is tested: importing a guest's lists after a login, in a real browser.
//
// Cases:
// - ACC-4.1, ACC-4.2, ACC-4.4, ACC-4.7: a guest with two lists logs in, unticks
//   one, imports and sees the other among the account's lists with its items; a
//   reload does not ask again
// - ACC-4.4, ACC-4.8, UC-9: a guest with a list logs in, reloads without
//   answering and is asked again, then discards after the confirmation
// - ACC-4.9: a guest with a list logs in, decides later, lands on Lists and is
//   asked again after a reload
// - ACC-4.8: after "Decide later", logging out ends the question: the next
//   login does not ask
// - ACC-4.1, ACC-4.2: a guest with a template and an own product logs in, is
//   told of both, imports and finds them in the account's Templates and
//   Catalog
// - the buttons do not move while ticking
// - NFR-2.1: /import and the discard dialog pass the axe checks, light and dark

import { randomUUID } from "node:crypto";
import { expectAccessible } from "../support/accessibility.ts";
import { addItem } from "../support/list.ts";
import { openMenu } from "../support/menu.ts";
import { logIn, password, register } from "../support/registration.ts";
import { expect, guardContext, test } from "../support/test.ts";
// Type-only imports, as in login.spec.ts: the lint rule bars the package name.
type Browser = import("@playwright/test").Browser;
type Page = import("@playwright/test").Page;
type Locator = import("@playwright/test").Locator;

async function newList(page: Page, name: string) {
  await page.goto("/lists/new");
  const field = page.getByRole("textbox", { name: "Name" });
  await field.fill(name);
  await field.press("Enter");
  await expect(page).toHaveURL(/\/lists\/[0-9a-f-]{36}$/);
  const add = page.getByRole("combobox", {
    name: `Add an item to ${name}`,
  });
  await addItem(add, "Milk");
  await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(1);
}

// A verified account made in a context of its own and closed again, so the
// page under test is still a guest.
type Use = Parameters<Browser["newContext"]>[0];

async function accountElsewhere(browser: Browser, use: Use) {
  const email = `${randomUUID()}@example.com`;
  const secret = password();
  const context = await browser.newContext(use);
  const check = await guardContext(context, []);
  try {
    const other = await context.newPage();
    await other.goto(await register(other, email, secret));
    await expect(other).toHaveURL("/");
    await check();
  } finally {
    await context.close();
  }
  return { email, secret };
}

// ACC-4.4: after an answer a fresh start of the app goes to the lists, not back to the question.
async function expectNotAskedAgain(page: Page, onLists: Locator) {
  await page.goto("/");
  await expect(onLists).toBeVisible();
  await expect(page).toHaveURL("/");
  await expect(page.getByText("Lists in this browser")).toHaveCount(0);
}

async function guestWithLogin(
  page: Page,
  browser: Browser,
  use: Use,
  names: string[],
) {
  const { email, secret } = await accountElsewhere(browser, use);
  for (const name of names) await newList(page, name);
  await logIn(page, email, secret);
  await expect(page).toHaveURL(/\/import$/);
  return { email, secret };
}

test("ACC-4.1, ACC-4.2, ACC-4.4, ACC-4.7: a guest with two lists logs in, unticks one, imports and sees the other among the account's lists with its items; a reload does not ask again", async ({
  page,
  browser,
}, testInfo) => {
  await guestWithLogin(page, browser, testInfo.project.use, [
    "Weekend groceries",
    "Hardware store",
  ]);
  await expect(page.getByText("2 of 2 ticked")).toBeVisible();

  await page.getByRole("checkbox", { name: /Hardware store/ }).uncheck();
  await page.getByRole("button", { name: "Import 1 list" }).click();

  await expect(page).toHaveURL("/");
  await expect(page.getByText("1 list imported")).toBeVisible();
  await expect(page.getByText("Weekend groceries")).toBeVisible();
  await expect(page.getByText("Hardware store")).toHaveCount(0);
  await page.getByText("Weekend groceries").click();
  await expect(page.getByRole("button", { name: "Milk" })).toBeVisible();

  await expectNotAskedAgain(page, page.getByText("Weekend groceries"));
});

test("ACC-4.4, ACC-4.8, UC-9: a guest with a list logs in, reloads without answering and is asked again, then discards after the confirmation", async ({
  page,
  browser,
}, testInfo) => {
  await guestWithLogin(page, browser, testInfo.project.use, [
    "Weekend groceries",
  ]);
  await page.reload();
  await expect(page).toHaveURL(/\/import$/);

  await page.getByRole("button", { name: "Discard them" }).click();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page).toHaveURL(/\/import$/);

  await page.getByRole("button", { name: "Discard them" }).click();
  await page.getByRole("button", { name: "Discard", exact: true }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByText("1 list discarded")).toBeVisible();
  await expect(page.getByText("Weekend groceries")).toHaveCount(0);
  await expectNotAskedAgain(page, page.getByText("Create your first list"));
});

test("ACC-4.9: a guest with a list logs in, decides later, lands on Lists and is asked again after a reload", async ({
  page,
  browser,
}, testInfo) => {
  await guestWithLogin(page, browser, testInfo.project.use, [
    "Weekend groceries",
  ]);

  await page.getByRole("link", { name: "Decide later" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("heading", { name: "Lists" })).toBeVisible();

  await page.reload();
  await expect(page).toHaveURL(/\/import$/);
  await expect(page.getByText("1 of 1 ticked")).toBeVisible();
});

test("ACC-4.8: a guest with a list logs in, decides later and logs out; the next login does not ask", async ({
  page,
  browser,
  isMobile,
}, testInfo) => {
  const { email, secret } = await guestWithLogin(
    page,
    browser,
    testInfo.project.use,
    ["Weekend groceries"],
  );
  await page.getByRole("link", { name: "Decide later" }).click();
  await expect(page).toHaveURL("/");

  const menu = await openMenu(page, isMobile);
  await menu.getByRole("button", { name: "Log out" }).click();
  const guestMenu = await openMenu(page, isMobile);
  await expect(guestMenu.getByRole("link", { name: "Log in" })).toBeVisible();

  await logIn(page, email, secret);
  await expect(page).toHaveURL("/");
  await expectNotAskedAgain(page, page.getByText("Create your first list"));
});

test("ACC-4.1, ACC-4.2: a guest with a template and an own product logs in, imports and finds both in the account", async ({
  page,
  browser,
}, testInfo) => {
  const { email, secret } = await accountElsewhere(
    browser,
    testInfo.project.use,
  );
  await page.goto("/catalog");
  await page.getByRole("button", { name: "Add product" }).click();
  const product = page.getByRole("dialog", { name: "Add product" });
  await product.getByLabel("Name").fill("Oat drink");
  await product.getByRole("button", { name: "Save" }).click();
  await expect(product).toHaveCount(0);
  await page.goto("/templates");
  await page.getByRole("button", { name: "New template" }).click();
  await page.getByRole("textbox", { name: "Template name" }).fill("Weekly");
  await page.getByRole("button", { name: "Create" }).click();
  await expect(page).toHaveURL(/\/templates\/[0-9a-f-]{36}$/);

  await logIn(page, email, secret);
  await expect(page).toHaveURL(/\/import$/);
  await expect(
    page.getByText("This browser has 1 template from before you logged in."),
  ).toBeVisible();
  await expect(
    page.getByText("1 product you added or changed in the catalog"),
  ).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("button", { name: "Import 1 template" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByText("1 template imported")).toBeVisible();

  await page.goto("/templates");
  await expect(page.getByRole("link", { name: /^Weekly/ })).toBeVisible();
  await page.goto("/catalog");
  await expect(page.getByRole("button", { name: /^Oat drink/ })).toBeVisible();
});

test("the buttons do not move while ticking", async ({
  page,
  browser,
}, testInfo) => {
  await guestWithLogin(page, browser, testInfo.project.use, [
    "Weekend groceries",
    "Hardware store",
  ]);
  const button = page.getByRole("button", { name: /^Import / });
  // Relative to the page: ticking a row may scroll the viewport on a phone.
  const top = async () =>
    ((await button.boundingBox())?.y ?? 0) +
    (await page.evaluate(() => window.scrollY));
  const all = await top();
  await page.getByRole("checkbox", { name: /Hardware store/ }).uncheck();
  expect(await top()).toBe(all);
  await page.getByRole("checkbox", { name: /Weekend groceries/ }).uncheck();
  expect(await top()).toBe(all);
});

test("NFR-2.1: /import and the discard dialog pass the axe checks, light and dark", async ({
  page,
  browser,
}, testInfo) => {
  await guestWithLogin(page, browser, testInfo.project.use, [
    "Weekend groceries",
    "Hardware store",
  ]);
  await expectAccessible(page);
  await page.getByRole("button", { name: "Discard them" }).click();
  await expect(
    page.getByRole("alertdialog", { name: "Discard 2 lists?" }),
  ).toBeVisible();
  await expectAccessible(page);
});
