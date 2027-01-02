// What is tested: the catalog page in a real browser.
//
// Cases:
// - PRD-2.1, PRD-2.4, PRD-2.6: browse and search the seed catalog
// - APP-8.1: a row's fill changes under the mouse
// - APP-8.1: a disabled row and an offline one stay without the fill

import { expectAccessible } from "../support/accessibility.ts";
import { openMenu } from "../support/menu.ts";
import { expect, test } from "../support/test.ts";

// The seed catalog (PH-15a): browsed as a tree and searched. It is served
// from the real seed file, where "Oat milk" sits under Dairy & eggs > Milk >
// Plant-based (the seed's header comment names this test).
test("PRD-2.1, PRD-2.4, PRD-2.6: browse and search the seed catalog", async ({
  page,
  isMobile,
}) => {
  await page.goto("/");
  const menu = await openMenu(page, isMobile);
  await menu.getByRole("link", { name: "Catalog" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Catalog" }),
  ).toBeVisible();

  // The buttons keep their names; only the visible label depends on the width.
  const expandAll = page.getByRole("button", { name: "Expand all" });
  await expect(expandAll).toBeVisible();
  // textContent counts hidden text, so look at the label's visibility.
  const label = expandAll.getByText("Expand all", { exact: true });
  if (isMobile) {
    await expect(label).toBeHidden();
  } else {
    await expect(label).toBeVisible();
  }

  const dairy = page.getByRole("button", { name: /^Dairy & eggs/ });
  await dairy.click();
  await expect(dairy).toHaveAttribute("aria-expanded", "true");
  await page.getByRole("button", { name: /^Milk/ }).click();
  await expect(page.getByText("Buttermilk")).toBeVisible();
  await expectAccessible(page);

  const search = page.getByRole("searchbox", { name: "Search the catalog" });
  await search.fill("oat milk");
  await expect(page.getByText("Oat milk")).toBeVisible();
  await expect(dairy).toHaveAttribute("aria-expanded", "true");

  await search.clear();
  await expect(page.getByText("Oat milk")).toHaveCount(0);
  await expect(dairy).toHaveAttribute("aria-expanded", "true");
});

// jsdom applies no CSS, so only a browser tells that the row is filled.
test("APP-8.1: a row's fill changes under the mouse", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "a phone has no mouse");
  await page.goto("/catalog");
  const dairy = page.getByRole("button", { name: /^Dairy & eggs/ });
  const fill = () =>
    dairy.evaluate((row) => getComputedStyle(row).backgroundColor);
  await expect(dairy).toBeVisible();
  const atRest = await fill();

  await dairy.hover();

  await expect(dairy).toHaveCSS("cursor", "pointer");
  expect(await fill()).not.toBe(atRest);
});

test("APP-8.1: a disabled row and an offline one stay without the fill", async ({
  context,
  page,
  isMobile,
}) => {
  test.skip(isMobile, "a phone has no mouse");
  const fill = (row: import("@playwright/test").Locator) =>
    row.evaluate((element) => getComputedStyle(element).backgroundColor);
  const staysUnfilled = async (row: import("@playwright/test").Locator) => {
    await page.mouse.move(0, 0);
    const atRest = await fill(row);
    await row.hover({ force: true });
    // Longer than any transition of the fill.
    await page.waitForTimeout(300);
    expect(await fill(row)).toBe(atRest);
  };

  // A category cannot become its own parent, so its row there is disabled.
  await page.goto("/catalog");
  await page.getByRole("button", { name: "Edit categories" }).click();
  await page.getByRole("button", { name: "Dairy & eggs actions" }).click();
  await page.getByRole("menuitem", { name: "Edit", exact: true }).click();
  await page.getByRole("button", { name: /^Parent/ }).click();
  const own = page
    .getByRole("radiogroup", { name: "Parent" })
    .getByRole("radio", { name: /Dairy & eggs/ });
  await expect(own).toBeDisabled();
  await staysUnfilled(own);

  // An item in the cart, whose chip is disabled offline.
  await page.goto("/lists/new");
  await page.getByRole("textbox", { name: "Name" }).fill("Party");
  await page.keyboard.press("Enter");
  const add = page.getByRole("combobox", { name: "Add an item to Party" });
  await add.fill("Balloons");
  await add.press("Enter");
  await page.getByRole("checkbox", { name: "Balloons" }).click();
  const chip = page.getByRole("button", { name: /Balloons/ }).first();
  await expect(chip).toBeEnabled();
  await context.setOffline(true);
  await expect(chip).toBeDisabled();
  await staysUnfilled(chip);
  await context.setOffline(false);
});
