// What is tested: the category mode of the catalog page in a real browser,
// on a guest's seed catalog.
//
// Cases:
// - CAT-2.1, CAT-1.6: a mouse drag reorders a level, and the list page shows
//   the new order; a drag never leaves its level
// - CAT-1.1, CAT-1.3, CAT-1.7, CAT-3.1, CAT-3.2: a guest adds a category and
//   subcategories, moves one with Move up, the keyboard, Move down and Parent,
//   meets the refusals too deep and name taken, deletes one and reads the
//   counts; axe finds nothing on the form and the dialog
// - CAT-5.2, CAT-5.8: a guest picks an icon for a category with the keyboard,
//   ↑ and ↓ going between the grid's rows, sees it after a reload and puts
//   "Default" back; axe finds nothing on the grid
// - the desktop's header: Edit categories stands beside Add product, and the
//   Editing categories row stays in view while the page scrolls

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

test("CAT-2.1, CAT-1.6: a mouse drag reorders a level, and the list page shows the new order; a drag never leaves its level", async ({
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
  // The drag may have scrolled the page, and the title's row then covers part
  // of the buttons under it, which axe takes for targets that are too small.
  await page.evaluate(() => {
    window.scrollTo(0, 0);
  });
  await expectAccessible(page);

  await page.getByRole("button", { name: "Done" }).click();
  await page.goto(list);
  await expect(cards).toHaveText(["Cheese", "Bread"]);
});

test("CAT-1.1, CAT-1.3, CAT-1.7, CAT-3.1, CAT-3.2: a guest adds a category and subcategories, moves one with Move up, the keyboard, Move down and Parent, meets the refusals too deep and name taken, deletes one and reads the counts", async ({
  page,
  isMobile,
}) => {
  await page.goto("/");
  const menu = await openMenu(page, isMobile);
  await menu.getByRole("link", { name: "Catalog" }).click();
  await page.getByRole("button", { name: "Edit categories" }).click();
  const form = page.getByRole("dialog", { name: "Add category" });
  const handles = page.getByRole("button", { name: /^Move / });

  // Pantry at the top level, then Tins > Cans > Beans below it: 4 levels.
  await page.getByRole("button", { name: "Add category" }).click();
  await form.getByLabel("Name").fill("Pantry");
  await expectAccessible(page);
  await form.getByRole("button", { name: "Save" }).click();
  await expect(form).toBeHidden();
  const subs: [string, string][] = [
    ["Pantry", "Tins"],
    ["Tins", "Cans"],
    ["Cans", "Beans"],
  ];
  for (const [parent, name] of subs) {
    await page.getByRole("button", { name: `${parent} actions` }).click();
    await page.getByRole("menuitem", { name: "Add subcategory" }).click();
    await expect(form.getByRole("button", { name: /^Parent/ })).toContainText(
      parent,
    );
    await form.getByLabel("Name").fill(name);
    await form.getByRole("button", { name: "Save" }).click();
    await expect(form).toBeHidden();
  }
  await expect(handles.last()).toHaveAccessibleName("Move Beans");

  // Pantry moves up, back down with the keyboard, up again and down again
  // with the menu; the order of the top level is checked each time and after a
  // reload.
  const top = async () =>
    (await handles.evaluateAll((all) => all.map((h) => h.ariaLabel))).filter(
      (name) => !["Move Tins", "Move Cans", "Move Beans"].includes(name ?? ""),
    );
  const start = await top();
  expect(start.at(-1)).toBe("Move Pantry");
  const saved = () =>
    page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/catalog/categories/order") &&
        response.status() === 204,
    );
  const menuMove = async (item: "Move up" | "Move down") => {
    const done = saved();
    await page.getByRole("button", { name: "Pantry actions" }).click();
    await page.getByRole("menuitem", { name: item }).click();
    await done;
  };
  await menuMove("Move up");
  const raised = [...start.slice(0, -2), "Move Pantry", start.at(-2)];
  await expect.poll(top).toEqual(raised);

  const handle = page.getByRole("button", { name: "Move Pantry", exact: true });
  // The menu gives the focus back to its button; only then take it away.
  await expect(
    page.getByRole("button", { name: "Pantry actions" }),
  ).toBeFocused();
  await handle.focus();
  const dropped = saved();
  await page.keyboard.press("Space");
  // dnd-kit marks the handle pressed once it has set up the pick-up.
  await expect(page.locator('[aria-label="Move Pantry"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.keyboard.press("ArrowDown");
  await expect(
    page.getByText(
      `Pantry moved to position ${String(start.length)} of ${String(start.length)}`,
    ),
  ).toBeAttached();
  await page.keyboard.press("Space");
  await dropped;
  await expect.poll(top).toEqual(start);

  await menuMove("Move up");
  await expect.poll(top).toEqual(raised);
  await menuMove("Move down");
  await expect.poll(top).toEqual(start);

  await page.getByRole("button", { name: "Done" }).click();
  await page.reload();
  await page.getByRole("button", { name: "Edit categories" }).click();
  await expect.poll(top).toEqual(start);
  for (const name of ["Pantry", "Tins", "Cans"]) {
    await page.getByRole("button", { name: new RegExp(`^${name}, `) }).click();
  }

  // Too deep: Fruit & vegetables has two levels, Beans sits on level 4.
  await page
    .getByRole("button", { name: "Fruit & vegetables actions" })
    .click();
  await page.getByRole("menuitem", { name: "Edit", exact: true }).click();
  const edit = page.getByRole("dialog", { name: "Edit category" });
  await edit.getByRole("button", { name: /^Parent/ }).click();
  const picker = page.getByRole("radiogroup", { name: "Parent" });
  await picker.getByRole("button", { name: "Pantry, subcategories" }).click();
  await picker.getByRole("button", { name: "Tins, subcategories" }).click();
  await picker.getByRole("button", { name: "Cans, subcategories" }).click();
  await picker.getByRole("radio", { name: "Beans" }).click();
  await expect(edit.getByText(/at most 5 levels deep/)).toBeVisible();

  // Name taken: a second Pantry at the top level.
  await edit.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: "Add category" }).click();
  await form.getByLabel("Name").fill("Pantry");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(
    form.getByText("There is already a top-level category named Pantry."),
  ).toBeVisible();
  await form.getByRole("button", { name: "Cancel" }).click();

  // Parent: Beans goes to the top level.
  await page.getByRole("button", { name: "Beans actions" }).click();
  await page.getByRole("menuitem", { name: "Edit", exact: true }).click();
  await edit.getByRole("button", { name: /^Parent/ }).click();
  await picker.getByRole("radio", { name: "Top level" }).click();
  await edit.getByRole("button", { name: "Save" }).click();
  await expect(edit).toBeHidden();
  await expect(handles.last()).toHaveAccessibleName("Move Beans");

  // Delete Pantry: the dialog counts its 2 subcategories.
  await page.getByRole("button", { name: "Pantry actions" }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText(
    "Its 2 subcategories go with it. This can't be undone.",
  );
  await expectAccessible(page);
  await dialog.getByRole("button", { name: "Delete" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("button", { name: "Move Pantry" })).toHaveCount(
    0,
  );
  await expect(page.getByRole("button", { name: "Move Tins" })).toHaveCount(0);
  await expect(handles.last()).toHaveAccessibleName("Move Beans");
});

test("the desktop's header: Edit categories stands beside Add product, and the Editing categories row stays in view while the page scrolls", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "the phone's title row is its own and does not stay");
  await page.goto("/catalog");
  const edit = page.getByRole("button", { name: "Edit categories" });
  const add = page.getByRole("button", { name: "Add product" });
  const editBox = await edit.boundingBox();
  const addBox = await add.boundingBox();
  if (!editBox || !addBox) throw new Error("not drawn");
  // gap-4 between them, nothing more.
  expect(addBox.x - (editBox.x + editBox.width)).toBeLessThanOrEqual(17);

  await edit.click();
  await page.mouse.wheel(0, 5000);
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeGreaterThan(200);
  await expect(
    page.getByRole("heading", { level: 1, name: "Editing categories" }),
  ).toBeInViewport();
  await expect(page.getByRole("button", { name: "Done" })).toBeInViewport();
});

test("CAT-5.2, CAT-5.8: a guest picks an icon for a category with the keyboard, ↑ and ↓ going between the grid's rows, sees it after a reload and puts Default back", async ({
  page,
  isMobile,
}) => {
  await guestList(page);
  await page.goto("/");
  const menu = await openMenu(page, isMobile);
  await menu.getByRole("link", { name: "Catalog" }).click();
  await page.getByRole("button", { name: "Edit categories" }).click();
  const edit = page.getByRole("dialog", { name: "Edit category" });
  const open = async () => {
    await page.getByRole("button", { name: "Bakery actions" }).click();
    await page.getByRole("menuitem", { name: "Edit", exact: true }).click();
  };
  const field = edit.getByRole("button", { name: /^Icon/ });
  const picture = field.locator("img");
  const grid = page.getByRole("radiogroup", { name: "Icon" });
  const save = async () => {
    await edit.getByRole("button", { name: "Save" }).click();
    await expect(edit).toBeHidden();
  };

  await open();
  await expect(field).toHaveAccessibleName("Icon Default");
  await expect(picture).toHaveAttribute("src", /bread.*\.svg/);
  await field.click();
  // The starting icon is the default, so "Default" is the chosen one.
  await expect(grid.getByRole("radio", { name: "Default" })).toBeFocused();
  await expectAccessible(page);

  // Down into the first row of the set, down one row, up one row.
  await page.keyboard.press("ArrowDown");
  const box = () =>
    page.evaluate(() => {
      const rect = document.activeElement?.getBoundingClientRect();
      return { x: rect?.x ?? 0, y: rect?.y ?? 0, width: rect?.width ?? 0 };
    });
  const first = await box();
  await page.keyboard.press("ArrowDown");
  const below = await box();
  expect(below.x).toBeCloseTo(first.x, 0);
  expect(below.y).toBeGreaterThan(first.y);
  await page.keyboard.press("ArrowUp");
  expect(await box()).toEqual(first);
  // 6 in a row on a phone, 12 on a desktop.
  const row = await grid
    .getByRole("radio")
    .evaluateAll(
      (all) =>
        all
          .slice(1, 25)
          .filter(
            (one) =>
              one.getBoundingClientRect().y ===
              all[1]?.getBoundingClientRect().y,
          ).length,
    );
  expect(row).toBe(isMobile ? 6 : 12);
  expect(first.width).toBeGreaterThanOrEqual(48);

  await grid.getByRole("radio", { name: "Fish" }).focus();
  await page.keyboard.press("Enter");
  await expect(field).toBeFocused();
  await expect(field).toHaveAccessibleName("Icon Chosen");
  await save();
  await page.reload();
  await page.getByRole("button", { name: "Edit categories" }).click();
  await open();
  await expect(picture).toHaveAttribute("src", /fish.*\.svg/);

  await field.click();
  await expect(grid.getByRole("radio", { name: "Fish" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(field).toBeFocused();
  await field.click();
  await grid.getByRole("radio", { name: "Default" }).click();
  await save();
  await open();
  await expect(picture).toHaveAttribute("src", /bread.*\.svg/);
});
