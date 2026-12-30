// What is tested: the app without a connection: the browser's network is cut,
// or the server never answers.
//
// Cases:
// - NET-1.1, NET-1.2: a shopper loses the connection: nothing can be ticked or
//   added, the typed name stays, and all of it works again when it is back;
//   axe finds nothing with the banner
// - NET-1.1, NET-1.4: a server that never answers undoes the tick after 10 s
//   and shows the banner 5 s later; it goes within 5 s of the next answer
// - NET-1.1: the banner covers nothing: the page, the menu and the windows
//   start under it, and all of it goes when the connection is back
// - NET-1.1: a list's header, a sheet and a mode's row start under the banner,
//   and the desktop's menu does not move

import { expectAccessible } from "../support/accessibility.ts";
import { listWith } from "../support/list.ts";
import { openMenu } from "../support/menu.ts";
import { expect, test } from "../support/test.ts";
import { written } from "../support/written.ts";

type Page = import("@playwright/test").Page;
type Locator = import("@playwright/test").Locator;

const banner = (page: Page) => page.getByText("No connection.");

async function box(locator: Locator) {
  const found = await locator.boundingBox();
  if (!found) throw new Error("The element has no box");
  return found;
}

const bottom = async (locator: Locator) => {
  const { y, height } = await box(locator);
  return y + height;
};

const edgeOf = (page: Page) => bottom(page.locator("p", { has: banner(page) }));

const itemsPath = /\/api\/lists\/[0-9a-f-]{36}\/items/;

test("NET-1.1, NET-1.2: a shopper loses the connection: nothing can be ticked or added, the typed name stays, and all of it works again when it is back", async ({
  page,
  context,
}) => {
  const add = await listWith(page, 2);
  const first = page.getByRole("checkbox", { name: "Item 1" });
  const press = page.getByRole("button", { name: "Add", exact: true });

  await context.setOffline(true);
  await expect(banner(page)).toBeVisible();
  await expect(first).toBeDisabled();
  await add.fill("Item 3");
  await expect(press).toBeDisabled();
  await add.press("Enter");
  await expect(add).toHaveValue("Item 3");
  await expectAccessible(page);

  await context.setOffline(false);
  await expect(banner(page)).toBeHidden();
  await expect(add).toHaveValue("Item 3");
  const added = written(page, "POST", itemsPath);
  await press.click();
  await added;
  const ticked = written(page, "PATCH", itemsPath);
  await first.click();
  await ticked;

  await page.reload();
  await expect(page.getByRole("main").getByRole("checkbox")).toHaveCount(2);
  await expect(page.getByRole("checkbox", { name: "Item 3" })).toBeVisible();
  await expect(first).toBeHidden();
  await expect(
    page.getByRole("button", { name: /^Cart.*1 of 3/ }),
  ).toBeVisible();
});

test("NET-1.1, NET-1.4: a server that never answers undoes the tick after 10 s and shows the banner 5 s later; it goes within 5 s of the next answer", async ({
  page,
}) => {
  await page.clock.install();
  const added = written(page, "POST", itemsPath);
  await listWith(page, 1);
  await added;
  const item = page.getByRole("checkbox", { name: "Item 1" });
  // From here the page's time moves only when the test moves it. The jump is
  // short: one past 10 s would time out the requests still on their way.
  await page.clock.pauseAt(Date.now() + 2_000);
  await page.route("**/api/**", () => undefined);

  await item.click();
  await page.clock.runFor(500);
  await expect(item).toBeHidden();
  await page.clock.runFor(9_300);
  await expect(item).toBeHidden();
  await page.clock.runFor(700);
  await expect(item).toBeVisible();
  await expect(banner(page)).toBeHidden();
  await page.clock.runFor(5_000);
  await expect(banner(page)).toBeVisible();
  await expect(item).toBeDisabled();

  await page.unroute("**/api/**");
  await page.clock.runFor(5_000);
  await expect(banner(page)).toBeHidden();
  await expect(item).toBeEnabled();
});

test("NET-1.1: the banner covers nothing: the page, the menu and the windows start under it, and all of it goes when the connection is back", async ({
  page,
  context,
  isMobile,
}) => {
  // Narrow enough on a phone for the text to take two lines.
  await page.setViewportSize(
    isMobile ? { width: 320, height: 568 } : { width: 1280, height: 720 },
  );
  await listWith(page, 1);
  await page.getByRole("link", { name: "Back to lists" }).click();
  // By its name: the list's screen, on its way out, has a level 1 heading too.
  const first = page.getByRole("heading", { level: 1, name: "Lists" });
  await expect(first).toBeVisible();
  const before = (await box(first)).y;

  await context.setOffline(true);
  await expect(banner(page)).toBeVisible();
  const text = page.getByText("Changes are off until it is back.");
  const edge = await edgeOf(page);
  expect(edge).toBeGreaterThan(isMobile ? 50 : 30);
  await expect(text).toBeInViewport({ ratio: 1 });
  await expect
    .poll(async () => (await box(first)).y)
    .toBeCloseTo(before + edge, 0);

  if (isMobile) {
    await page.getByRole("button", { name: "Open menu" }).click();
    const menu = page.getByRole("dialog", { name: "Menu" });
    await expect.poll(async () => (await box(menu)).y).toBe(edge);
    expect(await bottom(menu)).toBe(568);
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
  }

  await page.getByRole("link", { name: "Weekend groceries" }).click();
  await page.getByRole("button", { name: "Item 1" }).click();
  const editor = page.getByRole("dialog", { name: "Edit item" });
  await expect(editor).toBeVisible();
  await expect
    .poll(async () => (await box(editor)).y)
    .toBeGreaterThanOrEqual(edge);
  await page.keyboard.press("Escape");
  await expect(editor).toBeHidden();

  // The page is as high as the screen, no higher: nothing scrolls away.
  expect(
    await page.evaluate(
      () => document.documentElement.scrollHeight - window.innerHeight,
    ),
  ).toBe(0);

  await context.setOffline(false);
  await expect(banner(page)).toBeHidden();
  await page.goBack();
  await expect.poll(async () => (await box(first)).y).toBe(before);
});

test("NET-1.1: a list's header, a sheet and a mode's row start under the banner, and the desktop's menu does not move", async ({
  page,
  context,
  isMobile,
}) => {
  const height = isMobile ? 700 : 720;
  await page.setViewportSize({ width: isMobile ? 390 : 1280, height });
  await listWith(page, 1);
  const back = page.getByRole("link", { name: "Back to lists" });
  const before = (await box(back)).y;
  await context.setOffline(true);
  await expect(banner(page)).toBeVisible();
  const edge = await edgeOf(page);
  await expect
    .poll(async () => (await box(back)).y)
    .toBeCloseTo(before + edge, 0);

  await page.getByRole("button", { name: "Item 1" }).click();
  const editor = page.getByRole("dialog", { name: "Edit item" });
  if (isMobile) {
    await editor.getByRole("button", { name: /^Category/ }).click();
    const sheet = page.getByRole("dialog", { name: "Category" });
    await expect.poll(async () => bottom(sheet)).toBe(height);
    expect((await box(sheet)).y).toBeGreaterThanOrEqual(edge);
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
  } else {
    // In the middle of what the banner leaves.
    await expect
      .poll(async () => ((await box(editor)).y + (await bottom(editor))) / 2)
      .toBeCloseTo((height + edge) / 2, 0);
  }
  await page.keyboard.press("Escape");
  await expect(editor).toBeHidden();
  await context.setOffline(false);
  await expect(banner(page)).toBeHidden();

  await page.goto("/");
  const menu = await openMenu(page, isMobile);
  await menu.getByRole("link", { name: "Catalog" }).click();
  await page.getByRole("button", { name: "Edit categories" }).click();
  const done = page.getByRole("button", { name: "Done" });
  await expect(done).toBeVisible();
  const row = (await box(done)).y;
  const menuBefore = isMobile ? undefined : await box(menu);
  await context.setOffline(true);
  await expect(banner(page)).toBeVisible();
  await expect
    .poll(async () => (await box(done)).y)
    .toBeCloseTo(row + (await edgeOf(page)), 0);
  // On a phone the menu is closed and the row scrolls away with the page.
  if (!menuBefore) return;
  expect(await box(menu)).toEqual(menuBefore);
  await page.mouse.wheel(0, 400);
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeGreaterThan(0);
  expect((await box(done)).y).toBeGreaterThanOrEqual(await edgeOf(page));
});
