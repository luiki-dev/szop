// What is tested: what the user sees while a page loads: the previous page, or
// a skeleton only when it takes long.
//
// Cases:
// - NFR-3.4: a move from Lists to a list keeps Lists on screen
// - NFR-3.4: creating the first list and going back shows no skeleton and no
//   Create your first list
// - NFR-3.4: logging out from a list shows no skeleton
// - NFR-3.4: a reload of a list shows the skeleton only past 300 ms
// - logging in with guest lists goes to /import without the account's empty
//   lists first

import { randomUUID } from "node:crypto";
import { guestList } from "../support/list.ts";
import { openMenu } from "../support/menu.ts";
import { password, register } from "../support/registration.ts";
import { expect, guardContext, test } from "../support/test.ts";
type Page = import("@playwright/test").Page;

test("NFR-3.4: a move from Lists to a list keeps Lists on screen", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: "New list" }).click();
  const field = page.getByRole("textbox", { name: "Name" });
  await field.fill("Slow shop");
  await field.press("Enter");
  await expect(page).toHaveURL(/\/lists\/[0-9a-f-]{36}$/);
  await page.getByRole("link", { name: "Back to lists" }).click();
  await expect(page).toHaveURL("/");
  // A reload empties the cache: the list is not there to open at once.
  await page.reload();
  const row = page.getByRole("link", { name: "Slow shop" });
  await expect(row).toBeVisible();

  // Hold the list's own request for one second (the lists' request is
  // /api/lists, which the pattern does not match).
  await page.route("**/api/lists/*", async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return route.continue();
  });
  await row.click();

  await expect(row).toHaveAttribute("aria-busy", "true");
  await expect(page.locator("[data-slot=navigation-bar]")).toBeVisible();
  await expect(page.getByTestId("skeleton-card")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "New list" })).toBeVisible();

  await expect(field).toHaveValue("Slow shop");
  await expect(page.locator("[data-slot=navigation-bar]")).toHaveCount(0);
});

// Records whether a skeleton, or the empty Lists invitation, was ever in the
// page since `clearFlashes`: a flash of 20 ms is still a flash.
type Flashes = { skeleton: boolean; empty: boolean };
async function watchFlashes(page: Page) {
  await page.addInitScript(() => {
    const flashes = { skeleton: false, empty: false };
    Object.assign(globalThis, { flashes });
    new MutationObserver(() => {
      if (document.querySelector("[data-testid=skeleton-card]"))
        flashes.skeleton = true;
      if (document.body.textContent.includes("Create your first list"))
        flashes.empty = true;
    }).observe(document, {
      childList: true,
      subtree: true,
      characterData: true,
    });
  });
}
const clearFlashes = (page: Page) =>
  page.evaluate(() => {
    Object.assign((globalThis as unknown as { flashes: Flashes }).flashes, {
      skeleton: false,
      empty: false,
    });
  });
const flashes = (page: Page) =>
  page.evaluate(() => (globalThis as unknown as { flashes: Flashes }).flashes);

// Answers the lists' request after 600 ms, so a page that waits for it, or
// draws what the cache has, can be told apart.
async function slowLists(page: Page) {
  await page.route("**/api/lists", async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    await new Promise((resolve) => setTimeout(resolve, 600));
    return route.continue();
  });
}

test("NFR-3.4: creating the first list and going back shows no skeleton and no Create your first list", async ({
  page,
}) => {
  await watchFlashes(page);
  await page.goto("/");
  await expect(page.getByText("Create your first list")).toBeVisible();
  await page.getByRole("link", { name: "New list" }).click();
  const field = page.getByRole("textbox", { name: "Name" });
  await field.fill("First list");
  await field.press("Enter");
  await expect(page).toHaveURL(/\/lists\/[0-9a-f-]{36}$/);

  await slowLists(page);
  await clearFlashes(page);
  await page.getByRole("link", { name: "Back to lists" }).click();
  await expect(page.getByRole("link", { name: "First list" })).toBeVisible();
  expect(await flashes(page)).toEqual({ skeleton: false, empty: false });
});

test("NFR-3.4: logging out from a list shows no skeleton", async ({
  page,
  isMobile,
}) => {
  // A list's screen has no ☰ on a phone: its menu is reached from Lists.
  test.skip(isMobile, "the phone's list screen has no menu");
  const email = `${randomUUID()}@example.com`;
  const secret = password();
  await watchFlashes(page);
  await guestList(page);
  await page.goto(await register(page, email, secret));
  await expect(page).toHaveURL("/");
  await page.getByRole("link", { name: "Weekend groceries" }).click();
  await expect(page).toHaveURL(/\/lists\/[0-9a-f-]{36}$/);

  await slowLists(page);
  await clearFlashes(page);
  const menu = await openMenu(page, false);
  await menu.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByText("Create your first list")).toBeVisible();
  expect((await flashes(page)).skeleton).toBe(false);
});

test("NFR-3.4: a reload of a list shows the skeleton only past 300 ms", async ({
  page,
}) => {
  // The page's time is the test's: a slow machine does not use up the 300 ms.
  await page.clock.install();
  await watchFlashes(page);
  await guestList(page);
  let release = () => {};
  const hold = async () => {
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.unroute("**/api/lists/*");
    await page.route("**/api/lists/*", async (route) => {
      await gate;
      // A request of the page that the reload left is already gone.
      return route.continue().catch(() => undefined);
    });
  };

  // 299 ms: no skeleton at all.
  await hold();
  await page.clock.pauseAt(Date.now() + 60_000);
  await page.reload();
  await expect(page.getByRole("link", { name: "Back to lists" })).toBeVisible();
  await page.clock.runFor(299);
  release();
  await expect(page.getByRole("textbox", { name: "Name" })).toHaveValue(
    "Weekend groceries",
  );
  expect((await flashes(page)).skeleton).toBe(false);

  // Held until the skeleton shows: it does, with the frame around it.
  await hold();
  await page.reload();
  await page.clock.resume();
  await expect(page.getByTestId("skeleton-card").first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to lists" })).toBeVisible();
  release();
  await expect(page.getByRole("textbox", { name: "Name" })).toHaveValue(
    "Weekend groceries",
  );
});

test("logging in with guest lists goes to /import without the account's empty lists first", async ({
  page,
  browser,
}, testInfo) => {
  const email = `${randomUUID()}@example.com`;
  const secret = password();
  const context = await browser.newContext(testInfo.project.use);
  const check = await guardContext(context, []);
  try {
    const other = await context.newPage();
    await other.goto(await register(other, email, secret));
    await expect(other).toHaveURL("/");
    await check();
  } finally {
    await context.close();
  }
  await watchFlashes(page);
  await guestList(page);

  await page.goto("/login");
  await clearFlashes(page);
  await page.getByRole("textbox", { name: "Email" }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(secret);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/import$/);
  await expect(page.getByText("Lists in this browser")).toBeVisible();
  expect(await flashes(page)).toEqual({ skeleton: false, empty: false });
});
