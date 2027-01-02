// What is tested: templates in a real browser, on a phone and a desktop size.
//
// Cases:
// - TPL-1.5, TPL-2.1, TPL-3.4: a guest saves a list as a template, opens it
//   from the toast, edits it, adds to it from the catalog browser, starts a
//   list from its row and sees "from: …", then makes a new template and deletes
//   one
// - NFR-2.1: Save as template, Templates, the editor, New list from a template
//   and New template pass axe

import { expectAccessible } from "../support/accessibility.ts";
import { addItem } from "../support/list.ts";
import { openMenu } from "../support/menu.ts";
import { expect, test } from "../support/test.ts";

test("TPL-1.5, TPL-2.1, TPL-3.4: a guest saves a list as a template, edits it and starts a list from it", async ({
  page,
  isMobile,
}) => {
  // A long walk with axe runs: slow on Firefox when the machine is busy.
  test.slow();
  await page.goto("/lists/new");
  await page.getByRole("textbox", { name: "Name" }).fill("Weekly shop");
  await page.getByRole("button", { name: "Create list" }).click();
  const add = page.getByRole("combobox", {
    name: "Add an item to Weekly shop",
  });
  await addItem(add, "Item 1");
  await addItem(add, "Item 2");
  await page.getByRole("checkbox", { name: "Item 1" }).click();

  // Save as template: the dialog, then the toast with Open.
  await page.getByRole("button", { name: "List actions" }).click();
  await page.getByRole("menuitem", { name: "Save as template" }).click();
  const name = page.getByRole("textbox", { name: "Template name" });
  await expect(name).toBeFocused();
  await expect(
    page.getByText(
      "2 items, without their checked state, and the list's categories order.",
    ),
  ).toBeVisible();
  await expectAccessible(page);
  await name.fill("Weekly");
  await name.press("Enter");
  await expect(page.getByText("Template «Weekly» saved")).toBeVisible();
  await page.getByRole("button", { name: "Open" }).click();

  // The editor: the list screen without checkboxes, items editable.
  await expect(page).toHaveURL(/\/templates\/[0-9a-f-]{36}$/);
  await expect(
    page.getByRole("textbox", { name: "Template name" }),
  ).toHaveValue("Weekly");
  await expect(page.getByRole("button", { name: "Item 2" })).toBeVisible();
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  const edit = page.getByRole("combobox", { name: "Add an item to Weekly" });
  await addItem(edit, "Item 3");
  await expect(page.getByRole("button", { name: "Item 3" })).toBeVisible();
  await expectAccessible(page);

  // TPL-2.3: the catalog browser from the template, back with the new product.
  await page.getByRole("link", { name: "Add from the catalog" }).click();
  await expect(page).toHaveURL(/\/templates\/[0-9a-f-]{36}\/add$/);
  await expect(
    page.getByRole("heading", { name: "Add to Weekly" }),
  ).toBeVisible();
  await page.getByRole("button", { name: /^Bakery/ }).click();
  await page.getByRole("button", { name: /^Bread/ }).click();
  await page.getByRole("checkbox", { name: /^Rye bread/ }).click();
  await expectAccessible(page);
  await page.getByRole("button", { name: "Add 1 item" }).click();
  await expect(page).toHaveURL(/\/templates\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("button", { name: /^Rye bread/ })).toBeVisible();

  // The Templates page: a row with its count and a "New list" link.
  await page.getByRole("link", { name: "Back to templates" }).click();
  await expect(page.getByRole("link", { name: /^Weekly/ })).toContainText(
    "4 items",
  );
  await expectAccessible(page);
  await page.getByRole("link", { name: "New list from Weekly" }).click();
  await expect(page).toHaveURL(/\/lists\/new\?template=/);
  await expect(page.getByText("4 items, unchecked")).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("textbox", { name: "Name" }).fill("This week");
  await page.getByRole("button", { name: "Create list" }).click();
  await expect(page).toHaveURL(/\/lists\/[0-9a-f-]{36}$/);
  await expect(page.getByText("from: Weekly")).toBeVisible();
  await expect(page.getByRole("button", { name: "Item 3" })).toBeVisible();
  await expect(
    page.getByRole("checkbox", { name: "Item 3" }),
  ).not.toBeChecked();

  // A new template from Templates, and the delete question.
  await page.goto("/");
  const menu = await openMenu(page, isMobile);
  await menu.getByRole("link", { name: "Templates" }).click();
  await page.getByRole("button", { name: "New template" }).click();
  const fresh = page.getByRole("textbox", { name: "Template name" });
  await expectAccessible(page);
  await fresh.fill("Party");
  await page.getByRole("button", { name: "Create" }).click();
  await expect(page).toHaveURL(/\/templates\/[0-9a-f-]{36}$/);
  await page.getByRole("link", { name: "Back to templates" }).click();
  await page.getByRole("button", { name: "Select" }).click();
  await page.getByRole("checkbox", { name: /^Party/ }).click();
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText('Delete template "Party"?')).toBeVisible();
  await expectAccessible(page);
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Delete" })
    .click();
  await expect(page.getByRole("link", { name: /^Party/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /^Weekly/ })).toBeVisible();
});
