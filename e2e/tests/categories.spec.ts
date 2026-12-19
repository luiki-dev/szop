// What is tested: the category mode of the catalog page in a real browser,
// on a guest's seed catalog.
//
// Cases:
// - CAT-2.1: a mouse drag reorders a level, and the list page shows the new
//   order; a drag never leaves its level

import { expectAccessible } from "../support/accessibility.ts";
import { addItem, guestList } from "../support/list.ts";
import { openMenu } from "../support/menu.ts";
import { expect, test } from "../support/test.ts";

type Locator = import("@playwright/test").Locator;
type Page = import("@playwright/test").Page;

// A mouse drag from the handle's center to a point above the target's center,
// in steps, so dnd-kit sees the moves between the press and the release; it
// ends when the server has the level's new order.
async function drag(page: Page, handle: Locator, target: Locator) {
  const saved = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/catalog/categories/order") &&
      response.status() === 204,
  );
  const from = await handle.boundingBox();
  const to = await target.boundingBox();
  if (!from || !to) throw new Error("not drawn");
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2, to.y + to.height / 4, {
    steps: 20,
  });
  await page.mouse.up();
  await saved;
}

test("CAT-2.1: a mouse drag reorders a level, and the list page shows the new order; a drag never leaves its level", async ({
  page,
  isMobile,
}) => {
  await guestList(page);
  const list = page.url();
  const add = page.getByRole("combobox", {
    name: "Add an item to Weekend groceries",
  });
  await addItem(add, "Rye bread");
  await addItem(add, "Gouda");
  // A card per subcategory: Bread under Bakery, Cheese under Dairy & eggs.
  const cards = page.getByRole("main").getByRole("heading", { level: 2 });
  await expect(cards).toHaveText(["Bread", "Cheese"]);

  await page.goto("/");
  const menu = await openMenu(page, isMobile);
  await menu.getByRole("link", { name: "Catalog" }).click();
  await page.getByRole("button", { name: "Edit categories" }).click();
  const handle = (name: string) =>
    page.getByRole("button", { name: `Move ${name}`, exact: true });

  await drag(page, handle("Dairy & eggs"), handle("Bakery"));
  const top = page.getByRole("button", { name: /^Move / });
  await expect(top.nth(1)).toHaveAccessibleName("Move Dairy & eggs");
  await expect(top.nth(2)).toHaveAccessibleName("Move Bakery");

  // Cheese dragged far above its level stays in it, as the first of Dairy &
  // eggs' subcategories.
  await page.getByRole("button", { name: /^Dairy & eggs, / }).click();
  await expect(handle("Milk")).toBeVisible();
  await drag(page, handle("Cheese"), handle("Fruit & vegetables"));
  await expect(top.nth(2)).toHaveAccessibleName("Move Cheese");
  await expect(top.nth(3)).toHaveAccessibleName("Move Milk");
  await expect(top.nth(1)).toHaveAccessibleName("Move Dairy & eggs");
  await expectAccessible(page);

  await page.getByRole("button", { name: "Done" }).click();
  await page.goto(list);
  await expect(cards).toHaveText(["Cheese", "Bread"]);
});
