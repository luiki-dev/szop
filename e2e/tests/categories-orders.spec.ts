// What is tested: the saved categories orders in a real browser, on a phone
// and a desktop size, and the Handedness setting on the selection.
//
// Cases:
// - CAT-4.1, CAT-4.2, CAT-4.3, CAT-4.4: a guest saves the current order as
//   "Lidl", drags a category, saves "Biedronka", loads "Lidl" and undoes it,
//   gives a list "Biedronka" from its menu and three lists "Lidl" from the
//   selection, then deletes "Lidl" and the lists go back to the current order
// - NFR-2.1: the Saved orders sheet, the Save current order dialog, the
//   categories order dialog and the delete question pass axe
// - APR-2: Handedness Left moves a checkbox and the selection's actions

import { expectAccessible } from "../support/accessibility.ts";
import { addItem, guestList } from "../support/list.ts";
import { openMenu } from "../support/menu.ts";
import { expect, test } from "../support/test.ts";

type Locator = import("@playwright/test").Locator;
type Page = import("@playwright/test").Page;

// A mouse drag from the handle to above the target, ending when the server
// has the level's new order (the same as categories.spec.ts).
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

async function newList(page: Page, name: string) {
  await page.goto("/lists/new");
  await page.getByRole("textbox", { name: "Name" }).fill(name);
  await page.getByRole("button", { name: "Create list" }).click();
  await expect(page).toHaveURL(/\/lists\/[0-9a-f-]{36}$/);
}

async function openCatalogEditor(page: Page, isMobile: boolean) {
  await page.goto("/");
  const menu = await openMenu(page, isMobile);
  await menu.getByRole("link", { name: "Catalog" }).click();
  await page.getByRole("button", { name: "Edit categories" }).click();
}

async function saveCurrentOrderAs(page: Page, name: string) {
  await page.getByRole("button", { name: "Saved orders" }).click();
  await page.getByRole("button", { name: "Save current order as…" }).click();
  const field = page.getByRole("textbox", { name: "Name" });
  await field.fill(name);
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

test("CAT-4.1, CAT-4.2, CAT-4.3, CAT-4.4: a guest saves, loads, gives and deletes categories orders", async ({
  page,
  isMobile,
}) => {
  // A long walk with axe runs: slow on Firefox when the machine is busy.
  test.slow();
  await guestList(page);
  const first = page.url();
  const add = page.getByRole("combobox", {
    name: "Add an item to Weekend groceries",
  });
  await addItem(add, "Rye bread");

  // Save the current order as "Lidl", drag a category, save "Biedronka".
  await openCatalogEditor(page, isMobile);
  const handle = (name: string) =>
    page.getByRole("button", { name: `Move ${name}`, exact: true });
  const top = page.getByRole("button", { name: /^Move / });
  await page.getByRole("button", { name: "Saved orders" }).click();
  await expect(page.getByText("No saved orders yet.")).toBeVisible();
  await expectAccessible(page);
  await page.keyboard.press("Escape");
  await saveCurrentOrderAs(page, "Lidl");
  await drag(page, handle("Dairy & eggs"), handle("Bakery"));
  await expect(top.nth(1)).toHaveAccessibleName("Move Dairy & eggs");
  await page.getByRole("button", { name: "Saved orders" }).click();
  await page.getByRole("button", { name: "Save current order as…" }).click();
  await expectAccessible(page);
  await page.getByRole("textbox", { name: "Name" }).fill("Biedronka");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // Load "Lidl", then Undo brings "Biedronka"'s back.
  await page.getByRole("button", { name: "Saved orders" }).click();
  await page.getByRole("button", { name: "Load Lidl" }).click();
  await expect(page.getByText("Loaded «Lidl»")).toBeVisible();
  // Lidl's order has Dairy & eggs below Bakery, not second.
  await page.keyboard.press("Escape");
  await expect(top.nth(1)).not.toHaveAccessibleName("Move Dairy & eggs");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(top.nth(1)).toHaveAccessibleName("Move Dairy & eggs");

  // A list gets "Biedronka" from its menu.
  await page.goto(first);
  await page.getByRole("button", { name: "List actions" }).click();
  await page.getByRole("menuitem", { name: "Categories order" }).click();
  // The menu does not take the focus back from the dialog.
  await expect(page.getByRole("radio", { name: "Biedronka" })).toBeVisible();
  if (!isMobile) await expect(page.getByRole("dialog")).toBeFocused();
  await expectAccessible(page);
  await page.getByRole("radio", { name: "Biedronka" }).click();
  // Leaving the page before the answer would cancel the save.
  const given = page.waitForResponse(
    (r) => r.request().method() === "PATCH" && r.url().includes("/api/lists/"),
  );
  await page.getByRole("button", { name: "Apply" }).click();
  expect((await given).status()).toBe(200);
  await page.goto("/");
  await expect(
    page.getByRole("link", { name: /Weekend groceries/ }),
  ).toContainText("order: Biedronka");

  // Three lists get "Lidl" from the selection.
  await newList(page, "Second");
  await newList(page, "Third");
  await page.goto("/");
  await page.getByRole("button", { name: "Select" }).click();
  await page.getByRole("button", { name: "Select all" }).click();
  await page.getByRole("button", { name: "Order…" }).click();
  await page.getByRole("radio", { name: "Lidl" }).click();
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(
    page.getByText("Categories order set for 3 lists"),
  ).toBeVisible();
  await expect(page.getByText("order: Lidl")).toHaveCount(3);

  // Deleting "Lidl" sends its lists back to the current order.
  await openCatalogEditor(page, isMobile);
  await page.getByRole("button", { name: "Saved orders" }).click();
  await expect(page.getByText("Used by 3 lists")).toBeVisible();
  await page.getByRole("button", { name: "Lidl actions" }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await expect(page.getByRole("alertdialog")).toContainText("Delete «Lidl»?");
  await expectAccessible(page);
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Delete" })
    .click();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await page.goto("/");
  await expect(page.getByText("order: Lidl")).toHaveCount(0);
  await expect(page.getByText("order:")).toHaveCount(0);
});

test("APR-2: Handedness Left moves a list's checkbox and the selection's actions", async ({
  page,
}) => {
  await newList(page, "Weekly shop");
  const url = page.url();
  await addItem(
    page.getByRole("combobox", { name: "Add an item to Weekly shop" }),
    "Item 1",
  );
  const item = page.getByRole("checkbox", { name: "Item 1" });
  const itemRight = await item.boundingBox();
  await page.goto("/");
  await page.getByRole("button", { name: "Select" }).click();
  const remove = page.getByRole("button", { name: "Delete" });
  const actionsRight = await remove.boundingBox();
  await page.getByRole("button", { name: "Stop selecting" }).click();

  await page.goto("/settings");
  await page.getByRole("radio", { name: "Left" }).click();
  await page.goto("/");
  await page.getByRole("button", { name: "Select" }).click();
  expect((await remove.boundingBox())?.x).toBeGreaterThan(actionsRight?.x ?? 0);
  await page.goto(url);
  expect((await item.boundingBox())?.x).toBeLessThan(itemRight?.x ?? 0);
});
