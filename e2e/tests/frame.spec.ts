// What is tested: that the pages share one frame: titles, content and cards
// stand at the same places.
//
// Cases:
// - every page's title row stands at the same place
// - APP-1.8: on a phone, New list fills a bar at the bottom of the screen
// - LST-1.9, OP-132: on a desktop the empty list's raccoon peeks in from under
//   the sidebar
// - the content starts 16 px under the title row
// - the first element of Lists and of a list stand at one height
// - the cards keep one width from login to /import

import { randomUUID } from "node:crypto";
import { listWith } from "../support/list.ts";
import { logIn, password, registerVerified } from "../support/registration.ts";
import { expect, inOtherBrowser, test } from "../support/test.ts";

// The page frame (visual-design.md, "The page frame"): the title row stands
// at the same place on every screen, so moving between pages does not jump.

type Page = import("@playwright/test").Page;
type Browser = import("@playwright/test").Browser;
type Locator = import("@playwright/test").Locator;

async function box(locator: Locator) {
  const found = await locator.boundingBox();
  if (!found) throw new Error("The element has no box");
  return found;
}

// Where a page's frame puts things: the element that starts the row (☰ or
// ← on a phone; the h1 or ← on a desktop), where the title's text starts, and
// the title's vertical center. Values are rounded to whole pixels. `data` is
// the last thing the page shows: once it is in, a long page has its scrollbar.
async function frame(
  page: Page,
  isMobile: boolean,
  listScreen: boolean,
  data: Locator,
) {
  await expect(data).toBeVisible();
  const title = listScreen
    ? page.getByRole("textbox", { name: "Name" })
    : page.getByRole("heading", { level: 1 });
  const titleBox = await box(title);
  const padding = listScreen
    ? await title.evaluate((element) =>
        Number.parseFloat(getComputedStyle(element).paddingLeft),
      )
    : 0;
  const leading = listScreen
    ? page.getByRole("link", { name: "Back to lists" })
    : isMobile
      ? page.getByRole("button", { name: "Open menu" })
      : title;
  const leadingBox = await box(leading);
  return {
    leading: Math.round(leadingBox.x),
    // On a desktop the title follows ← on a list's screen, so only the
    // phone's title, which follows ☰ or ←, starts at one x on every page.
    ...(isMobile && { text: Math.round(titleBox.x + padding) }),
    middle: Math.round(titleBox.y + titleBox.height / 2),
  };
}

test("every page's title row stands at the same place", async ({
  page,
  isMobile,
}) => {
  await page.goto("/lists/new");
  const field = page.getByRole("textbox", { name: "Name" });
  await field.fill("Weekly shop");
  await field.press("Enter");
  await expect(page).toHaveURL(/\/lists\/[0-9a-f-]{36}$/);
  await field.blur();
  const list = page.url();

  await page.goto("/");
  const row = page.getByRole("link", { name: "Weekly shop" });
  const expected = await frame(page, isMobile, false, row);
  for (const [path, data] of [
    ["/catalog", page.getByRole("button", { name: /^Dairy & eggs/ })],
    ["/design", page.getByRole("heading", { name: "Colors" })],
  ] as const) {
    await page.goto(path);
    expect(await frame(page, isMobile, false, data), path).toEqual(expected);
  }
  await page.goto(list);
  const empty = page.getByText("Nothing on this list yet");
  expect(await frame(page, isMobile, true, empty), "a list").toEqual(expected);
});

test("APP-1.8: on a phone, New list fills a bar at the bottom of the screen", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "a desktop shows New list beside the title");
  await page.goto("/");
  const link = await box(page.getByRole("link", { name: "New list" }));
  const viewport = page.viewportSize();
  if (!viewport) throw new Error("The page has no viewport");
  // The bar's py-3 and px-4: 12 px below the link, 16 px on each side.
  expect(Math.round(link.y + link.height)).toBe(viewport.height - 12);
  expect(Math.round(link.x)).toBe(16);
  expect(Math.round(link.width)).toBe(viewport.width - 32);
});

test("LST-1.9, OP-132: on a desktop the empty list's raccoon peeks in from under the sidebar", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "a phone shows the raccoon at the left edge");
  await page.goto("/lists/new");
  await page.getByRole("textbox", { name: "Name" }).fill("Weekly shop");
  await page.getByRole("button", { name: "Create list" }).click();
  await expect(page).toHaveURL(/\/lists\/[0-9a-f-]{36}$/);
  const raccoon = page.locator('img[width="200"]');
  await expect(raccoon).toBeVisible();
  const aside = page.locator("aside");
  const [r, a] = await Promise.all([
    raccoon.boundingBox(),
    aside.boundingBox(),
  ]);
  if (!r || !a) throw new Error("The raccoon or the sidebar has no box");
  const asideRight = a.x + a.width;
  expect(r.x).toBeLessThan(asideRight);
  expect(r.x + r.width).toBeGreaterThan(asideRight);
  // The raccoon is 200 px wide and 65 px of it sits under the sidebar.
  expect(r.x + r.width - asideRight).toBeCloseTo(200 - 65, 0);
  // At a point inside both, the sidebar is on top.
  // The raccoon has pointer-events: none, which elementFromPoint skips, so
  // it is made hittable for the check: only the paint order decides then.
  const onTop = await aside.evaluate(
    (el, point) => {
      const image = document.querySelector<HTMLElement>('img[width="200"]');
      if (!image) throw new Error("The raccoon is missing");
      image.style.pointerEvents = "auto";
      const hit = document.elementFromPoint(point.x, point.y);
      image.style.pointerEvents = "";
      return hit !== null && el.contains(hit);
    },
    { x: asideRight - 10, y: r.y + r.height / 2 },
  );
  expect(onTop).toBe(true);
});

// Where a page's content starts: the top of the first thing in <main> that is
// neither the desktop's title row nor the screen reader's h1. `data` is what
// the page shows once it has loaded.
async function contentTop(page: Page, data: Locator) {
  await expect(data).toBeVisible();
  return page.evaluate(() => {
    const main = document.querySelector("main");
    const first = [...(main?.children ?? [])].find(
      (child) =>
        child.getBoundingClientRect().height > 0 &&
        !child.matches("h1, header") &&
        !child.querySelector(":scope > h1"),
    );
    if (!first) throw new Error("The page has no content");
    return Math.round(first.getBoundingClientRect().top);
  });
}

const firstItem = (page: Page) =>
  page.getByRole("main").getByRole("listitem").filter({ hasText: "Item 1" });
const listRow = (page: Page) =>
  page.getByRole("link", { name: "Weekend groceries" });
const card = (page: Page) =>
  page.locator("main form, main [data-card]").first();

// A guest with one list who logs in to an account that has lists to import:
// the app then asks at /import.
async function guestAtImport(
  page: Page,
  browser: Browser,
  use: Parameters<typeof inOtherBrowser>[1],
) {
  const email = `${randomUUID()}@example.com`;
  const secret = password();
  await inOtherBrowser(browser, use, (other) =>
    registerVerified(other, email, secret),
  );
  await logIn(page, email, secret);
  await expect(page).toHaveURL(/\/import$/);
  await expect(
    page.getByRole("button", { name: "Import 1 list" }),
  ).toBeVisible();
}

test("the content starts 16 px under the title row", async ({
  page,
  browser,
  isMobile,
}, testInfo) => {
  // The title row ends at 56 px on a phone (the header bar) and at 72 px on a
  // desktop (24 px of padding and the 48 px row).
  const expected = isMobile ? 72 : 88;
  await listWith(page, 1);
  expect(await contentTop(page, firstItem(page)), "a list").toBe(expected);
  await page.goto("/");
  expect(await contentTop(page, listRow(page)), "Lists").toBe(expected);
  await page.goto("/login");
  expect(await contentTop(page, card(page)), "/login").toBe(expected);
  await page.goto("/no-such-page");
  const nothing = page.getByRole("heading", { name: "Nothing here" });
  expect(await contentTop(page, nothing), "/no-such-page").toBe(expected);
  await guestAtImport(page, browser, testInfo.project.use);
  expect(await contentTop(page, card(page)), "/import").toBe(expected);
});

test("the first element of Lists and of a list stand at one height", async ({
  page,
  isMobile,
}) => {
  await listWith(page, 1);
  const list = await contentTop(page, firstItem(page));
  await page.goto("/");
  expect(await contentTop(page, listRow(page))).toBe(list);
  expect(list).toBe(isMobile ? 72 : 88);
});

test("the cards keep one width from login to /import", async ({
  page,
  browser,
  isMobile,
}, testInfo) => {
  test.skip(isMobile, "on a phone a card is the content's width");
  const width = async () => Math.round((await box(card(page))).width);
  await listWith(page, 1);
  await page.goto("/login");
  const expected = await width();
  expect(expected).toBe(400);
  for (const path of ["/register", "/register/resend"]) {
    await page.goto(path);
    expect(await width(), path).toBe(expected);
  }
  await guestAtImport(page, browser, testInfo.project.use);
  expect(await width(), "/import").toBe(expected);
});
