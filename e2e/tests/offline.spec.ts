// What is tested: the app without a connection: the browser's network is cut.
//
// Cases:
// - NET-1.1: the banner covers nothing: the page, the menu and the windows
//   start under it, and all of it goes when the connection is back

import { listWith } from "../support/list.ts";
import { expect, test } from "../support/test.ts";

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
  const first = page.getByRole("heading", { level: 1 });
  await expect(first).toBeVisible();
  const before = (await box(first)).y;

  await context.setOffline(true);
  await expect(banner(page)).toBeVisible();
  const text = page.getByText("Changes are off until it is back.");
  const edge = await bottom(page.locator("p", { has: banner(page) }));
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
